import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({
    offline: true,
    viewport: { width: 1550, height: 940 },
    deviceScaleFactor: 0.65,
  });
  p.setDefaultTimeout(20000);
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const btn = (name) => p.getByRole("button", { name, exact: true });
  assert.equal(await btn("Reset all").count(), 0);
  await btn("Try sample photos").click();
  await btn("Off-centre subjects").click();
  await p.waitForTimeout(280);
  await p.screenshot({ path: "dist/library.png" });
  await btn("Add selected (5)").click();
  await p.locator("article").nth(4).waitFor();
  await p.locator(".focusBanner").filter({ hasText: "On" }).waitFor();
  await p.screenshot({ path: "dist/focus.png" });
  const results = await p.locator("article").evaluateAll((articles) =>
    articles.map((a) => {
      const frames = [...a.querySelectorAll(".frame")];
      const first = frames[0],
        last = frames.at(-1);
      return [
        a.querySelector("strong").textContent,
        parseFloat(first.style.left) + parseFloat(first.style.width) / 2,
        parseFloat(last.style.top) + parseFloat(last.style.height) / 2,
        a.querySelector(".pane small").textContent,
      ];
    }),
  );
  console.log(results);
  assert.ok(results.find(([name]) => name === "Kingfisher.jpg")[1] > 65);
  assert.ok(results.find(([name]) => name === "Elephant.jpg")[1] > 60);
  assert.ok(results.find(([name]) => name === "Half_Dome.jpg")[2] < 40);
  await btn("Reset all").click();
  assert.equal(await btn("Reset all").count(), 0);
} finally {
  await b.close();
}
