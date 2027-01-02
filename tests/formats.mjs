import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { unzipSync } from "fflate";
import { initializeImageMagick, ImageMagick } from "@imagemagick/magick-wasm";
await initializeImageMagick(
  readFileSync("node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm"),
);
const heic = process.env.HEIC_FIXTURE
  ? readFileSync(process.env.HEIC_FIXTURE)
  : Buffer.from(
      await (
        await fetch(
          "https://raw.githubusercontent.com/strukturag/libheif/master/examples/example.heic",
        )
      ).arrayBuffer(),
    );
assert.equal(
  createHash("sha256").update(heic).digest("hex"),
  "7f8b363e4936c0666a25f64f3a92fda10bd8e5453be4592530b65a55dd98f3f2",
);
const fixture = (format) =>
  ImageMagick.read(readFileSync("src/Portrait.jpg"), (image) => {
    image.resize(400, 500);
    return image.write(format, (b) => Buffer.from(b));
  });
const files = [
  ["Phone.HEIC", heic],
  ["Scan.tif", fixture("TIFF")],
  ["Broken.heic", Buffer.from("invalid")],
  ["Copy.HEIF", heic],
  ["Art.psd", fixture("PSD")],
  ["Texture.tga", fixture("TGA")],
  ["Still.tiff", fixture("TIFF")],
  ["Native.jpg", readFileSync("src/Lake.jpg")],
].map(([name, buffer]) => ({
  name,
  buffer,
  mimeType: "application/octet-stream",
}));
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ offline: true });
  page.on("pageerror", (e) => console.error(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning")
      console.log(m.text().slice(0, 220));
  });
  await page.goto(new URL("../Cropperoni.html", import.meta.url).href);
  await page.locator("input[type=file]").first().setInputFiles(files);
  await page
    .locator("article")
    .nth(files.length - 1)
    .waitFor({ timeout: 60000, state: "attached" });
  await page.locator(".progress").waitFor({ state: "hidden" });
  const rows = await page.locator("article").allTextContents();
  console.log(rows);
  assert.match(rows[0], /1280 × 854.*Converted/);
  assert.match(rows[1], /400 × 500.*1 face.*Converted/);
  assert.match(rows[2], /Couldn’t open/);
  assert.match(rows[3], /1280 × 854.*Converted/);
  for (const row of rows.slice(4, -1))
    assert.match(row, /400 × 500.*Converted/);
  assert.doesNotMatch(rows.at(-1), /Converted/);
  await page.locator("article").first().getByTitle("Open preview").click();
  await page.getByText("Preview output").click();
  await page.locator("dialog .finished").last().waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Export/ }).click();
  const zip = page.waitForEvent("download");
  await page.getByText("Download ZIP").click();
  const entries = unzipSync(readFileSync(await (await zip).path()));
  assert.ok(Object.keys(entries).length >= 10);
  for (const [file, dims] of [
    ["landscape/Phone_landscape.jpg", [1920, 1080]],
    ["portrait/Scan_portrait.jpg", [1080, 2340]],
  ]) {
    assert.ok(entries[file].length > 10000);
    ImageMagick.read(entries[file], (img) =>
      assert.deepEqual([img.width, img.height], dims),
    );
  }
  if (process.env.PHONE_DIR) {
    await page.reload();
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles(
        ["sc1034.heic", "sc2929.HEIC"].map(
          (name) => process.env.PHONE_DIR + "/" + name,
        ),
      );
    await page.locator("article").nth(1).waitFor({ timeout: 90000 });
    const phones = await page.locator("article").allTextContents();
    console.log(phones);
    assert.match(phones[0], /4032 × 3024.*Converted/);
    assert.match(phones[1], /3024 × 4032.*Converted/);
    await page.locator("article").nth(1).getByTitle("Open preview").click();
    await page.getByText("Preview output").click();
    await page.locator("dialog .finished").last().waitFor({ timeout: 60000 });
  }
  console.log("Offline format tests passed");
} finally {
  await browser.close();
}
