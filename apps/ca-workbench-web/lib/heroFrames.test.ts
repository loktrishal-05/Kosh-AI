import test from "node:test";
import assert from "node:assert/strict";
import { beatAt, shouldLoadHeroFilm } from "./heroFrames.ts";

test("shouldLoadHeroFilm skips Data Saver and slow 2G/3G networks", () => {
  assert.equal(shouldLoadHeroFilm(undefined), true);
  assert.equal(shouldLoadHeroFilm({ saveData: false, effectiveType: "4g" }), true);
  assert.equal(shouldLoadHeroFilm({ saveData: true, effectiveType: "4g" }), false);
  for (const effectiveType of ["slow-2g", "2g", "3g"]) {
    assert.equal(shouldLoadHeroFilm({ saveData: false, effectiveType }), false);
  }
});

test("each third of the film shows its own story beat, clamped at both ends", () => {
  assert.equal(beatAt(0, 9), 0);
  assert.equal(beatAt(2.9, 9), 0);
  assert.equal(beatAt(3, 9), 1);
  assert.equal(beatAt(6.5, 9), 2);
  assert.equal(beatAt(9, 9), 2);          // the last frame holds on the stamp
  assert.equal(beatAt(-1, 9), 0);
  assert.equal(beatAt(4, 0), 0);          // metadata not loaded yet
  assert.equal(beatAt(4, Number.NaN), 0);
});
