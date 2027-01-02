import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const html = readFileSync("Cropperoni.html", "utf8");
const cut = html.indexOf('<script type="module"');
assert(cut > html.indexOf('id="startup"'));
const requests = [];
let finish;
const server = createServer((req, res) => {
  requests.push(req.url);
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.write(html.slice(0, cut));
  if (requests.length === 1) {
    // An interrupted transfer leaves only the startup UI.
    res.end();
  } else {
    finish = () => res.end(html.slice(cut));
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 700 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem(
      "cropperoni-v2",
      JSON.stringify({
        Portrait: null,
        Landscape: { h: 0 },
        caption: [],
        pattern: null,
      }),
    );
    const fetchData = window.fetch;
    window.fetch = async (...args) => {
      if (window.failSample) throw new TypeError("Unable to fetch");
      return fetchData(...args);
    };
  });
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.getByText(/Loading the editor/).waitFor();
  const reload = page.getByRole("link", { name: "Reload Cropperoni" });
  await reload.waitFor({ timeout: 16000 });
  await reload.click({ noWaitAfter: true });
  await page.waitForFunction(
    () =>
      document.readyState === "loading" && !!document.querySelector("#startup"),
  );
  assert(await page.locator("#loading").isVisible());
  finish();
  const samples = page.getByRole("button", { name: /Try sample/ }).first();
  await samples.waitFor();
  await page.context().setOffline(true);
  await samples.click();
  const add = page.getByRole("button", { name: /Add selected/ });
  await page.evaluate(() => (window.failSample = true));
  await add.click();
  await page
    .getByRole("alert")
    .filter({ hasText: /load the samples/ })
    .waitFor();
  await page.evaluate(() => (window.failSample = false));
  await add.click();
  await page.locator("article").first().waitFor({timeout:8000});
  await page.locator(".progress").waitFor({ state: "hidden" });
  assert.equal(await page.locator("h1 span").innerText(), "5");
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, ["/", "/"]);
  console.log(
    "Startup fallback, slow retry, malformed settings and offline sample recovery passed",
  );
} finally {
  await browser.close();
  server.close();
}
