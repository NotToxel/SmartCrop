import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 1280, height: 800 },
  });
  await page.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const toggle = (name) =>
    page.getByRole("switch", { name, exact: true }).click();
  const select = (name, value) =>
    page.getByLabel(name, { exact: true }).selectOption(value);
  const nav = () => page.locator("aside nav").boundingBox();
  assert.equal(
    await page.locator(".version").textContent(),
    "v" + JSON.parse(readFileSync("package.json")).version,
  );
  const rect = await nav();
  await click("Framing");
  assert.deepEqual(await nav(), rect);
  await click("Output");
  assert.deepEqual(await nav(), rect);
  await click("Sizes");
  await toggle("Landscape");
  await click("Portrait preset");
  await page.getByRole("button", { name: /^Square ·/ }).click();
  const bytes = await page.evaluate(
    async (data) => {
      const im = new Image();
      im.src = "data:image/jpeg;base64," + data;
      await im.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 300;
      canvas.height = 375;
      canvas.getContext("2d").drawImage(im, 0, 0, 300, 375);
      return canvas.toDataURL().split(",")[1];
    },
    readFileSync("src/Portrait.jpg", "base64"),
  );
  await page
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "small.png",
      mimeType: "image/png",
      buffer: Buffer.from(bytes, "base64"),
    });
  await page.locator("article").first().waitFor();
  await click("Output");
  await select("File format", "PNG");
  async function preview(engine) {
    await select("Resize engine", engine);
    await page.locator('[title="Open preview"]').first().click();
    await click("Preview output");
    const stats = await page.locator(".finished").evaluate(async (img) => {
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let opaque = 0,
        clear = 0,
        sum = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 245) opaque++;
        if (d[i + 3] < 10) clear++;
        sum += d[i];
      }
      return { width: canvas.width, height: canvas.height, opaque, clear, sum };
    });
    const report = await page.locator(".stats").innerText();
    assert.ok(report.startsWith(engine));
    assert.match(report, /PNG · [0-9.]+ (kB|MB) · [0-9]+ ms/);
    console.log(engine, stats);
    assert.equal(stats.width, 1080);
    assert.equal(stats.height, 1080);
    await page.keyboard.press("Escape");
    return stats;
  }
  // Count actual encodes across reopening the preview, changing settings and downloading.
  await page.evaluate(() => {
    window.encodes = 0;
    const encode = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (...args) {
      if (this.width === 1080 && this.height === 1080) window.encodes++;
      return encode.apply(this, args);
    };
  });
  const count = () => page.evaluate(() => window.encodes);
  const ai = await preview("AI upscale");
  const firstCount = await count();
  assert.ok(firstCount > 0);
  await page.locator('[title="Open preview"]').first().click();
  await click("Preview output");
  await page.locator(".finished").waitFor();
  assert.equal(await count(), firstCount);
  await page.keyboard.press("Escape");
  assert.equal(ai.opaque, 1080 ** 2);
  const pica = await preview("Pica");
  assert.notEqual(ai.sum, pica.sum);
  assert.ok((await count()) > firstCount);
  await toggle("Remove background");
  const picaCut = await preview("Pica");
  assert.ok(picaCut.clear > 100000);
  await toggle("Watermark");
  await select("Watermark type", "Text");
  await page.getByLabel("Watermark text", { exact: true }).fill("photographer");
  const cut = await preview("AI upscale");
  assert.ok(cut.clear > 100000 && cut.opaque > 100000);
  await select("Watermark type", "Image");
  await page
    .getByLabel("Watermark image", { exact: true })
    .setInputFiles("src/Lake.jpg");
  await page.locator(".controls img").waitFor();
  await toggle("Repeat across image");
  assert.notEqual((await preview("AI upscale")).sum, cut.sum);
} finally {
  await browser.close();
}
