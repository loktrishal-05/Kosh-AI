"""Signed WhatsApp Cloud API bill intake for one explicitly configured demo tenant."""
import base64
import hashlib
import hmac
import json
import os
import re
import time
import uuid
from dataclasses import dataclass
from decimal import Decimal
from urllib.parse import urlsplit

import httpx
from fastapi import Header, HTTPException, Request
from fastapi.responses import PlainTextResponse
from starlette.concurrency import run_in_threadpool

from . import tally_routes as tally

PATH = "/api/v1/webhooks/whatsapp"
MAX_EVENT_BYTES = 512_000
PHOTOS_PER_HOUR = 20
IMAGE_TYPES = {"image/jpeg", "image/png"}
MEDIA_HOSTS = {"lookaside.fbsbx.com", "lookaside.facebook.com"}
REPLY_ID = re.compile(r"(stage|ca):([0-9a-f]{32})")


@dataclass(frozen=True)
class Config:
    token: str
    phone_id: str
    owner: str
    tenant: str
    company: str
    state_code: str
    version: str

    @classmethod
    def from_env(cls):
        e = os.environ
        version = e.get("TAXSETU_WA_GRAPH_VERSION", "v23.0")
        token = e.get("WHATSAPP_TOKEN", "").strip()
        pid = e.get("TAXSETU_WA_PHONE_NUMBER_ID", "")
        owner = e.get("TAXSETU_WA_OWNER_PHONE", "")
        company = e.get("TAXSETU_WA_COMPANY", "").strip()
        state = e.get("TAXSETU_WA_STATE_CODE", "")
        try:
            tenant = str(uuid.UUID(e.get("TAXSETU_WA_TENANT_ID", "")))
        except ValueError:
            raise HTTPException(503, "WhatsApp demo tenant is not configured") from None
        if not (token and 1 <= len(company) <= 120 and all(ch.isprintable() for ch in company)
                and re.fullmatch(r"[0-9]{1,32}", pid) and re.fullmatch(r"[1-9][0-9]{6,14}", owner)
                and re.fullmatch(r"[0-9]{2}", state) and re.fullmatch(r"v[0-9]+\.[0-9]+", version)):
            raise HTTPException(503, "WhatsApp demo configuration is incomplete")
        return cls(token, pid, owner, tenant, company, state, version)


class Graph:
    def __init__(self, config: Config, client: httpx.Client):
        self.config = config
        self.client = client
        self.base = f"https://graph.facebook.com/{config.version}"
        self.headers = {"Authorization": f"Bearer {config.token}"}

    def image(self, media_id: str) -> tuple[bytes, str]:
        if not isinstance(media_id, str) or not re.fullmatch(r"[0-9]{1,32}", media_id):
            raise HTTPException(422, "Send a JPG or PNG bill photo.")
        metadata = self.client.get(f"{self.base}/{media_id}", headers=self.headers,
                                   params={"phone_number_id": self.config.phone_id}).raise_for_status().json()
        if not isinstance(metadata, dict) or not isinstance(metadata.get("url"), str):
            raise HTTPException(502, "Meta did not return a media URL")
        url, mime = metadata["url"], metadata.get("mime_type")
        parsed = urlsplit(url)
        if parsed.scheme != "https" or parsed.netloc not in MEDIA_HOSTS:
            raise HTTPException(502, "Meta returned an unrecognized media host")
        if not isinstance(mime, str) or mime not in IMAGE_TYPES:
            raise HTTPException(415, "Send a JPG or PNG bill photo.")
        image = bytearray()
        with self.client.stream("GET", url, headers=self.headers) as response:
            response.raise_for_status()
            for chunk in response.iter_bytes():
                if len(image) + len(chunk) > tally.MAX_BILL_BYTES:
                    raise HTTPException(413, "The photo exceeds 5 MB. Send a smaller photo.")
                image.extend(chunk)
        digest = metadata.get("sha256")
        if isinstance(digest, str) and digest:
            actual = hashlib.sha256(image)
            if not (hmac.compare_digest(actual.hexdigest().encode(), digest.lower().encode())
                    or hmac.compare_digest(base64.b64encode(actual.digest()), digest.encode())):
                raise HTTPException(502, "Meta media integrity check failed")
        return bytes(image), mime

    def send(self, reply: dict, *, recipient: str | None = None) -> None:
        self.client.post(f"{self.base}/{self.config.phone_id}/messages", headers=self.headers,
                         json={**reply, "messaging_product": "whatsapp", "recipient_type": "individual",
                               "to": recipient or self.config.owner}).raise_for_status()


def _text(body):
    return {"type": "text", "text": {"body": body}}


def _card(body, card_id, may_stage):
    actions = [("stage", "Approve"), ("ca", "Ask my CA")] if may_stage else [("ca", "Ask my CA")]
    buttons = [{"type": "reply", "reply": {"id": f"{key}:{card_id.hex}", "title": title}} for key, title in actions]
    return {"type": "interactive", "interactive": {"type": "button", "body": {"text": body[:1024]}, "action": {"buttons": buttons}}}


def _object(data):
    return data if isinstance(data, dict) else {}


def _objects(items):
    return (item for item in items if isinstance(item, dict)) if isinstance(items, list) else ()


def _process(app, graph, store, config, messages, budget):
    binding = hashlib.sha256(f"{config.phone_id}|{config.owner}|{config.company}|{config.state_code}".encode()).hexdigest()
    n = 0
    for phone_id, message in messages:
        if phone_id != config.phone_id or message.get("from") != config.owner:
            continue
        if message.get("type") not in ("image", "interactive"):
            continue
        try:
            stamp = int(message.get("timestamp", ""))
        except (ValueError, TypeError, OverflowError):
            continue
        if not time.time() - 24 * 3600 < stamp <= time.time() + 300:
            continue
        wamid = message["id"]
        with store.pg.tx(config.tenant) as c:
            # Serialize the demo tenant's state transitions, independent of the audit chain lock.
            c.execute("SELECT pg_advisory_xact_lock(hashtext(%s), 1)", (config.tenant,))
            c.execute("DELETE FROM whatsapp_events WHERE created_at < now() - interval '8 days'")
            c.execute("UPDATE whatsapp_events SET draft=NULL, reply=NULL WHERE created_at < now() - interval '24 hours'"
                      " AND (draft IS NOT NULL OR reply IS NOT NULL)")
            if not c.execute("SELECT 1 FROM whatsapp_events WHERE wamid=%s", (wamid,)).fetchone():
                if message["type"] == "image":
                    # Count attempted provider work even when Graph or the bill reader fails.
                    budget.charge(config.tenant, "whatsapp_photo", PHOTOS_PER_HOUR)
                    card, draft, reply = _photo(graph, store, config, message)
                else:
                    card, draft = None, None
                    reply = _button(app, c, config, binding, message)
                c.execute("INSERT INTO whatsapp_events (tenant_id, wamid, binding, card_id, draft, reply) VALUES (%s,%s,%s,%s,%s,%s)",
                          (config.tenant, wamid, binding, card, json.dumps(draft) if draft else None, json.dumps(reply) if reply else None))
                n += 1
        # Commit the card or batch before contacting Meta. A retry resends the same card, never creates a second batch.
        with store.pg.tx(config.tenant) as c:
            row = c.execute("SELECT reply FROM whatsapp_events WHERE wamid=%s AND binding=%s FOR UPDATE", (wamid, binding)).fetchone()
            if row and row[0]:
                graph.send(row[0])
                c.execute("UPDATE whatsapp_events SET reply=NULL WHERE wamid=%s", (wamid,))
    return n


def _photo(graph, store, config, message):
    try:
        photo, mime = graph.image(_object(message.get("image")).get("id"))
        result = tally.read_bill("", photo, mime, tally._ctx(store, config.tenant, config.company, config.state_code, "Bank Account", "Cash"))
    except HTTPException as exc:
        if exc.status_code in (413, 415, 422):
            return None, None, _text(exc.detail)
        raise
    draft = result["draft"]
    extracted = result["extracted"]
    flags = result["flags"]
    questions = result["questions"]
    review_flags = [flag for flag in flags if flag != "RATE_FROM_CGST_SGST" and not flag.startswith("NEW_LEDGER:")]
    may_stage = bool(draft and draft["lines"] and extracted.get("total_amount") and not questions and not review_flags)
    summary = [f"Supplier: {draft['party'] if draft else extracted.get('supplier_name', 'Unclear')}",
               f"Invoice: {draft['reference'] if draft else extracted.get('invoice_no', 'Unclear')}"]
    if draft and draft["lines"]:
        taxable = Decimal(draft["lines"][0]["amount"])
        total = sum(Decimal(line["amount"]) for line in draft["lines"] if line["side"] == "Cr")
        summary.extend((f"Taxable: INR {taxable:,.2f}", f"GST: INR {total - taxable:,.2f}", f"Total: INR {total:,.2f}"))
    else:
        summary.extend(f"{label}: {extracted.get(key, 'Unclear')}" for label, key in
                       (("Taxable", "taxable"), ("GST rate", "rate"), ("Printed total", "total_amount")))
    head = "\n".join(" ".join(line.split())[:104] for line in summary)
    issues = "\n".join(f"• {' '.join(note.split())[:150]}" for note in questions + flags)[:390]
    footer = "Approve to stage for review in Tally Approvals." if may_stage else "Please check the paper bill with your CA before staging."
    card_id = uuid.uuid4()
    return card_id, draft if may_stage else None, _card("\n".join(part for part in (head, issues, footer) if part), card_id, may_stage)


def _button(app, conn, config, binding, message):
    interactive = _object(message.get("interactive"))
    reply_id = _object(interactive.get("button_reply")).get("id")
    if interactive.get("type") != "button_reply" or not isinstance(reply_id, str) or not (match := REPLY_ID.fullmatch(reply_id)):
        return None
    action, card = match.groups()
    row = conn.execute("SELECT draft FROM whatsapp_events WHERE card_id=%s AND binding=%s AND created_at >= now() - interval '24 hours'",
                       (card, binding)).fetchone()
    if row is None or (action == "stage" and not row[0]):
        return _text("This card has expired or already needs review. Open Tally Approvals or send a new photo.")
    conn.execute("UPDATE whatsapp_events SET draft=NULL, card_id=NULL WHERE card_id=%s AND binding=%s", (card, binding))
    if action == "ca":
        return _text("Please ask your CA to review this bill. Nothing was staged for Tally.")
    result = app.state.tally_stage_vouchers(tally.BatchIn(company=config.company, drafts=[row[0]]),
                                           {"tenant_id": config.tenant, "role": "OWNER"}, conn=conn)
    return _text(f"Draft staged in Tally Approvals. Content hash: {result['payload_sha256'][:12]}. Open the workbench to review and approve the batch.")


def mount(app, secret: bytes, store, budget):
    seen = set()  # local mock, with no effects beyond counting deliveries

    @app.get(PATH)
    def verify(request: Request):
        token = os.environ.get("TAXSETU_WA_VERIFY_TOKEN", "")
        query = request.query_params
        challenge = query.get("hub.challenge", "")
        if not token or query.get("hub.mode") != "subscribe" or not hmac.compare_digest(query.get("hub.verify_token", "").encode(), token.encode()):
            raise HTTPException(403, "WhatsApp webhook verification failed")
        if not re.fullmatch(r"[0-9]{1,128}", challenge):
            raise HTTPException(400, "invalid WhatsApp challenge")
        return PlainTextResponse(challenge)

    @app.post(PATH)
    async def webhook(request: Request, x_hub_signature_256: str = Header(default="")):
        raw = bytearray()
        async for chunk in request.stream():
            if len(raw) + len(chunk) > MAX_EVENT_BYTES:
                raise HTTPException(413, "WhatsApp webhook event too large")
            raw.extend(chunk)
        good = "sha256=" + hmac.new(secret, raw, hashlib.sha256).hexdigest()
        if not secret or not hmac.compare_digest(x_hub_signature_256.encode(), good.encode()):
            raise HTTPException(401, "bad signature")
        try:
            entries = _object(json.loads(raw)).get("entry")
        except (ValueError, UnicodeError):
            raise HTTPException(400, "invalid WhatsApp webhook JSON") from None
        messages = []
        for entry in _objects(entries):
            for change in _objects(entry.get("changes")):
                value = _object(change.get("value"))
                pid = _object(value.get("metadata")).get("phone_number_id")
                for message in _objects(value.get("messages")):
                    wamid = message.get("id")
                    if isinstance(wamid, str) and 0 < len(wamid) <= 512 and wamid.isprintable():
                        messages.append((pid, message))
        if os.environ.get("TAXSETU_WA_LIVE") != "1":
            ids = {message["id"] for _, message in messages}
            new = len(ids - seen)
            if len(seen) > 10_000:
                seen.clear()
            seen.update(ids)
            return {"status": "queued", "new_messages": new}
        if not messages:
            return {"status": "processed", "new_messages": 0}
        if not hasattr(store, "pg"):
            raise HTTPException(503, "live WhatsApp needs the Postgres approval store")
        config = Config.from_env()

        def process():
            with httpx.Client(timeout=10, follow_redirects=False) as client:
                try:
                    return _process(app, Graph(config, client), store, config, messages, budget)
                except (httpx.HTTPError, ValueError):
                    raise HTTPException(502, "WhatsApp media or reply request failed") from None

        return {"status": "processed", "new_messages": await run_in_threadpool(process)}
