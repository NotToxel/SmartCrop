import { chromium } from "playwright";
import { ZipReader, Uint8ArrayReader, Uint8ArrayWriter } from "@zip.js/zip.js";
import { unzipSync } from "fflate";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 360, height: 780 },
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem(
      "cropperoni-v2",
      JSON.stringify({
        scanFaces: false,
        border: true,
        watermark: true,
        Portrait: { w: 320, h: 400 },
        Landscape: { w: 640, h: 360 },
      }),
    );
    window.showSaveFilePicker = async () => ({
      createWritable: async () => {
        window.chunks = [];
        return {
          write: async (chunk) => {
            if (window.fail)
              throw new DOMException("Full", "QuotaExceededError");
            window.chunks.push(chunk.slice());
          },
          close: async () => {
            window.closedZIP = true;
          },
          abort: async () => {
            window.aborted = true;
          },
        };
      },
    });
  });
  await page.goto(new URL("../Cropperoni.html", import.meta.url).href);
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles(["src/Portrait.jpg", "src/Lake.jpg"]);
  await page.locator("article").first().waitFor();
  const start = async (name) => {
    await page.locator("button.export").click();
    await page.getByRole("button", { name, exact: true }).click();
  };
  const download = page.waitForEvent("download");
  await start("Download ZIP");
  const expected = unzipSync(readFileSync(await (await download).path()));
  await start("Save ZIP to disk");
  await page.getByText(/Saved ZIP/).waitFor();
  const bytes = Uint8Array.from(
    await page.evaluate(async () => [
      ...new Uint8Array(await new Blob(window.chunks).arrayBuffer()),
    ]),
  );
  assert(
    await page.evaluate(() => window.closedZIP && window.chunks.length > 4),
  );
  assert(Buffer.from(bytes).includes(Buffer.from([80, 75, 6, 6])));
  const reader = new ZipReader(new Uint8ArrayReader(bytes), {
    useWebWorkers: false,
  });
  const entries = await reader.getEntries();
  assert.equal(entries.length, 4);
  for (const entry of entries)
    assert.deepEqual(
      await entry.getData(new Uint8ArrayWriter(), { checkSignature: true }),
      expected[entry.filename],
    );
  await reader.close();
  await page.evaluate(() => (window.fail = true));
  await start("Save ZIP to disk");
  await page
    .getByRole("alert")
    .filter({ hasText: /ZIP not saved.*Free up storage/ })
    .waitFor();
  assert(await page.evaluate(() => window.aborted));
  assert.deepEqual(errors, []);
  console.log("Mobile ZIP64 output matches ZIP and aborts on disk full");
} finally {
  await browser.close();
}
