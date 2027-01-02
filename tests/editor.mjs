import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({
    offline: true,
    viewport: { width: 1440, height: 900 },
  });
  p.setDefaultTimeout(6500);
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const button = (name) => p.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const toggle = (name) => p.getByRole("switch", { name, exact: true }).click();
  await click("Try sample photos");
  await click("Add selected (5)");
  await p.locator("article").nth(4).waitFor();
  assert.equal(await p.locator("footer").count(), 0);
  await click("Solid");
  assert.ok(await p.locator(".solidShade").count());
  await toggle("Shade");
  assert.equal(await p.locator(".solidShade,.zebra").count(), 0);
  await toggle("Shade");
  await click("Zebra");
  await button("Quick edit").first().click();
  await toggle("Custom crop");
  assert.equal(await p.locator(".grip").count(), 8);
  const drag = async (which, dx, dy) => {
    const rect = await p.locator("[data-handle=" + which + "]").boundingBox();
    const x = rect.x + rect.width / 2,
      y = rect.y + rect.height / 2;
    await p.mouse.move(x, y);
    await p.mouse.down();
    await p.mouse.move(x + dx, y + dy, { steps: 7 });
    await p.mouse.up();
  };
  const box = () => p.locator("dialog .frame").first().boundingBox();
  const start = await box();
  await drag("se", -36, -64);
  const cropped = await box();
  assert.ok(cropped.height < start.height - 40);
  assert.ok(
    Math.abs(cropped.width / cropped.height - start.width / start.height) <
      0.01,
  );
  await toggle("Lock ratio");
  await drag("e", -46, 0);
  const free = await box();
  assert.ok(
    free.width < cropped.width - 40 &&
      Math.abs(free.height - cropped.height) < 1,
  );
  await p.screenshot({ path: "dist/editor.png" });
  const position = await button("Next").boundingBox();
  for (const name of [
    "Preview output",
    "Next",
    "Previous",
    "Adjust crops",
    "Resize only",
    "Background only",
    "Next",
    "Previous",
  ]) {
    await click(name);
    assert.deepEqual(await button("Next").boundingBox(), position);
  }
  await p.keyboard.press("Escape");
  await click("Output");
  await toggle("Rename files");
  const pattern = p.getByLabel("Naming pattern", { exact: true });
  await pattern.fill("prefix_suffix");
  await pattern.evaluate((el) => el.setSelectionRange(7, 13));
  await click("+ Insert field");
  await p
    .locator(".tokenPicker>button")
    .filter({ hasText: "Dimensions" })
    .click();
  assert.equal(await pattern.inputValue(), "prefix_{width}x{height}");
  await toggle("Border");
  const y = (await p.getByLabel("Thickness", { exact: true }).boundingBox()).y;
  await click("Border color");
  await p.waitForTimeout(200);
  assert.equal(
    (await p.getByLabel("Thickness", { exact: true }).boundingBox()).y,
    y,
  );
  await click("Done");
  console.log(
    "Resize handles, navigation stability, shading, fields and popovers passed",
  );
} finally {
  await b.close();
}
