import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ offline: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem(
      "cropperoni-v2",
      JSON.stringify({
        removeBackground: true,
        scanFaces: false,
        Portrait: { w: 320, h: 400 },
        Landscape: { enabled: false },
      }),
    );
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (msg, ...args) {
      if (msg?.cut && !window.stalled) {
        window.stalled = true;
        const close = this.terminate.bind(this);
        this.terminate = () => {
          window.terminated = true;
          close();
        };
        return;
      }
      return send.call(this, msg, ...args);
    };
  });
  await page.goto(new URL("../Cropperoni.html", import.meta.url).href);
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles("src/Portrait.jpg");
  await page.locator("article").first().waitFor();
  const start = async () => {
    await page.locator("button.export").click();
    await page.getByRole("button", { name: "Download ZIP" }).click();
  };
  await start();
  await page.waitForFunction(() => window.stalled);
  await page.getByRole("button", { name: "Cancel export" }).click();
  await page.getByText(/Export canceled.*No ZIP/).waitFor({ timeout: 2000 });
  assert(await page.evaluate(() => window.terminated));
  const downloaded = page.waitForEvent("download", { timeout: 60000 });
  await start();
  assert.equal(await (await downloaded).failure(), null);
  assert.deepEqual(errors, []);
  console.log(
    "Stalled background removal canceled and subsequent ZIP succeeded",
  );
} finally {
  await browser.close();
}
