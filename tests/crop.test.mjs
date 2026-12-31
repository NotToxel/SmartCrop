import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aspectRatio,
  frame,
  defaults,
  filename,
  dedupe,
  shape,
} from "../src/crop.ts";
const image = {
  w: 1200,
  h: 800,
  file: { name: "a.jpg" },
  faces: [],
  manual: {},
  keep: {},
};
const both = { ...defaults, route: "Crop both" };
const face = { x: 0.78, y: 0.2, w: 0.15, h: 0.25, score: 0.9 };
test("routing distinguishes square images, disabled presets and strict mode", () => {
  const square = { ...image, w: 800 };
  assert.equal(shape(square), "Square");
  for (const k of ["Portrait", "Landscape"]) {
    assert.ok(frame(square, defaults, k));
    assert.equal(
      frame(square, { ...defaults, route: "Match strictly" }, k),
      undefined,
    );
    assert.equal(
      frame(image, { ...both, [k]: { ...both[k], enabled: false } }, k),
      undefined,
    );
  }
  assert.ok(frame(image, defaults, "Portrait"));
  assert.ok(frame({ ...image, w: 600 }, defaults, "Landscape"));
  assert.equal(
    frame(image, { ...defaults, route: "Smart match" }, "Portrait"),
    undefined,
  );
});
test("all output windows stay inside the source and preserve aspect ratio", () => {
  for (const w of [10, 640, 800, 1280, 4000])
    for (const h of [30, 1080, 6000])
      for (const k of ["Portrait", "Landscape"]) {
        const t = frame({ ...image, w, h, faces: [face] }, both, k);
        assert.ok(t.x >= 0 && t.y >= 0 && t.x + t.w <= 1 && t.y + t.h <= 1);
        assert.ok(
          Math.abs((t.w * w) / (t.h * h) - both[k].w / both[k].h) < 1e-9,
        );
      }
});
test("prioritizes faces above threshold, centers others", () => {
  const t = frame({ ...image, faces: [face] }, both, "Portrait");
  assert.ok(t.x > 0.6 && t.kept);
  const low = frame(
    { ...image, faces: [{ ...face, score: 0.1 }] },
    both,
    "Portrait",
  );
  assert.equal(low.x, (1 - low.w) / 2);
});
test("moving keeps a clamped crop with a cut face until explicitly skipped", () => {
  const manual = { Portrait: { x: -5, y: 99 } };
  const t = frame({ ...image, manual, faces: [face] }, both, "Portrait");
  assert.equal(t.x, 0);
  assert.equal(t.y, 0);
  assert.equal(t.kept, true);
  assert.ok(
    !frame(
      { ...image, manual, faces: [face], keep: { Portrait: false } },
      both,
      "Portrait",
    ).kept,
  );
});
test("deduplicates overlapping detections by confidence", () => {
  assert.deepEqual(dedupe([{ ...face, x: 0.79, score: 0.5 }, face]), [face]);
});
test("handles unsafe path characters and sequence numbers", () => {
  const t = frame(image, both, "Portrait");
  assert.equal(
    filename(
      { ...both, rename: true, pattern: "ORIGINAL-NAME/xxx" },
      t,
      4,
      "png",
    ),
    "a_005.png",
  );
  assert.equal(filename(both, t, 0, "jpg"), "a_portrait.jpg");
});

test("ratio labels follow dimensions and distinguish approximations", () => {
  assert.equal(aspectRatio(1080, 1920), "9:16");
  assert.equal(aspectRatio(1920, 1080), "16:9");
  assert.equal(aspectRatio(1080, 1080), "1:1");
  assert.equal(aspectRatio(1200, 630), "≈ 1.9:1");
  assert.equal(aspectRatio(1001, 1000), "1001:1000");
});
test("rename fields use the source, output dimensions and local file time", () => {
  const photo = {
    ...image,
    file: {
      name: "DSC 0304.JPG",
      lastModified: new Date(2025, 1, 4, 6, 3, 2).getTime(),
      webkitRelativePath: "Work/Day one/DSC 0304.JPG",
    },
  };
  const t = frame(photo, both, "Landscape");
  const c = {
    ...both,
    rename: true,
    pattern:
      "{project}_{folder}_{date}_{time}_{number}_{slot}_{width}x{height}_xxx-{total}.{ext}",
    project: "Party",
    digits: 4,
    start: 9,
    letterCase: "Lowercase",
    spaces: "Hyphen",
  };
  assert.equal(
    filename(c, t, 1, "png", 8),
    "party_day-one_2025-02-04_06-03-02_0304_landscape_1920x1080_0010-8.jpg.png",
  );
  assert.equal(filename({ ...c, pattern: "CON. " }, t, 0, "jpg"), "_con.jpg");
});
