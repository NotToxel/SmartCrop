import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage({
    offline: true,
    viewport: { width: 1440, height: 1000 },
  });
  p.setDefaultTimeout(7000);
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  await p.getByRole("button", { name: /Try sample/ }).click();
  await p.getByRole("button", { name: /Add selected/ }).click();
  await p.locator("article").nth(4).waitFor();
  const box = (i) => p.locator('[data-pick="' + i + '"]');
  const title = (i) => p.locator("article .pick strong").nth(i);
  const checked = async (...indices) =>
    assert.deepEqual(
      await p
        .locator("article input:checked")
        .evaluateAll((nodes) => nodes.map((el) => +el.dataset.pick)),
      indices,
    );
  const opacity = (i) => box(i).evaluate((el) => getComputedStyle(el).opacity);
  await title(0).hover();
  assert.equal(await p.locator(".selection,.effectBar").count(), 0);
  assert.equal(await opacity(0), "0");
  await box(0).hover();
  assert.equal(await opacity(0), "1");
  assert.equal(await opacity(1), "0");
  await box(0).focus();
  await title(1).hover();
  await p.keyboard.press("Tab");
  await p.keyboard.press("Shift+Tab");
  assert.equal(await opacity(0), "1");
  const before = await title(0).boundingBox();
  await title(0).click();
  assert.deepEqual(await title(0).boundingBox(), before);
  assert.equal(await p.locator(".effectBar").count(), 1);
  assert.match(
    await p.locator(".selection").innerText(),
    process.platform === "darwin" ? /⌘-click/ : /Ctrl-click/,
  );
  await p.keyboard.down("Shift");
  await title(3).hover();
  await checked(0);
  assert.equal(await p.locator("article.rangeAdd").count(), 3);
  await p.screenshot({ path: "dist/range.png" });
  await title(3).click();
  await p.keyboard.up("Shift");
  await checked(0, 1, 2, 3);
  await box(1).click();
  await checked(0, 2, 3);
  await p.keyboard.down("Shift");
  await box(3).hover();
  assert.equal(await p.locator("article.rangeRemove").count(), 2);
  await box(3).click();
  await p.keyboard.up("Shift");
  await checked(0);
  await title(3).click({ modifiers: ["Control"] });
  await checked(0, 3);
  await title(4).click({ modifiers: ["Meta"] });
  await checked(0, 3, 4);
  await title(2).click({ modifiers: ["Control", "Shift"] });
  await checked(0, 2, 3, 4);
  await title(1).click();
  await checked(1);
  await p.keyboard.press("Control+a");
  await checked(0, 1, 2, 3, 4);
  await p.keyboard.press("Escape");
  await checked();
  await p.keyboard.press("Meta+a");
  await checked(0, 1, 2, 3, 4);
  await p.keyboard.press("Escape");
  await box(1).press("Space");
  await box(1).press("Shift+ArrowRight");
  await checked(1, 2);
  await box(2).press("Shift+ArrowLeft");
  await checked(1);
  await p.keyboard.press("Escape");
  await p.getByLabel("Orientation", { exact: true }).selectOption("Landscape");
  await p.keyboard.press("Control+a");
  assert.equal(await p.locator("article input:checked").count(), 4);
  await p.getByLabel("Orientation", { exact: true }).selectOption("All shapes");
  await checked(1, 2, 3, 4);
  await p.getByRole("button", { name: "Deselect all" }).click();
  await p.setViewportSize({ width: 390, height: 844 });
  const top = (await title(0).boundingBox()).y;
  await box(0).check();
  assert.equal((await title(0).boundingBox()).y, top);
  await p.getByRole("button", { name: "Effects", exact: true }).click();
  assert.equal((await title(0).boundingBox()).y, top);
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.screenshot({ path: "dist/select-mobile.png" });
  console.log("Range selection passed");
} finally {
  await browser.close();
}
