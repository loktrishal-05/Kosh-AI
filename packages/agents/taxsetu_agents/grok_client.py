"""xAI (Grok) behind the Anthropic-shaped `client.messages.create(...)` that ClaudeLlm calls, so one set of prompts, schemas and re-validation serves both.
Uses xAI's OpenAI-compatible chat endpoint over httpx (already a dependency); no extra SDK. The answer is still UNTRUSTED data, checked downstream.
Model: TAXSETU_GROK_MODEL (default below; list what your key can use with `python scripts/live_claude_check.py --provider grok --list-models`)."""
import os
import time
from types import SimpleNamespace

import httpx

GROQ_BASE = "https://api.groq.com/openai/v1"
XAI_BASE = "https://api.x.ai/v1"
GROQ_VISION_MODEL = "qwen/qwen3.8-27b"
BASE = os.environ.get("XAI_BASE_URL", XAI_BASE).rstrip("/")
MODEL = os.environ.get("TAXSETU_GROK_MODEL") or ("openai/gpt-oss-120b" if "groq" in BASE else "grok-4")      # a Groq endpoint needs a Groq model name


def _content(blocks):
    if isinstance(blocks, str):
        return blocks
    out = []
    for b in blocks:
        if b["type"] == "text":
            out.append({"type": "text", "text": b["text"]})
        elif b["type"] == "image":
            s = b["source"]
            out.append({"type": "image_url", "image_url": {"url": f"data:{s['media_type']};base64,{s['data']}"}})
    return out


class GrokMessages:
    def __init__(self, api_key: str, timeout: float = 60.0, *, image_model: str = ""):
        self.key, self.timeout = api_key, timeout
        self.image_model = image_model

    def create(self, model: str = MODEL, max_tokens: int = 1024, system: str = "", messages=(), output_config=None, **_):
        if self.image_model and any(
            block["type"] == "image"
            for message in messages if not isinstance(message["content"], str)
            for block in message["content"]
        ):
            model = self.image_model
        body = {"model": model, "max_tokens": max_tokens, "temperature": 0,
                "messages": [{"role": "system", "content": system}] +
                            [{"role": m["role"], "content": _content(m["content"])} for m in messages]}
        if "gpt-oss" in model:      # reasoning model: reasoning tokens count against max_tokens, so keep it short and leave room
            body.update(reasoning_effort="low", max_tokens=max(max_tokens, 2000))
        schema = ((output_config or {}).get("format") or {}).get("schema")
        if schema:
            body["response_format"] = {"type": "json_schema", "json_schema": {"name": "out", "strict": True, "schema": schema}}
        for attempt in range(5):        # free tiers rate-limit in bursts: wait as told, then retry
            r = httpx.post(f"{BASE}/chat/completions", json=body, headers={"authorization": f"Bearer {self.key}"}, timeout=self.timeout)
            if r.status_code not in (429, 500, 502, 503) or attempt == 4:
                break
            time.sleep(min(float(r.headers.get("retry-after", 0) or 0) or 2 ** attempt, 30))
        if r.status_code == 400 and "json_validate_failed" in r.text:      # model produced no valid JSON: same as an empty answer upstream
            return SimpleNamespace(stop_reason="end_turn", content=[SimpleNamespace(type="text", text="")], usage=None)
        r.raise_for_status()
        data = r.json()
        choice = data["choices"][0]
        stop = {"length": "max_tokens", "content_filter": "refusal"}.get(choice.get("finish_reason"), "end_turn")
        u = data.get("usage") or {}
        return SimpleNamespace(stop_reason=stop, content=[SimpleNamespace(type="text", text=choice["message"].get("content") or "")],
                               usage=SimpleNamespace(input_tokens=u.get("prompt_tokens", 0), output_tokens=u.get("completion_tokens", 0)),
                               provider="groq" if BASE == GROQ_BASE else "grok")


def list_models(api_key: str) -> list[str]:
    r = httpx.get(f"{BASE}/models", headers={"authorization": f"Bearer {api_key}"}, timeout=30)
    r.raise_for_status()
    return sorted(m["id"] for m in r.json().get("data", []))


def grok_client(api_key: str | None = None, *, image_model: str = ""):
    key = api_key or os.environ.get("XAI_API_KEY", "").strip()
    return SimpleNamespace(messages=GrokMessages(key, image_model=image_model)) if key else None
