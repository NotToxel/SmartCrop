import { test } from "node:test";
import assert from "node:assert/strict";
import { scanLanes } from "../src/scanLanes.ts";
test("reserve extra scan workers for sizable JPEG collections on capable desktops", () => {
  const photos = Array(100).fill({
    file: { type: "image/jpeg", size: 3000000 },
  });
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
