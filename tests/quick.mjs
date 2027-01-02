import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({
    offline: true,
    viewport: { width: 1360, height: 860 },
  });
  p.setDefaultTimeout(12000);
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const click = (name) =>
    p
      .getByRole("button", { name, exact: typeof name === "string" })
      .first()
      .click();
  await p.getByRole("switch", { name: "Portrait" }).click();
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles(["src/Lake.jpg", "src/Sunset.jpg"]);
  await p.locator("article").nth(1).waitFor();
  await p.locator("[title='Open preview']").first().click();
  const field = async (name, val) => {
    const input = p.locator("dialog").getByLabel(name, { exact: true });
    await input.fill(String(val));
    await input.press("Enter");
  };
  await field("Width", 300);
  await field("Height", 300);
  await field("Zoom value", 200);
  await click("AI upscale");
  await click("2× crop");
  await click("Resize only");
  const result = p.locator("dialog .finished");
  await result.waitFor();
  const dims = () =>
    result.evaluate((img) => [img.naturalWidth, img.naturalHeight]);
  assert.deepEqual(await dims(), [668, 668]);
  await click("3× crop");
  await click("Preview output");
  await result.waitFor();
  assert.deepEqual(await dims(), [1002, 1002]);
  await click("Chosen resolution");
  await result.waitFor();
  assert.deepEqual(await dims(), [300, 300]);
  await click("3× crop");
  await p.keyboard.press("Escape");
  await click("Preview all");
  await p.locator(".reviewGrid img").nth(1).waitFor();
  await p.locator(".reviewGrid img").first().click();
  await click("All previews");
  await p.locator(".reviewGrid img").nth(1).waitFor();
  await p.keyboard.press("Escape");
  await click(/^Export/);
  const pending = p.waitForEvent("download");
  await click("Download ZIP");
  const files = unzipSync(readFileSync(await (await pending).path()));
  for (const [name, bytes] of Object.entries(files)) {
    const size = await p.evaluate(async (b) => {
      const im = await createImageBitmap(
        new Blob([Uint8Array.from(atob(b), (v) => v.charCodeAt(0))]),
      );
      return [im.width, im.height];
    }, Buffer.from(bytes).toString("base64"));
    assert.deepEqual(size, name.includes("Lake") ? [1002, 1002] : [1920, 1080]);
  }
  console.log(
    "Custom crop, zoom, 2×, 3×, chosen size, contact sheet and ZIP passed",
  );
} finally {
  await browser.close();
}
