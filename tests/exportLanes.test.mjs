import { test } from "node:test";
import assert from "node:assert/strict";
import { exportLimit, exportCapacity } from "../src/exportLanes.ts";
test("export workers follow memory, cores, touch and source dimensions", () => {
  const mp = 1e6;
  assert.equal(exportLimit(16, 32, false, 24 * mp), 6);
  assert.equal(exportLimit(16, 32, false, 32 * mp), 5);
  assert.equal(exportLimit(16, 32, true, 24 * mp), 2);
  assert.equal(exportLimit(12, 8, false, 24 * mp), 2);
  assert.equal(exportLimit(8, 4, false, 24 * mp), 1);
  assert.equal(exportLimit(8, 4, false, 3 * mp), 2);
  assert.equal(exportLimit(16, 0, false, 1 * mp), 1);
  assert.equal(exportLimit(2, 32, false, 1 * mp), 1);
});
test("sustained lag reduces parallelism, healthy ticks restore it within the failure ceiling", () => {
  const c = exportCapacity(6);
  const tick = (ms, n) => {
    for (let i = 0; i < n; i++) c.tick(ms);
  };
  assert.equal(c.target, 4);
  tick(100, 30);
  assert.equal(c.target, 6);
  c.tick(210);
  assert.equal(c.target, 6);
  c.tick(205);
  assert.equal(c.target, 5);
  tick(300, 12);
  assert.equal(c.target, 1);
  c.failure();
  tick(105, 120);
  assert.equal(c.target, 5);
});
