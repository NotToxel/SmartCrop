import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { statSync, readFileSync, readdirSync } from "node:fs";
import { resolve, parse } from "node:path";
import { pathToFileURL } from "node:url";

import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";

// Use real disk-backed JPEG files. Hash the inputs and check every downloaded crop.
const [
  dir,
  html = "Cropperoni.html",
  count = "1000",
  minMP = "0",
  maxMP = "Infinity",
] = process.argv.slice(2);
assert(dir, "Pass a directory of distinct high-resolution JPEGs");
const methods = (process.env.METHODS ?? "zip").split(",");
const labels = {
  zip: "Download ZIP",
  disk: "Save ZIP to disk",
  folder: "Save to folder",
  files: "Download individual files",
};
for (const method of methods) assert(Object.hasOwn(labels, method));
const modes = (process.env.DECORATION ?? "none").split(",");
for (const mode of modes)
  assert(["none", "text", "logo", "border", "tiled"].includes(mode));
assert(
  (modes.length === 1 &&
    methods.length === 1 &&
    ["zip", "disk"].includes(methods[0])) ||
    !process.env.KEEP_ZIP,
  "Choose one export when retaining a ZIP",
);
const n = Number(count);
assert(Number(minMP) >= 0 && Number(maxMP) >= Number(minMP));
// Skip small images, duplicate files and copies that decode to identical thumbnails.
const inputs = JSON.parse(
  execFileSync(
    "python",
    [
      "-c",
      `
import sys,hashlib,json,concurrent.futures
from pathlib import Path
from PIL import Image
files=[]
seen=set()
def inspect(path):
 with Image.open(path) as im:
  w,h=im.size
  if max(w,h)<1920 or not float(sys.argv[3])*1e6 <= w*h <= float(sys.argv[4])*1e6:return None
  im.draft("RGB",(64,64))
  thumb=hashlib.sha256(im.convert("RGB").resize((64,64)).tobytes()).digest()
 return thumb,[path.name,path.stat().st_size,w,h,hashlib.sha256(path.read_bytes()).hexdigest()]
paths=sorted(path for path in Path(sys.argv[1]).iterdir() if path.suffix.lower() in (".jpg",".jpeg"))
with concurrent.futures.ThreadPoolExecutor(4) as pool:
 for start in range(0,len(paths),16):
  for result in pool.map(inspect,paths[start:start+16]):
   if not result or result[0] in seen:continue
   seen.add(result[0])
   files.append(result[1])
   if len(files)==int(sys.argv[2]): break
  if len(files)==int(sys.argv[2]): break
print(json.dumps(files))
`,
      dir,
      String(n),
      minMP,
      maxMP,
    ],
    { windowsHide: true, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
  ),
);
assert.equal(inputs.length, n);
assert.equal(new Set(inputs.map((x) => x[4])).size, n);
const files = inputs.map(([name]) => resolve(dir, name));
const expected = new Set();
for (const name of files)
  for (const size of ["portrait", "landscape"])
    expected.add(size + "/" + parse(name).name + "_" + size + ".jpg");
assert.equal(expected.size, 2 * n);
const pixels = inputs.map((x) => x[2] * x[3]);
console.log({
  inputs: n,
  sourceDigest: createHash("sha256")
    .update(inputs.map((x) => x[4]).join(""))
    .digest("hex"),
  bytes: inputs.reduce((a, x) => a + x[1], 0),
  minPixels: Math.min(...pixels),
  maxPixels: Math.max(...pixels),
  medianPixels: pixels.slice().sort((a, b) => a - b)[Math.floor(n / 2)],
  meanPixels: Math.round(pixels.reduce((a, b) => a + b) / n),
});
// Reuse the validated source list, but run each scenario in a fresh browser.
const references = new Map();
for (const method of methods) {
  for (const mode of modes) {
    const digest = await benchmark(mode, method);
    if (!references.has(mode)) references.set(mode, digest);
    assert.equal(
      digest,
      references.get(mode),
      "The methods produced different JPEGs",
    );
  }
}
async function benchmark(decoration, method) {
  console.log(
    "Decoration",
    decoration,
    "method",
    method,
    new Date().toISOString(),
  );
  // Off-the-record storage can retain the entire OPFS payload in memory.
  // An empty profile path creates a new disposable on-disk profile per run.
  const launch = { channel: "chrome", headless: true };
  const options = { offline: true, viewport: { width: 1440, height: 900 } };
  const persistent =
    process.env.DISK_PROFILE === "1"
      ? await chromium.launchPersistentContext("", {
          ...launch,
          ...options,
          args: ["--enable-automation"],
        })
      : undefined;
  const browser = persistent
    ? persistent.browser()
    : await chromium.launch(launch);
  try {
    const page = persistent
      ? persistent.pages()[0]
      : await browser.newPage(options);
    console.log(browser.version());
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url()) && r.url() !== "http://localhost/hires")
        errors.push(r.url());
    });
    await page.addInitScript((decoration) => {
      let workerFiles = 0,
        workerCrops = 0,
        completedCrops = 0,
        styles = 0;
      const send = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (msg, ...args) {
        if (msg?.regions) {
          this.addEventListener(
            "message",
            (event) => {
              if (Array.isArray(event.data))
                completedCrops += event.data.length;
            },
            { once: true },
          );
          if (msg.style) styles++;
          workerFiles++;
          workerCrops += msg.regions.length;
        }
        return send.call(this, msg, ...args);
      };
      let decodes = 0,
        bitmaps = 0,
        decodeMs = 0,
        captureMs = 0,
        captures = 0;
      const bitmap = window.createImageBitmap;
      window.createImageBitmap = async function (input, ...args) {
        const start = performance.now();
        const result = await bitmap.call(this, input, ...args);
        if (input instanceof HTMLCanvasElement) {
          captures++;
          captureMs += performance.now() - start;
        } else if (input instanceof File) bitmaps++;
        return result;
      };
      const decode = HTMLImageElement.prototype.decode;
      HTMLImageElement.prototype.decode = function () {
        decodes++;
        const start = performance.now();
        return decode.call(this).finally(() => {
          decodeMs += performance.now() - start;
        });
      };
      window.decodeCount = () => ({
        decodes,
        workerFiles,
        workerCrops,
        completedCrops,
        styles,
        bitmaps,
        captures,
        decodeMs: Math.round(decodeMs),
        captureMs: Math.round(captureMs),
      });

      const overlay = {};
      if (decoration !== "none") {
        Object.assign(overlay, {
          border: true,
          thickness: 32,
          color: "#00ff80",
          watermark: decoration !== "border",
          caption: "Cropperoni",
          ink: "#ff00ff",
          size: 84,
          position: "Bottom right",
          inset: 4,
          opacity: 100,
        });
        if (decoration === "tiled")
          Object.assign(overlay, {
            tiled: true,
            angle: -30,
            size: 42,
            spacing: 64,
          });
        if (decoration === "logo") {
          const logo = document.createElement("canvas");
          logo.width = 600;
          logo.height = 200;
          const ctx = logo.getContext("2d");
          ctx.fillStyle = "#ff00ff";
          ctx.fillRect(0, 0, 600, 200);
          ctx.clearRect(28, 28, 144, 144);
          ctx.fillStyle = "#fff";
          ctx.font = "bold 88px sans-serif";
          ctx.fillText("Studio", 210, 130);
          Object.assign(overlay, {
            markType: "Image",
            logo: logo.toDataURL(),
            logoWidth: 24,
          });
        }
      }
      const size = (w, h) => ({ enabled: true, w, h, min: 0, preset: "" });
      localStorage.setItem(
        "cropperoni-v2",
        JSON.stringify({
          ...overlay,
          Portrait: size(1080, 2340),
          Landscape: size(1920, 1080),
        }),
      );
    }, decoration);
    if (process.env.METHODS) {
      // A secure origin supplies the browser's real, isolated file system.
      // Serve the same self-contained HTML to every method without a network.
      const url = "http://localhost/hires";
      await page.route(url, (r) =>
        r.fulfill({ path: resolve(html), contentType: "text/html" }),
      );
      await page.addInitScript(() => {
        window.showDirectoryPicker = () => navigator.storage.getDirectory();
        window.showSaveFilePicker = async () =>
          (await navigator.storage.getDirectory()).getFileHandle(
            "Cropperoni.zip",
            { create: true },
          );
      });
      await page.goto(url);
      console.log(
        "Quota MB",
        await page.evaluate(async () =>
          Math.round((await navigator.storage.estimate()).quota / 1e6),
        ),
      );
    } else await page.goto(pathToFileURL(resolve(html)).href);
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
    await page
      .locator(".progress")
      .waitFor({ state: "hidden", timeout: 900000 });
    console.log("scan", await metrics(start));
    assert.equal(await page.locator("h1 span").innerText(), String(n));
    assert.equal(await page.locator(".issue").count(), 0);
    const button = page.locator("button.export");
    assert.match(await button.innerText(), new RegExp(String(2 * n)));
    await button.click();
    // Sample the same Chrome processes throughout export. Summed working
    // sets may double-count shared pages, so also report the renderer alone.
    let monitor, storagePath;
    if (process.platform === "win32") {
      const session = await browser.newBrowserCDPSession();
      if (persistent && ["disk", "folder", "zip"].includes(method)) {
        const { arguments: args } = await session.send(
          "Browser.getBrowserCommandLine",
        );
        const profile = args
          .find((arg) => arg.startsWith("--user-data-dir="))
          .slice("--user-data-dir=".length);
        storagePath = resolve(profile, "Default", "File System");
      }
      const { processInfo } = await session.send("SystemInfo.getProcessInfo");
      const ids = processInfo.map((p) => Number(p.id)).join(",");
      const renderers = processInfo
        .filter((p) => p.type === "renderer")
        .map((p) => Number(p.id))
        .join(",");
      monitor = spawn(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          `
      $renderers = @(${renderers})
      while ($true) {
        $ps = Get-Process -Id ${ids} -ErrorAction SilentlyContinue
        if (!$ps) { break }
        $r = ($ps | Where-Object {$renderers -contains $_.Id} | Measure-Object -Property WorkingSet64 -Sum).Sum
        $all = ($ps | Measure-Object -Property WorkingSet64 -Sum).Sum
        $privateBytes = ($ps | Measure-Object -Property PrivateMemorySize64 -Sum).Sum
        Write-Output "$r,$all,$privateBytes"
        Start-Sleep -Milliseconds 250
      }`,
        ],
        { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
      );
      monitor.stdout.setEncoding("utf8");
      let data = "";
      monitor.stdout.on("data", (s) => (data += s));
      // Start before the click and exclude PowerShell startup from the timer.
      await once(monitor.stdout, "data", {
        signal: AbortSignal.timeout(15000),
      });
      monitor.once("close", () => {
        const samples = data
          .trim()
          .split(/\r?\n/)
          .filter(Boolean)
          .map((line) => line.split(",").map(Number))
          .filter(
            (values) => values.length === 3 && values.every(Number.isFinite),
          );
        const mb = (v) => Math.round(v / 1e6);
        for (const [i, measure] of [
          "rendererWorkingSet",
          "chromeWorkingSet",
          "chromePrivateBytes",
        ].entries()) {
          const values = samples.map((row) => row[i]);
          console.log(
            "Memory MB",
            measure,
            JSON.stringify({
              baseline: mb(values[0]),
              mean: mb(values.reduce((a, b) => a + b, 0) / values.length),
              peak: mb(Math.max(...values)),
              last: mb(values.at(-1)),
              samples: values.length,
            }),
          );
        }
      });
    }
    const downloads = [];
    page.on("download", (d) => downloads.push(d));
    const result = page.locator(".toast").first();
    const timeout = 1800000;
    await page.evaluate(() => window.stats());
    const begin = Date.now();
    await page
      .getByRole("button", { name: labels[method], exact: true })
      .click();
    const reportProgress = setInterval(async () => {
      const progress = await page
        .locator(".saving .meterLine")
        .innerText({ timeout: 1000 })
        .catch(() => "");
      if (progress) console.log("Exporting", progress.replace(/\s+/g, " "));
    }, 30000);
    let stats, downloadPaths, end;
    try {
      await result.waitFor({ timeout });
      const message = await result.innerText();
      console.log(message);
      assert.match(
        message,
        /^(ZIP download requested|Downloads requested|Saved ZIP|Saved to folder)/,
      );
      if (method === "zip" || method === "files") {
        const count = method === "zip" ? 1 : 2 * n;
        for (let tries = 0; downloads.length < count && tries < 150; tries++)
          await page.waitForTimeout(100);
        assert.equal(downloads.length, count);
        downloadPaths = await Promise.all(downloads.map((d) => d.path()));
      }
    } finally {
      end = Date.now();
      clearInterval(reportProgress);
      if (monitor) {
        const closed = once(monitor, "close");
        monitor.kill();
        await closed;
      }
    }
    stats = await metrics(begin);
    stats.elapsedMs = end - begin;
    console.log(
      "export",
      stats,
      "page decode and capture",
      await page.evaluate(() => window.decodeCount()),
    );
    if (process.env.CHECK_POOL === "1") {
      const counters = await page.evaluate(() => window.decodeCount());
      assert.equal(counters.workerFiles, n);
      assert.equal(counters.completedCrops, n * 2);
      if (decoration !== "none")
        assert(
          counters.styles >= 1 &&
            counters.styles <= (method === "files" ? 2 : 6),
        );
    }
    if (
      storagePath &&
      (method !== "zip" || statSync(downloadPaths[0]).size >= 32 * 1024 * 1024)
    ) {
      const paths = readdirSync(storagePath, { recursive: true });
      const bytes = paths.reduce((sum, path) => {
        const file = statSync(resolve(storagePath, path));
        return sum + (file.isFile() ? file.size : 0);
      }, 0);
      console.log("OPFS disk bytes", bytes);
      assert(
        bytes >=
          (await page.evaluate(async () => {
            const root = await navigator.storage.getDirectory();
            let sum = 0;
            for await (const entry of root.values()) {
              if (entry.kind === "file") sum += (await entry.getFile()).size;
              else
                for await (const file of entry.values())
                  sum += (await file.getFile()).size;
            }
            return sum;
          })),
      );
    }
    // Verification begins after timing and process sampling have stopped.
    if (method === "disk") {
      const copied = page.waitForEvent("download", { timeout });
      await page.evaluate(async () => {
        const file = await (
          await (
            await navigator.storage.getDirectory()
          ).getFileHandle("Cropperoni.zip")
        ).getFile();
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = "check.zip";
        link.click();
      });
      downloadPaths = [await (await copied).path()];
    }
    let records;
    if (method === "folder") {
      records = await page.evaluate(async () => {
        const root = await navigator.storage.getDirectory(),
          out = [];
        for await (const dir of root.values()) {
          if (dir.kind !== "directory") throw Error("Unexpected file");
          for await (const handle of dir.values()) {
            const file = await handle.getFile();
            const hash = await crypto.subtle.digest(
              "SHA-256",
              await file.arrayBuffer(),
            );
            out.push([
              dir.name + "/" + file.name,
              file.size,
              Array.from(new Uint8Array(hash), (b) =>
                b.toString(16).padStart(2, "0"),
              ).join(""),
            ]);
          }
        }
        return out;
      });
      assert.equal(
        await page.evaluate(() => localStorage.getItem("cropperoni-folder-v1")),
        null,
      );
    } else if (method === "files") {
      records = downloadPaths.map((path, i) => {
        const name = downloads[i].suggestedFilename();
        const data = readFileSync(path);
        return [
          (name.endsWith("_portrait.jpg") ? "portrait/" : "landscape/") + name,
          data.length,
          createHash("sha256").update(data).digest("hex"),
        ];
      });
    } else {
      const path = downloadPaths[0];
      console.log("ZIP bytes", statSync(path).size);
      if (process.env.KEEP_ZIP) await downloads[0].saveAs(process.env.KEEP_ZIP);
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
records=[]
digest=hashlib.sha256()
with zipfile.ZipFile(sys.argv[1]) as z:
 for entry in z.infolist():
  data=z.read(entry)
  digest.update(data)
  records.append([entry.filename,len(data),hashlib.sha256(data).hexdigest()])
  with Image.open(BytesIO(data)) as image:
   size=(1080,2340) if entry.filename.startswith("portrait/") else (1920,1080)
   if image.format!="JPEG" or image.size!=size: raise ValueError(entry.filename)
   if sys.argv[2]!="none":
    image.draft("RGB",(size[0]//4,size[1]//4))
    w,h=image.size
    for xy in [(3,h//2),(w-4,h//2),(w//2,3),(w//2,h-4)]:
     r,g,b=image.getpixel(xy)
     if r>35 or g<220 or abs(b-128)>35:raise ValueError("Missing border "+entry.filename)
    if sys.argv[2]!="border":
     mark=image.crop((w//2-54,h//2-30,w//2+54,h//2+30)) if sys.argv[2]=="tiled" else image.crop((max(0,w-160),h-72,w-10,h-10))
     pixels=mark.get_flattened_data() if hasattr(mark,"get_flattened_data") else mark.getdata()
     if sum(1 for r,g,b in pixels if r>190 and g<70 and b>190)<100:raise ValueError("Missing watermark "+entry.filename)
 print(json.dumps([records,digest.hexdigest()]))
`,
            path,
            decoration,
          ],
          { windowsHide: true, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
        ),
      );
      records = report[0];
      console.log("JPEG payload SHA-256", report[1]);
    }
    records.sort(([a], [b]) => a.localeCompare(b));
    assert.deepEqual(
      records.map(([name]) => name).sort(),
      [...expected].sort(),
    );
    assert.deepEqual(errors, []);
    const digest = createHash("sha256")
      .update(JSON.stringify(records))
      .digest("hex");
    console.log(
      "Verified",
      records.length,
      "files",
      records.reduce((sum, [, size]) => sum + size, 0),
      "bytes, manifest",
      digest,
    );
    return digest;
  } finally {
    if (persistent) await persistent.close();
    else await browser.close();
  }
}
