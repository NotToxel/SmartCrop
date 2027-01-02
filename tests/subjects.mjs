import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({
    offline: true,
    viewport: { width: 1470, height: 960 },
  });
  p.setDefaultTimeout(16000);
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const click = (name) =>
    p.getByRole("button", { name, exact: typeof name === "string" }).click();
  const toggle = (name) => p.getByRole("switch", { name, exact: true }).click();
  await click("Framing");
  await toggle("AI subject framing");
  await click(/Try sample/);
  assert.equal(await p.locator(".samples img").count(), 20);
  assert.ok(
    await p.locator(".samples img").evaluateAll(async (imgs) => {
      await Promise.all(imgs.map((i) => i.decode()));
      return imgs.every((i) => i.naturalHeight > 0);
    }),
  );
  await click("Select all");
  await click("Clear selection");
  for (const name of [/eagle/i, /rocket/i, /peaks/i, /coffee/i])
    await click(name);
  await click(/Add selected/);
  await p.locator("article").nth(3).waitFor();
  await p.locator(".focusBanner").filter({ hasText: "On" }).waitFor();
  console.log(await p.locator("article").allInnerTexts());
  assert.ok((await p.locator(".subjectPoint").count()) >= 2);
  assert.ok(
    (await p.locator("article").filter({ hasText: "AI subject" }).count()) > 0,
  );
  const view = p.locator("article .view").first();
  await view.press("ArrowLeft");
  const x = () => view.locator(".frame").evaluate((el) => el.style.left);
  const manual = await x();
  await toggle("AI subject framing");
  assert.equal(await x(), manual);
  await p.setViewportSize({ width: 360, height: 780 });
  await click("Photos");
  await p.locator("[title='Open preview']").first().click();
  const dialog = p.locator("dialog");
  assert.equal(await dialog.locator(".view").count(), 1);
  await dialog.getByRole("button", { name: "Landscape", exact: true }).click();
  assert.match(
    await dialog.locator(".view").getAttribute("aria-label"),
    /Landscape/,
  );
  await dialog.getByRole("button", { name: "Portrait", exact: true }).click();
  await p.waitForTimeout(250);
  await p.screenshot({ path: "dist/phone-edit.png" });
  assert.ok(await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth));
  await p.keyboard.press("Escape");
  console.log("Samples, subject framing, manual edits and mobile passed");
} finally {
  await b.close();
}
