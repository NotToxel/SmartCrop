import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage({
    offline: true,
    viewport: { width: 1360, height: 880 },
  });
  p.setDefaultTimeout(5000);
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const menu = (label) => p.getByRole("combobox", { name: label, exact: true });
  const trigger = (name) =>
    p.getByRole("button", { name: name + " preset", exact: true });
  const portrait = trigger("Portrait"),
    landscape = trigger("Landscape");
  const panel = p.locator(".presetList:popover-open");
  for (const width of [1360, 390]) {
    await p.setViewportSize({ width, height: 880 });
    if (width === 390)
      await p
        .getByRole("button", { name: "Sizes", exact: true })
        .filter({ visible: true })
        .first()
        .click();
    for (const preset of [portrait, landscape]) {
      await preset.click();
      const more = panel.getByRole("button", { name: "More options" });
      await more.waitFor();
      const box = await panel.boundingBox(),
        target = await preset.boundingBox();
      if (width > 900) {
        assert(
          Math.abs(box.x - target.x) < 2 &&
            Math.abs(box.width - target.width) < 2,
        );
        assert(
          Math.min(
            Math.abs(box.y - target.y - target.height),
            Math.abs(box.y + box.height - target.y),
          ) < 9,
        );
      }
      assert.equal(await panel.locator("button[aria-pressed]").count(), 7);
      await p.screenshot({
        path:
          "dist/presets-" +
          width +
          "-" +
          (preset === portrait ? "p" : "l") +
          ".png",
      });
      await more.click();
      await panel.getByText("Fewer options").waitFor();
      await p.waitForTimeout(100);
      assert.equal(await panel.locator("button[aria-pressed]").count(), 16);
      assert(
        await panel.evaluate(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            [...el.children].every(
              (b, i) =>
                !i ||
                b.offsetTop >=
                  el.children[i - 1].offsetTop +
                    el.children[i - 1].offsetHeight,
            ),
        ),
      );
      await p.screenshot({ path: "dist/more-" + width + ".png" });
      await panel.getByText("Fewer options").click();
      await more.waitFor();
      await p.keyboard.press("Escape");
    }
  }
  await p.setViewportSize({ width: 1360, height: 880 });
  await landscape.click();
  await panel.getByText("More options").click();
  await panel.getByRole("button", { name: /WUXGA/ }).click();
  assert.equal(await landscape.innerText(), "WUXGA · 16:10");
  assert.equal(await p.locator(".ratioBadge").last().innerText(), "16:10");
  await landscape.press("ArrowDown");
  await panel.getByRole("button", { name: /WUXGA/ }).waitFor();
  await p.keyboard.press("Escape");
  await portrait.click();
  await panel.getByRole("button", { name: /Social post/ }).click();
  assert.equal(await p.locator(".ratioBadge").first().innerText(), "4:5");
  await p.getByTitle("Swap Portrait dimensions").click();
  assert.equal(await p.locator(".ratioBadge").first().innerText(), "5:4");
  assert.equal(await portrait.innerText(), "Custom");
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
