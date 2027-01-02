import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const buffer = readFileSync("src/Lake.jpg");
  for (const [choice, count, low] of [
    ["Disk", 250, false],
    ["Folder", 50, true],
    ["None", 50, true],
    ["Disk", 49, true],
  ]) {
    const page = await browser.newPage({
      offline: true,
      viewport: { width: low ? 320 : 1440, height: 800 },
    });
    await page.addInitScript(
      ({ choice, low }) => {
        Object.defineProperty(navigator, "deviceMemory", {
          value: low ? 2 : 16,
        });
        Object.defineProperty(navigator, "hardwareConcurrency", { value: 12 });
        if (choice !== "Disk") delete window.showSaveFilePicker;
        if (choice === "None") delete window.showDirectoryPicker;
        localStorage.setItem(
          "cropperoni-v2",
          JSON.stringify({ scanFaces: false }),
        );
      },
      { choice, low },
    );
    await page.goto(new URL("../Cropperoni.html", import.meta.url).href);
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles(
        Array.from({ length: count }, (_, i) => ({
          name: i + ".jpg",
          buffer,
          mimeType: "image/jpeg",
        })),
      );
    await page.locator("article").first().waitFor();
    await page.locator("button.export").click();
    const dialog = page.getByRole("dialog");
    const advice = dialog.locator("[data-recommended]");
    if (count === 49 || choice === "None")
      assert.equal(await advice.count(), 0);
    else {
      const first = dialog
        .locator(".exportOptions > button:not(.reviewLink)")
        .first();
      assert.equal(await first.getAttribute("data-recommended"), "true");
      assert.equal(
        await first.getAttribute("aria-label"),
        choice === "Disk" ? "Save ZIP to disk" : "Save to folder",
      );
    }
    assert(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await page.close();
  }
  console.log(
    "Large export recommendations, browser capabilities and narrow dialogs passed",
  );
} finally {
  await browser.close();
}
