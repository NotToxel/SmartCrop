import { chromium } from "playwright";
import { unzipSync } from "fflate";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage({
    offline: true,
    viewport: { width: 1440, height: 920 },
  });
  p.setDefaultTimeout(8000);
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const button = (name) =>
    p.getByRole("button", { name, exact: typeof name === "string" });
  await button(/Try sample/).click();
  await button(/Add selected/).click();
  await p.locator("article").nth(4).waitFor();
  await p.locator(".progress").waitFor({ state: "hidden" });
  const card = (i) => p.locator("article").nth(i);
  for (const i of [0, 1]) await card(i).locator("input[data-pick]").check();
  const panel = p.locator(".selectionPanel");
  await p
    .getByLabel("Photo resize", { exact: true })
    .selectOption("AI upscale");
  for (const width of [1440, 1152, 390, 320]) {
    await p.setViewportSize({ width, height: 900 });
    if (width === 390) await button("Effects").click();
    await p.waitForTimeout(220);
    if (width >= 1152) assert((await panel.boundingBox()).height < 158);
    await panel.screenshot({ path: "dist/selected-" + width + ".png" });
    assert(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth));
    assert(
      await panel
        .locator("select")
        .evaluateAll((els) =>
          els.every((el) => el.scrollWidth <= el.clientWidth + 1),
        ),
    );
  }
  await p.setViewportSize({ width: 1440, height: 920 });
  await button("Reset effects").click();
  await card(0).locator(".keep").first().click();
  await p.getByLabel("Orientation", { exact: true }).selectOption("Landscape");
  const total = (await p.locator("button.export").innerText()).match(/\d+/)[0];
  await button("Export selected").click();
  await p.getByRole("dialog", { name: "Export 3 crops" }).waitFor();
  await p.getByText(/1 selected outside/).waitFor();
  await button(/All photos/).click();
  await p.getByRole("dialog", { name: "Export " + total + " crops" }).waitFor();
  await button(/^Selected/).click();
  const dl = p.waitForEvent("download", { timeout: 30000 });
  await button("Download ZIP").click();
  const files = unzipSync(readFileSync(await (await dl).path()));
  assert.deepEqual(Object.keys(files).sort(), [
    "landscape/Lake_landscape.jpg",
    "landscape/Portrait_landscape.jpg",
    "portrait/Lake_portrait.jpg",
  ]);
  await button("Deselect all").click();
  await card(0).locator("input[data-pick]").check();
  for (let i = 0; i < 2; i++) await card(0).locator(".keep").first().click();
  await button("Export selected").click();
  assert(await button("Download ZIP").isDisabled());
  console.log("Selected export passed");
} finally {
  await browser.close();
}
