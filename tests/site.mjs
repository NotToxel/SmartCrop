import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import assert from "node:assert/strict";

const calls = [],
  errors = [];
let broken = true;
const server = createServer((req, res) => {
  const path = req.url.split("/").pop() || "index.html";
  calls.push(path);
  assert.equal(req.method, "GET");
  if (
    !/^(index[.]html|model-[a-f0-9]+[.]bin|sample-[a-zA-Z_]+[.](png|jpg))$/.test(
      path,
    )
  ) {
    res.writeHead(404).end();
    return;
  }
  const data = readFileSync("dist/" + path);
  res.setHeader(
    "content-type",
    path.endsWith("html")
      ? "text/html; charset=utf-8"
      : path.endsWith("bin")
        ? "application/octet-stream"
        : path.endsWith(".png")
          ? "image/png"
          : "image/jpeg",
  );
  res.setHeader("Cache-Control", "public, max-age=600");
  if (broken && path.endsWith(".bin") && data.length < 300000)
    res.end("broken");
  else res.end(data);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = "http://127.0.0.1:" + server.address().port + "/Cropperoni/";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1400, height: 900 },
  });
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(url))
      errors.push(r.url());
  });
  await page.goto(url);
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Try sample photos").waitFor();
  assert.deepEqual(calls, ["index.html"]);
  assert(statSync("dist/index.html").size < 3000000);
  const input = page.locator("input[type=file]").first();
  await input.setInputFiles(["src/Portrait.jpg", "src/Lake.jpg"]);
  await page.locator(".issue").first().waitFor();
  await page.locator(".progress").waitFor({ state: "hidden" });
  await page.locator(".issue").first().click();
  await page
    .getByText(/Check the connection/)
    .first()
    .waitFor();
  broken = false;
  await button("Retry all").click();
  await page.locator(".face").first().waitFor();
  await page.locator(".progress").waitFor({ state: "hidden" });
  assert.equal(await page.locator(".issue").count(), 0);
  const assets = () => calls.filter((x) => x.endsWith(".bin"));
  assert.equal(new Set(assets()).size, 2);
  assert.equal(
    assets().filter((x) => statSync("dist/" + x).size > 300000).length,
    1,
  );
  await button("Framing").click();
  await page
    .getByRole("switch", { name: "AI subject framing", exact: true })
    .click();
  await page.locator(".focusBanner").filter({ hasText: "On" }).waitFor();
  assert.equal(new Set(assets()).size, 3);
  const before = calls.length;
  await page.context().setOffline(true);
  await page.locator("button.export").click();
  const done = page.waitForEvent("download");
  await button("Download ZIP").click();
  assert.equal(await (await done).failure(), null);
  assert.equal(before, calls.length);
  await page.context().setOffline(false);
  await page.goto(url);
  await button("Try sample photos").click();
  await page.locator(".samples img").evaluateAll((imgs) =>
    Promise.all(
      imgs.map((img) => {
        img.loading = "eager";
        return img.decode();
      }),
    ),
  );
  assert.equal(calls.filter((x) => x.startsWith("sample-")).length, 15);
  assert.deepEqual(errors, []);
  console.log(
    "Single-request startup, damaged model recovery, shared runtime, AI framing, offline ZIP and all samples passed",
  );
} finally {
  await browser.close();
  server.close();
}
