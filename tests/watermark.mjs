import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({
    offline: true,
    viewport: { width: 1420, height: 900 },
  });
  p.setDefaultTimeout(9000);
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const label = (name) => p.getByLabel(name, { exact: true });
  await click("Output");
  await p.getByRole("switch", { name: "Watermark", exact: true }).click();
  const type = label("Watermark type");
  assert.deepEqual(await type.locator("option").allTextContents(), [
    "Text",
    "Image",
  ]);
  await label("Font").selectOption("Georgia");
  assert.equal(
    await label("Font").locator("option:checked").innerText(),
    "Georgia",
  );
  await click("Text color");
  await p.locator(".wheel").click({ position: { x: 140, y: 74 } });
  assert.match(await label("Text color hex").inputValue(), /^#ff[012]/);
  await click("Text color");
  await p.locator(".advanced summary").click();
  await label("Position").selectOption("Manual");
  await label("Horizontal position value").fill("12");
  await label("Horizontal position value").press("Enter");
  assert.equal(await label("Horizontal position").inputValue(), "12");
  await type.selectOption("Image");
  await label("Watermark image").setInputFiles("src/Portrait.jpg");
  const img = p.locator(".logoTool img");
  const before = await img.getAttribute("src");
  await click("Remove logo background");
  await p.getByText("Restore original logo").waitFor();
  assert.ok(
    await img.evaluate(async (el) => {
      await el.decode();
      const cv = document.createElement("canvas");
      const ctx = cv.getContext("2d");
      ctx.drawImage(el, 0, 0, 300, 150);
      const data = ctx.getImageData(0, 0, 300, 150).data;
      return (
        data.some((x, i) => i % 4 === 3 && x < 30) &&
        data.some((x, i) => i % 4 === 3 && x > 230)
      );
    }),
  );
  await click("Restore original logo");
  assert.ok((await img.getAttribute("src")) === before);
  await click("Remove image");
  assert.equal(await img.count(), 0);
  console.log(
    "Watermark types, color wheel, position and reversible logo cutout passed",
  );
} finally {
  await b.close();
}
