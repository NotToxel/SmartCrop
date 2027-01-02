import { chromium } from "playwright";
import { unzipSync } from "fflate";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ offline: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const slot = (w, h) => ({ enabled: true, w, h, min: 0, preset: "" });
    localStorage.setItem(
      "cropperoni-v2",
      JSON.stringify({
        Portrait: slot(320, 400),
        Landscape: slot(640, 360),
        format: "JPEG",
        watermark: true,
        caption: "Test",
        border: true,
      }),
    );
  });
  await page.goto(new URL("../Cropperoni.html", import.meta.url).href);
  // PNG inputs use the separate encode-only worker even on large exports.
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles(
      Array.from({ length: 10 }, (_, i) => ({
        name: "image" + i + ".png",
        mimeType: "image/png",
        buffer: readFileSync(
          "src/samples/" + ["camera", "astronaut"][i % 2] + ".png",
        ),
      })),
    );
  await page.locator("article").first().waitFor();
  await page.locator(".progress").waitFor({ state: "hidden" });
  // Block only the new export worker on the second pass.
  await page.evaluate(() => {
    window.attempts = [];
    window.Worker = class extends Worker {
      constructor(...args) {
        window.attempts.push(new URL(args[0]).protocol);
        if (window.block) throw new Error("Worker unavailable");
        super(...args);
      }
    };
  });
  const exportFiles = async () => {
    await page.locator("button.export").click();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download ZIP" }).click();
    const archive = unzipSync(readFileSync(await (await download).path()));
    assert.equal(Object.keys(archive).length, 20);
    return Object.entries(archive).map(([name, data]) => [
      name,
      createHash("sha256").update(data).digest("hex"),
    ]);
  };
  const normal = await exportFiles();
  assert.deepEqual(await page.evaluate(() => window.attempts), ["blob:"]);
  await page.evaluate(() => {
    window.block = true;
  });
  const fallback = await exportFiles();
  assert.deepEqual(fallback, normal);
  // Vite retries its inline worker using a data URL if the blob URL is blocked.
  assert.deepEqual(await page.evaluate(() => window.attempts), [
    "blob:",
    "blob:",
    "data:",
  ]);
  assert.deepEqual(errors, []);
  console.log("Worker and fallback produced identical JPEGs");
} finally {
  await browser.close();
}
