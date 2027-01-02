// Exercise actual archive offsets above 4 GiB without storing 4 GiB on disk.
// The disk test separately checks real JPEG bytes. This one supplies large
// synthetic blobs in place of worker results and counts streamed bytes.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
      }),
    );
    const send = Worker.prototype.postMessage;
    const data = new Blob([new Uint8Array(16 * 1024 * 1024)], {
      type: "image/jpeg",
    });
    Worker.prototype.postMessage = function (job, ...args) {
      if (!job.regions) return send.call(this, job, ...args);
      setTimeout(
        () =>
          this.dispatchEvent(
            new MessageEvent("message", { data: job.regions.map(() => data) }),
          ),
        0,
      );
    };
    window.showSaveFilePicker = async () => ({
      createWritable: async () => {
        let total = 0,
          tail = [],
          size = 0;
        return {
          write: async (chunk) => {
            total += chunk.byteLength;
            tail.push(chunk.slice());
            size += chunk.byteLength;
            while (size - tail[0].byteLength > 65536)
              size -= tail.shift().byteLength;
          },
          close: async () => {
            const view = new DataView(await new Blob(tail).arrayBuffer());
            for (let i = view.byteLength - 56; i >= 0; i--) {
              if (view.getUint32(i, true) !== 0x06064b50) continue;
              const start = Number(view.getBigUint64(i + 48, true));
              window.record = {
                total,
                start,
                entries: Number(view.getBigUint64(i + 32, true)),
                signature: view.getUint32(start - total + size, true),
              };
              break;
            }
          },
          abort: async () => {},
        };
      },
    });
  });
  await page.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const buffer = readFileSync("src/Lake.jpg");
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles(
      Array.from({ length: 129 }, (_, i) => ({
        name: i + ".jpg",
        mimeType: "image/jpeg",
        buffer,
      })),
    );
  await page.locator("h1 span").filter({ hasText: "129" }).waitFor();
  await page.locator("button.export").click();
  await page.getByRole("button", { name: "Save ZIP to disk" }).click();
  await page.getByText(/Saved ZIP/).waitFor({ timeout: 240000 });
  const record = await page.evaluate(() => window.record);
  console.log(record);
  assert.equal(record.entries, 258);
  assert(record.start > 2 ** 32);
  assert.equal(record.signature, 0x02014b50);
} finally {
  await browser.close();
}
