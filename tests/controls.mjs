import assert from "node:assert/strict";
import { chromium } from "playwright";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 1360, height: 880 },
  });
  page.setDefaultTimeout(6000);
  await page.goto(new URL("../SmartCrop.html", import.meta.url).href);
  const role = (r, name) => page.getByRole(r, { name, exact: true });
  const click = (name) => role("button", name).click();
  const toggle = (name) => role("switch", name).click();
  const check = async () => {
    const missing = await page
      .locator("aside select,aside input,aside [role=switch]")
      .evaluateAll((els) =>
        els
          .filter((el) => !el.title || !el.getAttribute("aria-description"))
          .map((el) => el.outerHTML),
      );
    assert.deepEqual(missing, []);
    for (const range of await page.getByRole("slider").all()) {
      const label = await range.getAttribute("aria-label"),
        field = role("spinbutton", label + " value");
      const original = await range.inputValue();
      const min = await range.getAttribute("min"),
        max = await range.getAttribute("max");
      const val = String(Math.floor((Number(min) + Number(max)) / 3));
      await field.fill(val);
      await field.press("Enter");
      assert.equal(await range.inputValue(), val);
      await field.fill("99999");
      await field.press("Tab");
      assert.equal(await range.inputValue(), max);
      await field.fill("1");
      await field.press("Escape");
      assert.equal(await range.inputValue(), max);
      await range.press("ArrowLeft");
      assert.equal(await field.inputValue(), String(Number(max) - 1));
      await click("Reset " + label);
      assert.equal(await range.inputValue(), original);
    }
  };
  for (const name of ["Portrait", "Landscape"])
    assert.equal(
      await role("combobox", name + " preset").inputValue(),
      "Custom",
    );
  await role("combobox", "Portrait preset").selectOption("Galaxy S24");
  const width = role("spinbutton", "Width").first();
  for (const v of ["999", "1080"]) {
    await width.fill(v);
    await width.press("Enter");
  }
  assert.equal(
    await role("combobox", "Portrait preset").inputValue(),
    "Custom",
  );
  await page.locator("summary").first().click();
  await check();
  await click("Framing");
  await check();
  await page.locator("aside").screenshot({ path: "dist/framing.png" });
  await click("Output");
  for (const name of [
    "Watermark",
    "Border",
    "Rename files",
    "Remove background",
  ])
    await toggle(name);
  await check();
  await toggle("Repeat across image");
  await role("combobox", "Watermark type").selectOption("Image");
  await check();
  await role("combobox", "File format").selectOption("PNG");
  const icon = page.locator('button[aria-label="Reset File format"] svg');
  assert.ok(
    await icon.evaluate((el) => getComputedStyle(el).position === "static"),
  );
  await click("Reset File format");
  assert.equal(await role("combobox", "File format").inputValue(), "Original");
  await click("Help");
  await page.locator("dialog").screenshot({ path: "dist/guide.png" });
  assert.equal(await page.getByRole("searchbox").count(), 0);
  assert.match(await page.locator("dialog").innerText(), /selected photos/);
  await click("Close");
  await page.keyboard.press("F1");
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  for (const w of [1360, 390]) {
    await page.setViewportSize({ width: w, height: 844 });
    for (const label of ["Sizes", "Framing", "Output"]) {
      await click(label);
      assert.ok(
        await page
          .locator(".sidebar")
          .evaluate((e) => e.scrollWidth <= e.clientWidth),
      );
    }
  }
  console.log("Controls passed");
} finally {
  await browser.close();
}
