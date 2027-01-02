import { chromium } from "playwright";
import assert from "node:assert/strict";

const b = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await b.newPage({
    offline: true,
    viewport: { width: 1450, height: 910 },
  });
  p.setDefaultTimeout(20000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.starts = 0;
    window.detected = 0;
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...args) {
      if (message?.parts?.length === 2) window.starts++;
      if (message?.bitmap && message.scanFaces) window.detected++;
      return post.call(this, message, ...args);
    };
  });
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const button = (name) =>
    p.getByRole("button", { name, exact: typeof name === "string" });
  const toggle = (name) => p.getByRole("switch", { name, exact: true });
  const header = async () =>
    p
      .locator("header .local,header .help,header .export")
      .evaluateAll((els) => els.map((el) => [el.offsetLeft, el.offsetWidth]));
  const positions = await header();
  await button("Framing").click();
  await toggle("Face scanning").click();
  await p.reload();
  await button("Framing").click();
  assert.equal(
    await toggle("Face scanning").getAttribute("aria-checked"),
    "false",
  );
  await button("Try sample photos").click();
  await button("Select all").click();
  await button(/Add selected/).click();
  await p.getByText("20", { exact: true }).first().waitFor();
  await p.locator(".progress").waitFor({ state: "hidden" });
  assert.deepEqual(await header(), positions);
  assert.equal(await p.evaluate(() => window.starts), 0);
  assert.equal(await p.locator(".face").count(), 0);
  assert.equal(await p.locator(".fitInfo").count(), 0);
  assert.equal(await toggle("Face boxes").count(), 0);
  await toggle("AI subject framing").click();
  const progress = p.getByRole("progressbar", {
    name: "AI subject framing progress",
  });
  await progress.waitFor();
  assert.equal(await progress.getAttribute("max"), "20");
  await p.waitForFunction(
    () => document.querySelector(".focusBanner progress")?.value > 0,
  );
  await button("Pause AI subject framing").click();
  const held = await progress.getAttribute("value");
  await p.waitForTimeout(400);
  assert.equal(await progress.getAttribute("value"), held);
  await button("Resume AI subject framing").click();
  await p.locator(".focusBanner").filter({ hasText: "/s" }).waitFor();
  await p.locator(".focusBanner").screenshot({ path: "dist/ai-progress.png" });
  await p
    .locator(".focusBanner")
    .filter({ hasText: "On" })
    .waitFor({ timeout: 90000 });
  await toggle("AI subject framing").click();
  await toggle("Face scanning").click();
  await p.locator(".progress").waitFor({ state: "hidden" });
  await p.locator(".face").first().waitFor();
  assert.equal(await p.evaluate(() => window.detected), 20);
  await toggle("Face scanning").click();
  await toggle("Face scanning").click();
  assert.equal(await p.evaluate(() => window.detected), 20);
  for (const width of [320, 360, 390, 510, 768, 1360]) {
    await p.setViewportSize({ width, height: 860 });
    await p.waitForTimeout(80);
    const old = await header();
    for (const text of ["Export", "Export (2)", "Export (2000)"]) {
      const metrics = await p.locator("button.export").evaluate((el, text) => {
        const t = [...el.childNodes].filter((n) => n.nodeType === 3);
        t.forEach((n, i) => (n.textContent = i ? "" : text));
        return [
          el.clientWidth,
          el.scrollWidth,
          document.documentElement.scrollWidth,
          innerWidth,
        ];
      }, text);
      assert.deepEqual(await header(), old);
      assert(
        metrics[0] >= metrics[1] && metrics[2] <= metrics[3],
        JSON.stringify({ width, metrics }),
      );
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "Optional scanning, cached detections, AI progress and stable header passed",
  );
} finally {
  await b.close();
}
