import test from "node:test";
import assert from "node:assert/strict";
import nextConfig from "../next.config.ts";

test("next.config enforces CSP and exports security headers for all routes", async () => {
  assert.equal(typeof nextConfig.headers, "function");
  assert.equal(typeof nextConfig.rewrites, "function");

  const rules = await nextConfig.headers!();
  assert.equal(rules.length, 1);
  assert.equal(rules[0].source, "/:path*");

  const headers = new Map(rules[0].headers.map(item => [item.key.toLowerCase(), item.value]));
  assert.equal(headers.get("x-content-type-options"), "nosniff");
  assert.equal(headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  assert.equal(headers.get("x-frame-options"), "DENY");
  assert.equal(headers.get("strict-transport-security"), "max-age=63072000; includeSubDomains");
  assert.equal(headers.get("cross-origin-opener-policy"), "same-origin");

  const permissions = headers.get("permissions-policy") ?? "";
  for (const directive of ["microphone=(self)", "camera=()", "geolocation=()", "payment=()", "usb=()"]) {
    assert.ok(permissions.includes(directive), `missing ${directive} in ${permissions}`);
  }

  assert.equal(headers.has("content-security-policy-report-only"), false);
  const csp = headers.get("content-security-policy") ?? "";
  assert.equal(csp.includes("'unsafe-eval'"), process.env.NODE_ENV === "development");
  for (const directive of [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
  ]) {
    assert.ok(csp.includes(directive), `missing ${directive} in ${csp}`);
  }
});
