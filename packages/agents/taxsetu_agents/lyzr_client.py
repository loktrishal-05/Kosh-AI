"""Lyzr Studio Agent API behind the Anthropic-shaped `client.messages.create(...)` seam that ClaudeLlm calls.
Routes extraction tasks (`extract_invoice`, `extract_bill`, `extract_entry`, `suggest_ledgers`) to
`LYZR_INVOICE_AGENT_ID` and owner explanation tasks (`answer`, `draft`) to `LYZR_EXPLAINER_AGENT_ID`.
Every response stays UNTRUSTED data, re-validated by code and gated by `grounded()`/`validate_answer()`."""
import base64
import json
import os
import re
import uuid
from types import SimpleNamespace

import httpx

DEFAULT_BASE = "https://agent-prod.studio.lyzr.ai"
_FENCE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)
# Agents quote a screen label inside the answer without escaping it: {"answer": "... "GST to pay" ..."}.
_LOOSE_ANSWER = re.compile(r'\{\s*"answer"\s*:\s*"(.*)"\s*\}', re.DOTALL)


def _strip_fence(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = _FENCE.sub("", cleaned).strip()
    return cleaned


def _is_explainer(system: str) -> bool:
    low = system.lower()
    return "explain the facts" in low or "shop owner. use only these figures" in low


def _extract_blocks(messages) -> tuple[str, list[tuple[bytes, str]]]:
    parts: list[str] = []
    images: list[tuple[bytes, str]] = []
    for m in messages:
        content = m.get("content", "")
        if isinstance(content, str):
            parts.append(content)
            continue
        for b in content:
            if b.get("type") == "text":
                parts.append(b.get("text", ""))
            elif b.get("type") == "image":
                src = b.get("source") or {}
                raw = base64.b64decode(src.get("data", ""))
                images.append((raw, src.get("media_type", "image/jpeg")))
    return "\n\n".join(p for p in parts if p), images


class LyzrMessages:
    def __init__(
        self,
        api_key: str,
        invoice_agent_id: str = "",
        explainer_agent_id: str = "",
        base_url: str = DEFAULT_BASE,
        user_id: str = "kosh-ai",
        timeout: float = 60.0,
        fallback=None,
    ):
        self.key = api_key
        self.invoice_agent_id = invoice_agent_id
        self.explainer_agent_id = explainer_agent_id
        self.base_url = base_url.rstrip("/")
        self.user_id = user_id
        self.timeout = timeout
        self.fallback = fallback

    def _agent_for(self, system: str) -> str:
        if _is_explainer(system):
            return self.explainer_agent_id
        return self.invoice_agent_id

    def _upload_asset(self, raw: bytes, media_type: str) -> str:
        ext = media_type.split("/")[-1].replace("jpeg", "jpg")
        r = httpx.post(
            f"{self.base_url}/v3/assets/upload",
            headers={"x-api-key": self.key},
            files={"files": (f"bill.{ext}", raw, media_type)},
            timeout=self.timeout,
        )
        r.raise_for_status()
        data = r.json()
        results = data.get("results") if isinstance(data, dict) else None
        if isinstance(results, list) and results and isinstance(results[0], dict):
            data = results[0]                    # live API: {"results": [{"success": true, "asset_id": ...}]}
        asset_id = data.get("asset_id") or data.get("id") or ""
        if not asset_id:
            raise ValueError("Lyzr asset upload returned no asset_id")
        return str(asset_id)

    def _call_fallback(self, max_tokens: int, system: str, messages, output_config, kw):
        return self.fallback.messages.create(
            max_tokens=max_tokens, system=system, messages=messages, output_config=output_config, **kw
        )

    def create(self, model: str = "lyzr", max_tokens: int = 1024, system: str = "", messages=(), output_config=None, **kw):
        agent_id = self._agent_for(system)
        if not agent_id:
            if self.fallback is not None:
                return self._call_fallback(max_tokens, system, messages, output_config, kw)
            raise ValueError("No Lyzr agent ID configured")

        prompt, images = _extract_blocks(messages)
        schema = ((output_config or {}).get("format") or {}).get("schema")
        full_message = f"{system}\n\n{prompt}".strip() if system else prompt
        if schema:
            full_message += f"\n\nReturn ONLY valid JSON matching this schema:\n{json.dumps(schema)}"

        try:
            assets = [self._upload_asset(raw, mt) for raw, mt in images]
            payload = {
                "user_id": self.user_id,
                "agent_id": agent_id,
                "session_id": f"kosh-{uuid.uuid4().hex}",
                "message": full_message,
            }
            if assets:
                payload["assets"] = assets
            r = httpx.post(
                f"{self.base_url}/v3/inference/chat/",
                json=payload,
                headers={"x-api-key": self.key},
                timeout=self.timeout,
            )
            r.raise_for_status()
            data = r.json()
            if not isinstance(data, dict):
                raise ValueError("Invalid Lyzr inference response")
            response = next((data[key] for key in ("agent_response", "response", "output", "message")
                             if isinstance(data.get(key), str) and data[key].strip()), "")
            raw_text = response.strip()
            if not raw_text:
                raise ValueError("Lyzr returned no answer")
            if schema:
                text = _strip_fence(raw_text)
                if schema.get("required") == ["answer"] and text and not text.startswith("{"):
                    text = json.dumps({"answer": text})
                try:
                    json.loads(text)
                except ValueError:
                    loose = _LOOSE_ANSWER.fullmatch(text) if schema.get("required") == ["answer"] else None
                    if not loose:
                        raise
                    text = json.dumps({"answer": loose.group(1)}, ensure_ascii=False)
                if not isinstance(json.loads(text), dict):
                    raise ValueError("Lyzr returned a non-object response")
            else:
                text = raw_text
            return SimpleNamespace(stop_reason="end_turn", content=[SimpleNamespace(type="text", text=text)], usage=None,
                                   provider="lyzr")
        except (httpx.HTTPError, ValueError):
            if self.fallback is not None:
                return self._call_fallback(max_tokens, system, messages, output_config, kw)
            raise


def lyzr_client(
    api_key: str | None = None,
    invoice_agent_id: str | None = None,
    explainer_agent_id: str | None = None,
    fallback=None,
):
    key = (api_key if api_key is not None else os.environ.get("LYZR_API_KEY", "")).strip()
    inv = (invoice_agent_id if invoice_agent_id is not None else os.environ.get("LYZR_INVOICE_AGENT_ID", "")).strip()
    exp = (explainer_agent_id if explainer_agent_id is not None else os.environ.get("LYZR_EXPLAINER_AGENT_ID", "")).strip()
    if not key or not (inv or exp):
        return None
    base = os.environ.get("LYZR_BASE_URL", DEFAULT_BASE).strip() or DEFAULT_BASE
    user_id = os.environ.get("LYZR_USER_ID", "kosh-ai").strip() or "kosh-ai"
    return SimpleNamespace(
        messages=LyzrMessages(
            api_key=key,
            invoice_agent_id=inv,
            explainer_agent_id=exp,
            base_url=base,
            user_id=user_id,
            fallback=fallback,
        )
    )
