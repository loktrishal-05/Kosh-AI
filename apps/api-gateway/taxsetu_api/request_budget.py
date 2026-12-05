"""Bound paid calls across instances; retain one counter per tenant and scope."""
import time
from threading import Lock

from fastapi import HTTPException

WINDOW_SECONDS = 3600


class RequestBudget:
    def __init__(self, pg=None, clock=time.time):
        self.pg = pg
        self.clock = clock
        self.lock = Lock()
        self.window = None
        self.counts = {}

    def charge(self, tenant, scope, limit):
        now = int(self.clock())
        window = now - now % WINDOW_SECONDS
        try:
            allowed = self._charge_postgres(tenant, scope, limit, window) if self.pg else self._charge_local(tenant, scope, limit, window)
        except Exception as exc:
            # Main deploys automatically; keep existing deployments usable until the operator applies 0011.
            if getattr(exc, "sqlstate", None) != "42P01":
                raise
            allowed = self._charge_local(tenant, scope, limit, window)
        if not allowed:
            raise HTTPException(429, "Hourly limit reached. Try again later.",
                                headers={"Retry-After": str(window + WINDOW_SECONDS - now)})

    def _charge_local(self, tenant, scope, limit, window):
        with self.lock:
            if self.window != window:
                self.counts.clear()
                self.window = window
            key = (tenant, scope)
            count = self.counts.get(key, 0)
            if count >= limit:
                return False
            self.counts[key] = count + 1
            return True

    def _charge_postgres(self, tenant, scope, limit, window):
        with self.pg.tx(tenant) as conn:
            return conn.execute(
                """
                INSERT INTO request_budgets (tenant_id, scope, window_start, used)
                VALUES (%s, %s, %s, 1)
                ON CONFLICT (tenant_id, scope) DO UPDATE
                SET window_start = EXCLUDED.window_start,
                    used = CASE WHEN request_budgets.window_start = EXCLUDED.window_start
                                THEN request_budgets.used + 1 ELSE 1 END
                WHERE request_budgets.window_start < EXCLUDED.window_start
                   OR (request_budgets.window_start = EXCLUDED.window_start
                       AND request_budgets.used < %s)
                RETURNING 1
                """,
                (tenant, scope, window, limit),
            ).fetchone() is not None
