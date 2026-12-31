import { chromium } from "playwright";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { resolve, parse } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

// Use real disk-backed JPEG files. Hash the inputs and check every downloaded crop.
const [dir, html = "SmartCrop.html", count = "1000"] = process.argv.slice(2);
assert(dir, "Pass a directory of distinct high-resolution JPEGs");
const n = Number(count);
const files = [],
  seen = new Set(),
  expected = new Map();
let bytes = 0;
for (const name of readdirSync(dir).sort()) {
  if (!/\.jpe?g$/i.test(name)) continue;
  const path = resolve(dir, name),
    data = readFileSync(path);
  const hash = createHash("sha256").update(data).digest("hex");
  if (seen.has(hash)) continue;
  seen.add(hash);
  files.push(path);
  bytes += data.length;
  for (const size of ["portrait", "landscape"])
    expected.set(size + "/" + parse(name).name + "_" + size + ".jpg", size);
  if (files.length === n) break;
}
assert.equal(files.length, n);
assert.equal(expected.size, 2 * n);
console.log({ inputs: n, bytes });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  await page.addInitScript(() => {
    const size = (w, h) => ({ enabled: true, w, h, min: 0, preset: "" });
    localStorage.setItem(
      "smartcrop-v2",
      JSON.stringify({
        Portrait: size(1080, 2340),
        Landscape: size(1920, 1080),
      }),
    );
  });
  await page.goto(pathToFileURL(resolve(html)).href);
  const cdp = await page.context().newCDPSession(page);
  async function metrics(start) {
    const elapsedMs = Date.now() - start;
    const stats = await page.evaluate(() => window.stats());
    await cdp.send("HeapProfiler.collectGarbage");
    return {
      elapsedMs,
      ...stats,
      heapMB: Math.round(
        (await cdp.send("Runtime.getHeapUsage")).usedSize / 1e6,
      ),
    };
  }
  await page.evaluate(() => {
    let last = performance.now(),
      ticks = [];
    setInterval(() => {
      const now = performance.now();
      ticks.push(now - last);
      last = now;
    }, 50);
    window.stats = () => {
      const values = ticks.sort((a, b) => a - b);
      ticks = [];
      last = performance.now();
      return {
        timerP95: Math.round(values[Math.floor(values.length * 0.95)]),
        timerMax: Math.round(values.at(-1)),
      };
    };
  });
  const start = Date.now();
  await page.locator("input[type=file]").first().setInputFiles(files);
  await page.locator("article").first().waitFor();
  console.log("first card ms", Date.now() - start);
  await page.locator(".progress").waitFor({ state: "hidden", timeout: 900000 });
  console.log("scan", await metrics(start));
  assert.equal(await page.locator("h1 span").innerText(), String(n));
  assert.equal(await page.locator(".issue").count(), 0);
  const button = page.locator("button.export");
  assert.match(await button.innerText(), new RegExp(String(2 * n)));
  await button.click();
  const download = page.waitForEvent("download", { timeout: 1800000 });
  const begin = Date.now();
  await page.getByRole("button", { name: "Download ZIP" }).click();
  const path = await (await download).path();
  console.log("export", await metrics(begin), "ZIP bytes", statSync(path).size);
  // Verify CRCs, JPEG dimensions, and names without loading the entire ZIP into memory.
  const report = JSON.parse(
    execFileSync(
      "python",
      [
        "-c",
        `
import hashlib,json,sys,zipfile
from io import BytesIO
from PIL import Image
digest=hashlib.sha256()
with zipfile.ZipFile(sys.argv[1]) as z:
 for entry in z.infolist():
  data=z.read(entry)
  digest.update(data)
  with Image.open(BytesIO(data)) as image:
   size=(1080,2340) if entry.filename.startswith("portrait/") else (1920,1080)
   if image.format!="JPEG" or image.size!=size: raise ValueError(entry.filename)
 print(json.dumps([z.namelist(),digest.hexdigest()]))
`,
        path,
      ],
      { windowsHide: true, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
    ),
  );
  assert.deepEqual(report[0].sort(), [...expected.keys()].sort());
  assert.deepEqual(errors, []);
  console.log("Verified", 2 * n, "files. JPEG payload SHA-256", report[1]);
} finally {
  await browser.close();
}
