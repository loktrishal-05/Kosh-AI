"""Sign-in for admin-created users and the opt-in shared demo account."""
import hmac
import logging
import os
import re
import time

from fastapi import HTTPException
from pydantic import BaseModel, Field

from . import auth, users

DEMO_TENANT = "00000000-0000-4000-8000-0000000000a1"        # the sandbox tenant seeded by the migrations
DEMO_USER, DEMO_PASSWORD = "demo.admin", "Demo@2026"
SESSION_TTL_S = 8 * 3600
MAX_FAILURES, WINDOW_S = 10, 300


def _enabled(name: str) -> bool:
    return os.environ.get(name, "").strip().lower() in ("1", "true", "yes", "on")


def pilot_enabled() -> bool:
    return _enabled("TAXSETU_PILOT")


def demo_enabled() -> bool:
    return _enabled("TAXSETU_DEMO_LOGIN") and not pilot_enabled()


def authenticate(username: str, password: str, user_store) -> dict | None:
    if demo_enabled():
        same = hmac.compare_digest(username.encode(), DEMO_USER.encode()) & hmac.compare_digest(password.encode(), DEMO_PASSWORD.encode())
        if same:
            return {"tenant_id": DEMO_TENANT, "role": "OWNER", "name": "Demo Admin", "demo": True}
    key = username.lower()
    try:
        user = user_store.lookup(key) if re.fullmatch(users.USERNAME_PATTERN, key) else None
    except Exception:                      # user store down or migration 0008 not applied: fail closed (401), never 500, and say why in the logs
        logging.getLogger(__name__).exception("user lookup failed")
        user = None
    verified = users.verify_password(password, user.password_hash if user else users.DUMMY_HASH)
    if user and verified and not user.disabled:
        return {"tenant_id": user.tenant_id, "role": user.role, "name": user.display_name}
    return None


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=128)


def mount(app, *, secret: bytes, tenant_exists, user_store, clock=time.time) -> None:
    failures: dict = {}                       # username -> (count, window start); in memory, per process

    @app.get("/api/v1/auth/demo-info", tags=["auth"])
    def demo_info():
        """Tells the sign-in page whether to offer the one-click demo and what to fill in. Nothing secret: it only answers when the demo account is on."""
        if not demo_enabled():
            return {"enabled": False}
        return {"enabled": True, "label": "Demo admin", "username": DEMO_USER, "password": DEMO_PASSWORD}

    @app.post("/api/v1/auth/login", tags=["auth"])
    def login(b: LoginIn):
        key = b.username.strip().lower()[:80]
        count, start = failures.get(key, (0, clock()))
        if clock() - start > WINDOW_S:
            count, start = 0, clock()
        if count >= MAX_FAILURES:
            raise HTTPException(429, "Too many wrong attempts. Wait a few minutes and try again.")
        claims = authenticate(b.username.strip(), b.password, user_store)
        if claims is None:
            failures[key] = (count + 1, start)
            raise HTTPException(401, "Wrong username or password.")
        failures.pop(key, None)
        if pilot_enabled() and claims["tenant_id"] == DEMO_TENANT:
            raise HTTPException(403, "The shared demo tenant is disabled in the pilot")
        if not tenant_exists(claims["tenant_id"]):
            if claims.get("demo"):
                raise HTTPException(503, "The demo workspace is not set up on this server yet.")
            raise HTTPException(401, "Wrong username or password.")
        token = auth.encode({"tenant_id": claims["tenant_id"], "role": claims["role"], "name": claims["name"]}, secret, ttl_s=SESSION_TTL_S)
        return {"token": token, "expires_in_s": SESSION_TTL_S, "user": {"name": claims["name"], "role": claims["role"], "demo": bool(claims.get("demo"))}}
