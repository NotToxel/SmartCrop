import { test } from "node:test";
import assert from "node:assert/strict";
import { scanLanes, scanQueue } from "../src/scanLanes.ts";
test("reserve extra scan workers for sizable JPEG collections on capable desktops", () => {
  const photos = Array(100).fill({
    file: { type: "image/jpeg", size: 3000000 },
  });
  assert.equal(scanLanes(photos, 8, 2, false), 1);
  assert.equal(scanLanes(photos, 8, 4, true), 2);
  assert.equal(scanLanes(photos, 8, undefined, true), 2);
  assert.equal(scanLanes(photos, 16, 32, false), 8);
  assert.equal(scanLanes(photos, 12, 16, false), 6);
  assert.equal(scanLanes(photos, 16, undefined, false), 4);
  assert.equal(scanLanes(photos, 16, 8, false), 4);
  assert.equal(scanLanes(photos, 16, 32, true), 4);
  assert.equal(scanLanes(photos, 2, 32, false), 1);
  assert.equal(scanLanes(photos.slice(0, 3), 16, 32, false), 3);
  assert.equal(scanLanes(photos.slice(0, 20), 16, 32, false), 4);
  for (const file of [
    { type: "image/tiff", size: 1000 },
    { type: "image/jpeg", size: 17000000 },
  ])
    assert.equal(scanLanes([...photos, { file }], 16, 32, false), 4);
});

test("share detectors across decodes and serve waiting photos in order", async () => {
  const queue = scanQueue(8);
  assert.equal(queue.count, 10);
  assert.equal(scanQueue(8, 32).count, 12);
  const acquire = () => queue.acquire(24_000_000);
  const first = await Promise.all(Array.from({ length: 4 }, acquire));
  assert.deepEqual(first, [0, 1, 2, 3]);
  const waiting = Array.from({ length: 6 }, acquire);
  const assigned = [];
  for (const job of waiting) {
    queue.release(2);
    assigned.push(await job);
  }
  assert.deepEqual(assigned, [2, 2, 2, 2, 2, 2]);
  queue.release(2);
  assert.equal(await acquire(), 2);
});
test("expand detection for smaller images and retain conservative device limits", async () => {
  const queue = scanQueue(8);
  assert.deepEqual(
    await Promise.all(Array.from({ length: 8 }, () => queue.acquire(3000000))),
    [0, 1, 2, 3, 4, 5, 6, 7],
  );
  for (const n of [1, 2, 3, 4]) {
    const small = scanQueue(n);
    assert.equal(small.count, n);
    assert.equal(small.initial, n);
  }
});
