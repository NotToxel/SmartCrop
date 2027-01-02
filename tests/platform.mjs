import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      offline: true,
      hasTouch: touch,
      viewport: { width: touch ? 390 : 1280, height: 850 },
    });
    await page.addInitScript((touch) => {
      Object.defineProperty(navigator, "userAgentData", {
        value: {
          platform: touch ? "Android" : "macOS",
          brands: [{ brand: "Google Chrome" }],
        },
      });
      Object.defineProperty(navigator, "userAgent", {
        value: touch ? "Android Chrome/159" : "Macintosh Chrome/159",
      });
    }, touch);
    await page.goto(new URL("../Cropperoni.html", import.meta.url).href);
    await page.getByRole("button", { name: "Help" }).click();
    assert.match(
      await page.locator(".environment").innerText(),
      touch ? /Google Chrome · Android/ : /Google Chrome · macOS/,
    );
    await page.getByRole("button", { name: "Close" }).click();
    await page.getByRole("button", { name: /Try sample/ }).click();
    await page.getByRole("button", { name: /Add selected/ }).click();
    const first = page.locator(".pickCorner").first();
    await first.waitFor();
    if (touch) await first.tap();
    else await first.click();
    assert.match(
      await page.locator(".selection").innerText(),
      touch ? /Tap the corner/ : /⌘-click/,
    );
    await page.getByRole("button", { name: "Deselect all" }).click();
    assert.equal(await page.locator(".effectBar").count(), 0);
    await page.close();
  }
  console.log("Platform controls passed");
} finally {
  await browser.close();
}
