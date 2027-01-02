import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await b.newPage({
    offline: true,
    viewport: { width: 1600, height: 920 },
  });
  p.setDefaultTimeout(7000);
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const click = (name) => p.getByRole("button", { name }).click();
  await click(/Try sample/);
  await click(/Add selected/);
  const card = p.locator("article").filter({ hasText: "Friends.jpg" });
  const fit = card.locator(".fitInfo").first();
  await fit.waitFor();
  console.log("Balanced", await fit.innerText());
  assert.match(await fit.innerText(), /6\/9 · 61% fit/);
  await fit.click();
  await p.getByRole("group", { name: "Face fit details" }).waitFor();
  await p.waitForTimeout(250);
  await p.screenshot({ path: "dist/fit.png" });
  await p.keyboard.press("Escape");
  await p.getByText("Face cut protection", { exact: true }).click();
  await p
    .getByLabel("Face priority", { exact: true })
    .selectOption("Every face");
  assert.match(await fit.innerText(), /· 0% fit/);
  await card.getByTitle("Open preview").click();
  await p.locator("summary").filter({ hasText: "Faces to include" }).click();
  const faces = p.getByRole("button", { name: /^Include face / });
  const count = await faces.count();
  assert(count > 2);
  for (let i = 1; i < count; i++) await faces.nth(i).click();
  await p.screenshot({ path: "dist/face-choice.png" });
  assert.equal(await p.locator("dialog .face:not(.ignoredFace)").count(), 2);
  assert.equal(await p.locator("dialog .ignoredFace").count(), 2 * (count - 1));
  await click("Include all faces");
  assert.equal(await p.locator("dialog .ignoredFace").count(), 0);
  console.log("Fit passed");
} finally {
  await b.close();
}
