import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 1360, height: 880 },
  });
  page.on("pageerror", (e) => console.log(e.message));
  await page.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const requests = [];
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url());
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    const urls = new Map();
    const create = URL.createObjectURL.bind(URL),
      revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      const url = create(blob);
      urls.set(url, blob.size || 0);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      urls.delete(url);
      revoke(url);
    };
    const ticks = [];
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      ticks.push(now - last);
      last = now;
    }, 50);
    window.results = () => {
      clearInterval(timer);
      ticks.sort((a, b) => a - b);
      return {
        p95TimerMs: Math.round(ticks[Math.floor(ticks.length * 0.95)]),
        maxTimerMs: Math.round(ticks.at(-1)),
        objectMB: Math.round(
          [...urls.values()].reduce((a, b) => a + b, 0) / 1e6,
        ),
      };
    };
  });
  const n = Number(process.env.COUNT || 1000);
  const sources = ["Portrait", "Lake", "Friends", "Sunset", "Peaks"].map(
    (name) => readFileSync("src/" + name + ".jpg").toString("base64"),
  );
  const start = Date.now();
  await page.evaluate(
    ({ sources, n }) => {
      const blobs = sources.map(
        (data) =>
          new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], {
            type: "image/jpeg",
          }),
      );
      const dt = new DataTransfer();
      for (let i = 0; i < n; i++)
        dt.items.add(
          new File([blobs[i % blobs.length]], i + ".jpg", {
            type: "image/jpeg",
          }),
        );
      const input = document.querySelector("input[type=file]");
      input.files = dt.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    { sources, n },
  );
  await page.waitForFunction(
    () => document.querySelector(".grid")?.scrollHeight > 5000,
  );
  console.log(
    "time to scrollable batch",
    Date.now() - start,
    await page.locator(".progress").innerText(),
  );
  await page.getByText("Pause", { exact: true }).click();
  const paused = Date.now();
  await page.locator("article .keep").first().click();
  await page.locator("article").first().getByTitle("Open preview").click();
  await page.locator("dialog .skip").first().waitFor();
  await page.keyboard.press("Escape");
  await page.screenshot({ path: "dist/paused.png" });
  await page.getByRole("button", { name: /Export/ }).click();
  await page.getByText(/Includes completed photos only/).waitFor();
  await page.keyboard.press("Escape");
  const grid = page.locator(".grid");
  const first = await page.locator("article strong").first().innerText();
  await grid.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await page.getByText(first, { exact: true }).waitFor({ state: "detached" });
  await grid.evaluate((el) => (el.scrollTop = 0));
  await page.getByText(first, { exact: true }).waitFor();
  await page.getByText("Resume", { exact: true }).click();
  const overhead = Date.now() - paused;
  await page.locator(".progress").waitFor({ state: "hidden", timeout: 600000 });
  console.log(
    "seconds",
    (Date.now() - start - overhead) / 1000,
    await page.evaluate(() => window.results()),
  );
  assert.ok((await page.locator("article").count()) < 20);
  assert.equal(
    await page.locator("article").first().locator(".skip").count(),
    1,
  );
  assert.equal(await page.locator("h1 span").innerText(), String(n));
  assert.equal(await page.locator(".issue").count(), 0);
  await cdp.send("HeapProfiler.collectGarbage");
  console.log(
    "retained main JS heap MB",
    Math.round((await cdp.send("Runtime.getHeapUsage")).usedSize / 1e6),
    "cards",
    await page.locator("article").count(),
    "network",
    requests.length,
  );
  await page.getByTitle("Open preview").first().click();
  await page
    .getByRole("button", { name: "Preview output", exact: true })
    .click();
  const wait = async () =>
    page.waitForFunction(
      () =>
        document.querySelectorAll("dialog img.finished").length === 2 &&
        [...document.querySelectorAll("dialog img.finished")].every(
          (x) => x.complete,
        ),
    );
  await wait();
  for (const direction of ["Next", "Previous"]) {
    const begin = Date.now();
    for (let i = 0; i < 5; i++) {
      await page.getByRole("button", { name: direction, exact: true }).click();
      await wait();
    }
    console.log(direction, "mean ms", (Date.now() - begin) / 5);
  }
  assert.deepEqual(requests, []);
} finally {
  await browser.close();
}
