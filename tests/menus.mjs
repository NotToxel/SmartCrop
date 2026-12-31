import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage({
    offline: true,
    viewport: { width: 1360, height: 880 },
  });
  p.setDefaultTimeout(5000);
  await p.goto(new URL("../SmartCrop.html", import.meta.url).href);
  const menu = (label) => p.getByRole("combobox", { name: label, exact: true });
  const portrait = menu("Portrait preset");
  await portrait.click();
  await p.screenshot({ path: "dist/presets.png" });
  await p.keyboard.press("Escape");
  for (const label of ["Portrait preset", "Landscape preset"]) {
    const preset = menu(label);
    await preset.click();
    const box = await preset.locator("option").last().boundingBox();
    assert.ok(box.y + box.height < 880);
    const trigger = await preset.boundingBox(),
      first = await preset.locator("option").first().boundingBox();
    assert.ok(
      Math.min(
        Math.abs(first.y - trigger.y - trigger.height),
        Math.abs(box.y + box.height - trigger.y),
      ) < 22,
    );
    await p.keyboard.press("Escape");
  }
  const landscape = menu("Landscape preset");
  for (const preset of [portrait, landscape])
    assert.equal(await preset.locator("option").count(), 7);
  await p.getByRole("button", { name: "More Landscape options" }).click();
  await p.getByRole("button", { name: /WUXGA/ }).click();
  assert.equal(await landscape.inputValue(), "WUXGA · 16:10");
  assert.equal(await p.locator(".ratioBadge").last().innerText(), "16:10");
  await portrait.selectOption("Social post · 4:5");
  assert.equal(await p.locator(".ratioBadge").first().innerText(), "4:5");
  await p.getByTitle("Swap Portrait dimensions").click();
  assert.equal(await p.locator(".ratioBadge").first().innerText(), "5:4");
  assert.equal(await portrait.inputValue(), "Custom");
  await p.getByLabel("Width", { exact: true }).first().fill("1080");
  await p.keyboard.press("Enter");
  assert.equal(await p.locator(".ratioBadge").first().innerText(), "1:1");
  await p.getByRole("button", { name: "Output", exact: true }).click();
  const resize = menu("Resize engine");
  await resize.click();
  await p.locator("aside").screenshot({ path: "dist/engines.png" });
  assert.equal(await resize.locator("option .menuSymbol svg").count(), 3);
  await p.keyboard.press("Escape");
  await p.getByRole("switch", { name: "Remove background" }).click();
  assert.match(
    await menu("Subject").getAttribute("aria-description"),
    /main subject/,
  );
  await menu("Subject").selectOption("People");
  assert.match(
    await menu("Subject").getAttribute("aria-description"),
    /portrait/,
  );
  console.log("Menus passed");
} finally {
  await browser.close();
}
