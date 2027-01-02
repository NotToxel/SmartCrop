import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ offline: true });
  await page.addInitScript(() => {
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
    const send = Worker.prototype.postMessage;
    window.count = 0;
    Worker.prototype.postMessage = function (msg, ...rest) {
      if (msg.regions) window.count++;
      return send.call(this, msg, ...rest);
    };
  });
  await page.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const buffer = readFileSync("src/Lake.jpg");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles(
      Array.from({ length: 12 }, (_, i) => ({
        name: "image" + i + ".jpg",
        buffer,
        mimeType: "image/jpeg",
      })),
    );
  await page.locator("article").first().waitFor();
  const start = async (name) => {
    await page.locator("button.export").click();
    await page.getByRole("button", { name, exact: true }).click();
  };
  const zip = page.waitForEvent("download");
  await start("Download ZIP");
  const entries = Object.entries(
    unzipSync(readFileSync(await (await zip).path())),
  );
  await page.evaluate(() => (window.count = 0));
  const downloads = [];
  page.on("download", (d) => downloads.push(d));
  await start("Download individual files");
  await page.getByText(/Downloads requested/).waitFor();
  await page.waitForTimeout(400);
  assert.equal(downloads.length, 24);
  assert.equal(await page.evaluate(() => window.count), 12);
  for (const [i, d] of downloads.entries()) {
    const [key, data] = entries[i];
    assert.equal(d.suggestedFilename(), key.split("/")[1]);
    assert.deepEqual(readFileSync(await d.path()), Buffer.from(data));
  }
  const next = page.waitForEvent("download");
  await start("Download individual files");
  await next;
  await page.getByRole("button", { name: "Cancel export" }).click();
  await page.getByText(/Export canceled/).waitFor();
  await page.waitForTimeout(250);
  const count = downloads.length;
  await page.waitForTimeout(300);
  assert(count > 24 && count < 48);
  assert.equal(downloads.length, count);
  console.log(
    "Ordered individual downloads, ZIP parity, worker usage and cancellation passed",
  );
} finally {
  await browser.close();
}
