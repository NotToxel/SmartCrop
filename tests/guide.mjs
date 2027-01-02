import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1440, 390, 320, 820]) {
    const p = await browser.newPage({
      offline: true,
      hasTouch: width < 900,
      viewport: { width, height: width === 820 ? 400 : 850 },
    });
    p.setDefaultTimeout(5000);
    await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
    await p.getByRole("button", { name: "Help", exact: true }).click();
    const guide = p.getByRole("dialog");
    const click = (name) =>
      guide.getByRole("button", { name, exact: true }).click();
    await p.waitForTimeout(300);
    await guide.screenshot({ path: "dist/guide-" + width + ".png" });
    const frame = guide.locator(".demoPhoto span");
    const before = await frame.boundingBox();
    await click("Landscape");
    await p.waitForTimeout(300);
    assert((await frame.boundingBox()).width > before.width);
    for (const btn of await guide.locator(".guideNav button").all()) {
      await btn.click();
      await guide.locator("summary").first().click();
      assert(await guide.locator("details[open] p").first().isVisible());
      assert.deepEqual(
        await guide.evaluate((d) =>
          [
            d,
            ...d.querySelectorAll(
              ".guide,.guideContent,.guideNav,.demoButtons",
            ),
          ]
            .filter((x) => x.scrollWidth > x.clientWidth + 1)
            .map((x) => x.className),
        ),
        [],
      );
    }
    await click("Get started");
    await click("Try sample photos");
    await p.getByRole("dialog", { name: "Sample library" }).waitFor();
    await p.keyboard.press("Escape");
    await p.keyboard.press("F1");
    await click("Crop & frame");
    await click("Open Framing");
    await p.getByRole("switch", { name: "AI subject framing" }).waitFor();
    await p.close();
  }
  console.log("Visual guide passed");
} finally {
  await browser.close();
}
