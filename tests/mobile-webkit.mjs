import { webkit } from "playwright";
import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
import assert from "node:assert/strict";

const browser = await webkit.launch({ headless: true });
try {
  const p = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 375, height: 750 },
  });
  p.setDefaultTimeout(18000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("http://localhost/app", (r) =>
    r.fulfill({ path: "Cropperoni.html", contentType: "text/html" }),
  );
  await p.addInitScript(() => {
    localStorage.setItem(
      "cropperoni-v2",
      JSON.stringify({
        scanFaces: false,
        Portrait: { w: 320, h: 400 },
        Landscape: { w: 640, h: 360 },
        border: true,
        watermark: true,
      }),
    );
  });
  await p.goto("http://localhost/app");
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles(["src/Lake.jpg", "src/Portrait.jpg"]);
  await p.locator("article").first().waitFor();
  await p.locator("button.export").click();
  const dialog = p.getByRole("dialog");
  assert.equal(
    await dialog.getByRole("button", { name: "Save ZIP to disk" }).count(),
    0,
  );
  for (const width of [320, 375, 430]) {
    await p.setViewportSize({ width, height: 740 });
    assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  }
  const download = p.waitForEvent("download");
  await dialog.getByRole("button", { name: "Download ZIP" }).click();
  const entries = unzipSync(readFileSync(await (await download).path()));
  assert.equal(Object.keys(entries).length, 4);
  assert.deepEqual(errors, []);
  console.log("Touch WebKit, mobile widths and four watermarked crops passed");
} finally {
  await browser.close();
}
