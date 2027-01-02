import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";

const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 1280, height: 850 },
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "deviceMemory", { value: 2 });
    Object.defineProperty(navigator, "hardwareConcurrency", { value: 8 });
    localStorage.setItem(
      "cropperoni-v2",
      JSON.stringify({
        Portrait: { w: 320, h: 400, min: 0 },
        Landscape: { w: 640, h: 360, min: 0 },
      }),
    );
    window.mode = "stall";
    window.attempts = 0;
    window.Worker = class extends Worker {
      constructor(...args) {
        // Vite also tries a data URL when the blob worker is denied.
        if (String(args[0]).startsWith("blob:")) window.attempts++;
        if (window.mode === "blocked") throw Error("Workers blocked");
        super(...args);
      }
      postMessage(msg, ...args) {
        if (window.mode === "stall") {
          window.waiting = true;
          return;
        }
        return super.postMessage(msg, ...args);
      }
    };
  });
  await page.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const input = page.locator("input[type=file]").first();
  const buffer = readFileSync("src/Lake.jpg");
  const files = Array.from({ length: 12 }, (_, i) => ({
    buffer,
    name: i + ".jpg",
    mimeType: "image/jpeg",
  }));
  const idle = () =>
    page.locator(".progress").waitFor({ state: "hidden", timeout: 3000 });
  await input.setInputFiles(files);
  await page.waitForFunction(() => window.waiting);
  await page.locator(".progress .cancel").click();
  await idle();
  assert.equal(await page.locator("article").count(), 0);
  await page.evaluate(() => {
    window.mode = "blocked";
    window.attempts = 0;
  });
  await input.setInputFiles(files);
  await page.locator("h1 span").filter({ hasText: "12" }).waitFor();
  await idle();
  assert.equal(await page.evaluate(() => window.attempts), 2);
  const img = page.locator("article img").first();
  assert.equal(
    await img.evaluate(async (el) => {
      await el.decode();
      return el.naturalWidth;
    }),
    640,
  );
  await page.locator("button.export").click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download ZIP" }).click();
  assert.equal(
    Object.keys(unzipSync(readFileSync(await (await download).path()))).length,
    24,
  );
  await page.evaluate(() => {
    window.mode = "ok";
    window.attempts = 0;
  });
  await page.locator(".issue").first().click();
  await page.getByRole("button", { name: "Retry all" }).click();
  await page.locator(".issue").first().waitFor({ state: "hidden" });
  await idle();
  assert.equal(await page.evaluate(() => window.attempts), 1);
  assert.deepEqual(errors, []);
  console.log(
    "4x CPU slowdown, 2 GB hint, hung scan, blocked workers, fallback ZIP and retry passed",
  );
} finally {
  await browser.close();
}
