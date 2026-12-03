import test from "node:test";
import assert from "node:assert/strict";
import { MAX_BILL_BYTES, validateBillFile } from "./billFile.ts";

test("validateBillFile accepts JPG, PNG and WebP up to 5 MB and rejects others", () => {
  for (const type of ["image/jpeg", "image/png", "image/webp"]) {
    assert.doesNotThrow(() => validateBillFile({ type, size: MAX_BILL_BYTES }));
  }
  assert.throws(() => validateBillFile({ type: "image/gif", size: 1024 }), /JPG, PNG or WebP/);
  assert.throws(() => validateBillFile({ type: "image/jpeg", size: MAX_BILL_BYTES + 1 }), /5 MB/);
});
