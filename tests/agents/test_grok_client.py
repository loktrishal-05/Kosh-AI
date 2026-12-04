import json

import httpx

from taxsetu_agents import grok_client
from taxsetu_agents.claude_llm import ClaudeLlm, llm_from_env


def test_grok_adapter_drives_claudellm(monkeypatch):
    seen = {}

    def handler(req):
        seen["body"] = json.loads(req.content)
        seen["auth"] = req.headers["authorization"]
        out = {"amount": "25000", "direction": "paid", "party": "Ravi", "head": "", "date": "", "mode": "cash"}
        return httpx.Response(200, json={"choices": [{"finish_reason": "stop", "message": {"content": json.dumps(out)}}],
                                         "usage": {"prompt_tokens": 7, "completion_tokens": 3}})

    real = httpx.post
    monkeypatch.setattr(grok_client.httpx, "post", lambda url, **kw: httpx.Client(transport=httpx.MockTransport(handler)).post(url, **kw))
    llm = ClaudeLlm(client=grok_client.grok_client("k"), model="m")
    assert llm.extract_entry("paid Ravi 25k cash") == {"amount": "25000", "direction": "paid", "party": "Ravi", "mode": "cash"}
    assert seen["auth"] == "Bearer k" and seen["body"]["response_format"]["json_schema"]["strict"] is True
    assert seen["body"]["messages"][0]["role"] == "system"
    assert real is not None


def test_no_key_no_client(monkeypatch):
    monkeypatch.delenv("XAI_API_KEY", raising=False)
    assert grok_client.grok_client() is None


def test_default_model_follows_the_endpoint(monkeypatch):
    import importlib
    monkeypatch.delenv("TAXSETU_GROK_MODEL", raising=False)
    monkeypatch.setenv("XAI_BASE_URL", "https://api.groq.com/openai/v1")
    assert importlib.reload(grok_client).MODEL == "openai/gpt-oss-120b"
    monkeypatch.setenv("XAI_BASE_URL", "https://api.x.ai/v1")
    assert importlib.reload(grok_client).MODEL == "grok-4"


def test_workbench_groq_routes_images_to_vision_and_keeps_text_model(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.delenv("LYZR_API_KEY", raising=False)
    monkeypatch.setenv("XAI_API_KEY", "test")
    monkeypatch.setattr(grok_client, "BASE", grok_client.GROQ_BASE)
    monkeypatch.setattr(grok_client, "MODEL", "openai/gpt-oss-120b")
    payloads = []

    def respond(url, *, json, **kwargs):
        payloads.append(json)
        return httpx.Response(200, request=httpx.Request("POST", url), json={
            "choices": [{"finish_reason": "stop", "message": {"content": '{"supplier_name":"Sample Traders"}'}}],
        })

    monkeypatch.setattr(grok_client.httpx, "post", respond)
    reader = llm_from_env()
    assert reader.extract_bill("", b"photo", "image/png") == {"supplier_name": "Sample Traders"}
    assert reader.extract_bill("Sample Traders") == {"supplier_name": "Sample Traders"}
    assert [payload["model"] for payload in payloads] == [grok_client.GROQ_VISION_MODEL, "openai/gpt-oss-120b"]
    assert payloads[0]["messages"][1]["content"][0]["type"] == "image_url"

    explicit_benchmark = ClaudeLlm(client=grok_client.grok_client("test"), model="openai/gpt-oss-120b")
    explicit_benchmark.extract_bill("", b"photo", "image/png")
    assert payloads[-1]["model"] == "openai/gpt-oss-120b"
