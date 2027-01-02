import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage({
    offline: true,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  p.setDefaultTimeout(5000);
  await p.addInitScript(() =>
    localStorage.setItem(
      "cropperoni-v2",
      JSON.stringify({
        Portrait: { enabled: false, w: 500, h: 600, min: 85, preset: "" },
        Landscape: { enabled: true, w: 800, h: 500, min: 85, preset: "" },
        format: "PNG",
        route: "Match strictly",
        opacity: 100,
        size: 90,
      }),
    ),
  );
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const click = (name) =>
    p.getByRole("button", { name, exact: typeof name === "string" }).click();
  const toggle = (name) => p.getByRole("switch", { name, exact: true }).click();
  const black = await p.evaluate(() => {
    const cv = document.createElement("canvas");
    cv.width = 800;
    cv.height = 500;
    cv.getContext("2d").fillRect(0, 0, 800, 500);
    return cv.toDataURL().split(",")[1];
  });
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({
      name: "Lake.png",
      mimeType: "image/png",
      buffer: Buffer.from(black, "base64"),
    });
  await p.locator("article").first().waitFor();
  await click("Output");
  await toggle("Watermark");
  await toggle("Border");
  await click("Border color");
  await click("Border color #2563eb");
  await p.waitForFunction(
    () =>
      document
        .querySelector(".proof canvas")
        ?.getContext("2d")
        .getImageData(0, 0, 1, 1).data[2] === 235,
  );
  const expected = await p
    .locator(".proof canvas")
    .evaluate((el) => el.toDataURL());
  await p.screenshot({ path: "dist/design.png" });
  await click("Done");
  await toggle("Rename files");
  await p
    .getByLabel("Template", { exact: true })
    .selectOption("Project and sequence");
  await p.getByLabel("Project", { exact: true }).fill("Autumn");
  await p.getByLabel("Save as", { exact: true }).fill("Seasonal");
  await click("Save");
  await p
    .getByLabel("Template", { exact: true })
    .selectOption("Name and dimensions");
  await p
    .getByLabel("Template", { exact: true })
    .selectOption("Saved · Seasonal");
  assert.match(await p.locator(".nameExamples").innerText(), /Autumn-001.png/);
  await click(/^Export/);
  const pending = p.waitForEvent("download");
  await click("Download ZIP");
  const files = unzipSync(readFileSync(await (await pending).path()));
  assert.deepEqual(Object.keys(files), ["landscape/Autumn-001.png"]);
  const actual = await p.evaluate(
    async (data) => {
      const img = new Image();
      img.src = "data:image/png;base64," + data;
      await img.decode();
      const cv = document.createElement("canvas");
      cv.width = 800;
      cv.height = 500;
      cv.getContext("2d").drawImage(img, 0, 0);
      return cv.toDataURL();
    },
    Buffer.from(Object.values(files)[0]).toString("base64"),
  );
  assert.ok(
    expected === actual,
    "Preview and exported watermark and border should match on a flat source",
  );
  console.log("Mobile design preview passed");
} finally {
  await browser.close();
}
