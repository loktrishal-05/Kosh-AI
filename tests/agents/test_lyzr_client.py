import json
from types import SimpleNamespace

import httpx
import pytest

from taxsetu_agents import ExplainerHandoffAgent, grok_client, lyzr_client
from taxsetu_agents.claude_llm import BILL_KEYS, ClaudeLlm, llm_from_env
from taxsetu_engine.gst import gstin_check_char
from taxsetu_mcp import mesh
from taxsetu_api.hitl import HitlGate


def test_lyzr_adapter_uploads_bill_image_and_routes_to_invoice_agent(monkeypatch):
    seen = []

    def handler(req):
        seen.append({"url": str(req.url), "auth": req.headers.get("x-api-key"), "content": req.content})
        if req.url.path.endswith("/v3/assets/upload"):
            assert b'name="files"' in req.content          # Lyzr rejects any other field name with 422
            return httpx.Response(200, json={"results": [{"success": True, "asset_id": "asset-99", "type": "image"}]})
        payload = {**{k: "val" for k in BILL_KEYS}, "supplier_name": "Rao Traders", "taxable": "10000", "rate": "18", "total_amount": "11800"}
        return httpx.Response(200, json={"status": "success", "agent_response": f"```json\n{json.dumps(payload)}\n```"})

    monkeypatch.setattr(lyzr_client.httpx, "post", lambda url, **kw: httpx.Client(transport=httpx.MockTransport(handler)).post(url, **kw))
    client = lyzr_client.lyzr_client(api_key="lyzr-secret", invoice_agent_id="inv-agent", explainer_agent_id="exp-agent")
    llm = ClaudeLlm(client=client, model="lyzr", provider="lyzr")

    out = llm.extract_bill("Sri Rao Traders", image=b"\xff\xd8\xff", media_type="image/jpeg")
    assert out["supplier_name"] == "Rao Traders" and out["total_amount"] == "11800"
    assert llm.response_provider == "lyzr"
    assert len(seen) == 2
    assert seen[0]["url"].endswith("/v3/assets/upload") and seen[0]["auth"] == "lyzr-secret"
    chat_body = json.loads(seen[1]["content"])
    assert chat_body["agent_id"] == "inv-agent" and chat_body["assets"] == ["asset-99"]


def test_lyzr_explainer_routes_to_explainer_agent_and_grounded_still_gates_numbers(monkeypatch):
    agents_called = []

    def handler(req):
        body = json.loads(req.content)
        agents_called.append(body["agent_id"])
        if "Return ONLY valid JSON" in body["message"]:
            return httpx.Response(200, json={"response": json.dumps({"answer": "Your net payable is Rs 9,999."})})
        return httpx.Response(200, json={"response": "Your net payable is Rs 9,999."})

    monkeypatch.setattr(lyzr_client.httpx, "post", lambda url, **kw: httpx.Client(transport=httpx.MockTransport(handler)).post(url, **kw))
    client = lyzr_client.lyzr_client(api_key="lyzr-secret", invoice_agent_id="inv-agent", explainer_agent_id="exp-agent")
    llm = ClaudeLlm(client=client, model="lyzr", provider="lyzr")

    assert llm.answer("How much?", {"topic": "GST", "items": [{"label": "Net", "value": "60.00", "unit": "INR"}]}, "en") == "Your net payable is Rs 9,999."
    gate = HitlGate(b"k")
    gstin = "27AAAAA1111A1Z" + gstin_check_char("27AAAAA1111A1Z")
    res = ExplainerHandoffAgent(mesh(gate.agent_tools.stage), llm).run("T", "91", "en", gstin, "102026", "Co", "GSTR3B", {"out": "100.00", "itc": "40.00", "net": "60.00"}, [])
    assert agents_called == ["exp-agent", "exp-agent"]
    assert res["llm_rejected"] and "9,999" not in res["summary_text"] and "60.00" in res["summary_text"]


def test_an_answer_with_unescaped_quotes_stays_on_lyzr(monkeypatch):
    # The live explainer agent quotes the screen label without escaping it, which is not valid JSON.
    loose = '{"answer": "स्क्रीन पर "GST to pay this month" के आगे 18450 INR है।"}'
    monkeypatch.setattr(lyzr_client.httpx, "post", lambda url, **kw: httpx.Client(transport=httpx.MockTransport(
        lambda req: httpx.Response(200, json={"response": loose}))).post(url, **kw))
    fallback = SimpleNamespace(messages=SimpleNamespace(create=lambda **kw: pytest.fail("fell back")))
    client = lyzr_client.lyzr_client(api_key="k", invoice_agent_id="inv", explainer_agent_id="exp", fallback=fallback)
    out = ClaudeLlm(client=client, model="lyzr", provider="lyzr").answer("कितना?", {"items": [{"label": "GST to pay this month", "value": "18450"}]}, "hi")
    assert out == 'स्क्रीन पर "GST to pay this month" के आगे 18450 INR है।'


def test_llm_from_env_prefers_lyzr_ahead_of_grok_and_falls_back_cleanly(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setenv("LYZR_API_KEY", "lyzr-k")
    monkeypatch.setenv("LYZR_INVOICE_AGENT_ID", "inv-1")
    monkeypatch.setenv("XAI_API_KEY", "xai-k")

    llm = llm_from_env()
    assert llm is not None and llm.provider == "lyzr"

    seen_models = []

    def handler(req):
        if "lyzr" in str(req.url):
            return httpx.Response(402, json={"detail": "credits exhausted"})
        body = json.loads(req.content)
        seen_models.append(body["model"])
        out = {"amount": "5000", "direction": "paid", "party": "BESCOM", "head": "Electricity Charges", "date": "", "mode": "bank"}
        return httpx.Response(200, json={"choices": [{"finish_reason": "stop", "message": {"content": json.dumps(out)}}]})

    monkeypatch.setattr(httpx, "post", lambda url, **kw: httpx.Client(transport=httpx.MockTransport(handler)).post(url, **kw))
    assert llm.extract_entry("paid bescom 5000") == {"amount": "5000", "direction": "paid", "party": "BESCOM", "head": "Electricity Charges", "mode": "bank"}
    assert llm.response_provider == ("groq" if grok_client.BASE == grok_client.GROQ_BASE else "grok")
    assert seen_models == [grok_client.MODEL]

    # Turning Lyzr env vars off falls back to Grok, then None (rules)
    monkeypatch.delenv("LYZR_API_KEY")
    monkeypatch.delenv("LYZR_INVOICE_AGENT_ID")
    grok_llm = llm_from_env()
    assert grok_llm is not None and grok_llm.provider == "grok"

    monkeypatch.delenv("XAI_API_KEY")
    assert llm_from_env() is None


def test_a_missing_explainer_agent_uses_the_fallback_not_the_invoice_agent(monkeypatch):
    calls = []

    def handler(req):
        calls.append(req.url.host)
        assert "lyzr" not in req.url.host
        return httpx.Response(200, json={"choices": [{"finish_reason": "stop",
                                                     "message": {"content": '{"answer":"देय कर 60.00 रुपये है।"}'}}]})

    monkeypatch.setattr(httpx, "post", lambda url, **kw: httpx.Client(transport=httpx.MockTransport(handler)).post(url, **kw))
    fallback = grok_client.grok_client(api_key="fake-fallback")
    client = lyzr_client.lyzr_client(api_key="fake-lyzr", invoice_agent_id="invoice-agent", explainer_agent_id="", fallback=fallback)
    llm = ClaudeLlm(client=client, model="lyzr", provider="lyzr")
    assert llm.answer("कितना कर देना है?", {"items": [{"label": "देय कर", "value": "60.00"}]}, "hi") == "देय कर 60.00 रुपये है।"
    assert len(calls) == 1 and llm.response_provider != "lyzr"
