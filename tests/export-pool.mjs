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
        scanFaces: false,
        metadata: true,
      }),
    );
  });
  await page.goto(new URL("../Cropperoni.html", import.meta.url).href);
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles(
      Array.from({ length: 10 }, (_, i) => ({
        name: "image" + i + ".jpg",
        mimeType: "image/jpeg",
        buffer: readFileSync("src/" + ["Lake", "Portrait"][i % 2] + ".jpg"),
      })),
    );
  await page.locator("article").first().waitFor();
  await page.locator(".progress").waitFor({ state: "hidden" });
  // Block only the new export worker on the second pass.
  await page.evaluate(() => {
    window.jobs = [];
    window.live = 0;
    window.Worker = class extends Worker {
      constructor(...args) {
        if (window.block) throw new Error("Worker unavailable");
        super(...args);
        window.live++;
      }
      terminate() {
        window.live--;
        super.terminate();
      }
      postMessage(message, ...args) {
        if (message.regions) {
          window.jobs.push(message.regions.length);
          if (window.stall) return;
          if (window.delay) {
            setTimeout(() => super.postMessage(message, ...args), window.delay);
            return;
          }
        }
        return super.postMessage(message, ...args);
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
  const calls = await page.evaluate(() => window.jobs);
  assert.equal(calls.length, 10);
  assert(calls.every((n) => n === 2));
  assert.equal(await page.evaluate(() => window.live), 0);
  assert.deepEqual(
    normal.map(([name]) => name),
    Array.from({ length: 10 }, (_, i) => [
      "portrait/image" + i + "_portrait.jpg",
      "landscape/image" + i + "_landscape.jpg",
    ]).flat(),
  );
  await page.evaluate(() => {
    window.block = true;
  });
  assert.deepEqual(await exportFiles(), normal);
  await page.locator("[title='Open preview']").first().click();
  await page
    .getByRole("button", { name: "Preview output", exact: true })
    .click();
  const preview = await page
    .getByAltText("Portrait export preview")
    .evaluate(async (image) => {
      const bytes = await (await fetch(image.src)).arrayBuffer();
      return Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
        (n) => n.toString(16).padStart(2, "0"),
      ).join("");
    });
  assert.equal(preview, normal[0][1]);
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    window.block = false;
    window.jobs = [];
  });
  assert.deepEqual(await exportFiles(), normal);
  // Give the meter enough completions to estimate throughput on a narrow display.
  await page.setViewportSize({ width: 360, height: 740 });
  await page.evaluate(() => {
    window.delay = 1150;
  });
  const saving = exportFiles();
  const timing = page.locator(".exportTiming");
  await timing.filter({ hasText: /crops\/s/ }).waitFor({ timeout: 15000 });
  assert(await timing.evaluate((node) => node.scrollWidth <= node.clientWidth));
  assert(
    await page
      .locator("dialog")
      .evaluate((node) => node.scrollWidth <= node.clientWidth),
  );
  await page.locator("dialog").screenshot({ path: "dist/worker-progress.png" });
  assert.deepEqual(await saving, normal);
  await page.evaluate(() => {
    window.delay = 0;
  });
  // Simulate a stalled worker. Cancel must not wait for the 30-second timeout.
  await page.evaluate(() => {
    window.stall = true;
    window.jobs = [];
  });
  let downloaded = false;
  page.once("download", () => {
    downloaded = true;
  });
  await page.locator("button.export").click();
  await page.getByRole("button", { name: "Download ZIP" }).click();
  await page.waitForFunction(() => window.jobs.length);
  await page.getByRole("button", { name: "Cancel export" }).click();
  await page
    .getByText(/Export canceled/)
    .first()
    .waitFor({ timeout: 2000 });
  assert.equal(await page.evaluate(() => window.live), 0);
  assert.equal(downloaded, false);
  // A small export uses the page renderer. The two crops share one decode.
  await page.reload();
  await page.locator("input[type=file]").first().setInputFiles("src/Lake.jpg");
  await page.locator("article").first().waitFor();
  await page.locator(".progress").waitFor({ state: "hidden" });
  await page.evaluate(() => {
    window.reads = 0;
    const bitmap = window.createImageBitmap.bind(window);
    window.createImageBitmap = (file, ...args) => {
      if (file instanceof File) window.reads++;
      return bitmap(file, ...args);
    };
  });
  await page.locator("button.export").click();
  const small = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download ZIP" }).click();
  const pair = unzipSync(readFileSync(await (await small).path()));
  assert.equal(Object.keys(pair).length, 2);
  assert.equal(await page.evaluate(() => window.reads), 1);
  assert.deepEqual(errors, []);
  console.log("Paired exports, worker fallback, preview and cache match");
} finally {
  await browser.close();
}
