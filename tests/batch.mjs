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
  await page.goto(new URL("../SmartCrop.html", import.meta.url).href);
  await page.getByText("Face detection ready").waitFor();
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
    { sources, n: 1400 },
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
    await page.locator("footer").innerText(),
  );
  assert.ok((await page.locator("article").count()) < 20);
  assert.equal(
    await page.locator("article").first().locator(".skip").count(),
    1,
  );
  assert.equal(await page.locator("h1 span").innerText(), "1400");
  assert.equal(await page.locator(".issue").count(), 0);
} finally {
  await browser.close();
}
