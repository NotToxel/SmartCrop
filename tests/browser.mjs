import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 1360, height: 880 },
  });
  page.setDefaultTimeout(12000);
  page.on("console", (m) => {
    if (["warning", "error"].includes(m.type()))
      console.log(m.text().slice(0, 250));
  });
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto(new URL("../Cropperoni.html", import.meta.url).href);
  await page.waitForTimeout(900);
  const body = () => page.locator("body").innerText();
  console.log((await body()).slice(0, 350));
  await page.screenshot({ path: "dist/desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "dist/mobile.png" });
  await page.setViewportSize({ width: 1360, height: 880 });
  const click = (name) => page.getByRole("button", { name }).first().click();
  await click("Try sample");
  await page.getByRole("button", { name: /Add selected/ }).click();
  await page.locator("article").nth(4).waitFor();
  await page.locator(".progress").waitFor({ state: "hidden" });
  console.log((await body()).slice(0, 750));
  await page.screenshot({ path: "dist/batch.png" });
  await click("Export");
  const download = page.waitForEvent("download");
  await click("Download ZIP");
  const files = unzipSync(readFileSync(await (await download).path()));
  console.log(Object.keys(files));
  assert.equal(Object.keys(files).length, 9);
  assert.match(await body(), /1250 · 1 face/);
  assert.match(await body(), /667 · 9 faces/);
  assert.equal(await page.locator(".issue").count(), 0);
  assert.equal(
    await page
      .locator("input[type=file]")
      .last()
      .evaluate((el) => el.webkitdirectory),
    true,
  );
  const dims = async (bytes) =>
    page.evaluate(async (data) => {
      const bitmap = await createImageBitmap(
        new Blob([Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0))]),
      );
      return [bitmap.width, bitmap.height];
    }, Buffer.from(bytes).toString("base64"));
  assert.deepEqual(
    await dims(files["portrait/Portrait_portrait.jpg"]),
    [1080, 2340],
  );
  assert.deepEqual(
    await dims(files["landscape/Lake_landscape.jpg"]),
    [1920, 1080],
  );
  await page.locator('[title="Open preview"]').first().click();
  const box = await page.locator("dialog .view").first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 1, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await page
    .locator("dialog .pane")
    .first()
    .getByText(/Edited/)
    .waitFor();
  await page.locator("dialog .keep").first().click();
  await page.locator("dialog .skip").waitFor();
  await page.locator("dialog .view").first().press("ArrowRight");
  await page.locator("dialog .keep").first().waitFor();
  await page.keyboard.press("Escape");
  const filter = page.getByLabel("Filter", { exact: true });
  await filter.selectOption("Skipped");
  const skipped = page
    .locator("article .pane")
    .filter({ has: page.locator(".skip") });
  const rect = await skipped.locator(".view").boundingBox();
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(rect.x + 1, rect.y + rect.height / 2, { steps: 5 });
  await page
    .locator("article")
    .getByText(/Edited/)
    .waitFor();
  await page.mouse.up();
  await page.getByText("No photos match these filters.").waitFor();
  await filter.selectOption("All photos");
  await page.getByLabel("Orientation routing").selectOption("Crop both");
  assert.equal(await page.locator(".pane").count(), 10);
  await click("Output");
  await page.getByLabel("File format").selectOption("PNG");
  await page.getByRole("switch", { name: "Border" }).click();
  await page.getByRole("switch", { name: "Watermark" }).click();
  await page.getByRole("switch", { name: "Rename files" }).click();
  await page.locator('[title="Open preview"]').nth(1).click();
  await page.locator("dialog .keep").first().click();
  const single = page.waitForEvent("download");
  await click("Preview output");
  await page.locator("dialog .finished").last().waitFor();
  await click("Download kept");
  const out = await single;
  assert.equal(out.suggestedFilename(), "Lake_001.png");
  assert.deepEqual(await dims(readFileSync(await out.path())), [1920, 1080]);
  await page.reload();
  assert.equal(
    await page.getByLabel("Orientation routing").inputValue(),
    "Crop both",
  );
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles(["src/Portrait.jpg", "src/Portrait.jpg"]);
  await page.locator("article").first().waitFor();
  assert.equal(await page.locator("article").count(), 1);
  await click("Issues");
  assert.match(await body(), /Duplicate/);
  console.log("Offline browser checks passed");
} finally {
  await browser.close();
}
