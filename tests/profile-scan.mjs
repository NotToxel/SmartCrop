import { execFileSync } from "node:child_process";
// Run builds in alternating order against the same files, in fresh offline pages.
import { chromium } from "playwright";
import { readdirSync, statSync } from "node:fs";
import { resolve, basename } from "node:path";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { cpus } from "node:os";
import assert from "node:assert/strict";
const [dir, n, repeats, ...builds] = process.argv.slice(2);
assert(
  dir && +n > 0 && +repeats > 0 && builds.length,
  "Pass directory, count, rounds and HTML builds",
);
const disableFaces = process.env.SKIP_FACES === "1";
const files = readdirSync(dir)
  .filter((f) => /\.jpe?g$/i.test(f))
  .sort()
  .slice(0, +n)
  .map((f) => resolve(dir, f));
assert.equal(files.length, +n);
const sourceBytes = files.reduce((sum, file) => sum + statSync(file).size, 0);
function cpuTimes() {
  const times = cpus().map((cpu) => cpu.times);
  return {
    total: times.reduce(
      (s, t) => s + Object.values(t).reduce((a, b) => a + b, 0),
      0,
    ),
    idle: times.reduce((s, t) => s + t.idle, 0),
  };
}
const browser = await chromium.launch({ channel: "chrome", headless: true });
const browserSession = await browser.newBrowserCDPSession();
async function chromeCPU() {
  const { processInfo } = await browserSession.send(
    "SystemInfo.getProcessInfo",
  );
  return processInfo.reduce((s, p) => s + p.cpuTime, 0);
}
let reference;
async function rendererPeak() {
  if (process.platform !== "win32") return;
  const { processInfo } = await browserSession.send(
    "SystemInfo.getProcessInfo",
  );
  const ids = processInfo
    .filter((p) => p.type === "renderer")
    .map((p) => Number(p.id));
  if (!ids.length) return;
  const value = execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      "(Get-Process -Id " +
        ids.join(",") +
        " -ErrorAction SilentlyContinue | Measure-Object -Property PeakWorkingSet64 -Maximum).Maximum",
    ],
    { encoding: "utf8", windowsHide: true },
  );
  return Math.round(Number(value) / 1e6);
}
try {
  for (let i = 0; i < +repeats; i++) {
    for (const build of i % 2 ? [...builds].reverse() : builds) {
      const p = await browser.newPage({
        offline: true,
        viewport: { width: 1440, height: 900 },
      });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.addInitScript(() => {
        const now = () => performance.now();
        const stats = {
          decodes: 0,
          workers: 0,
          detectMs: 0,
          thumbMs: 0,
          secondPass: 0,
          firstRenderedMs: 0,
          decodeMs: 0,
          workerMs: 0,
          pixels: 0,
          thumbBytes: 0,
          longTasks: 0,
          longMs: 0,
        };

        const seen = new WeakSet();
        // Instrument only this test page. The worker's JPEG conversion starts
        // after detection. Canvas dimensions identify extra detection passes.
        function measureWorker() {
          const send = self.postMessage.bind(self);
          let start, decoded, thumbnail, passes;
          self.addEventListener("message", () => {
            start = decoded = performance.now();
            thumbnail = 0;
            passes = 0;
          });
          const decode = self.createImageBitmap.bind(self);
          self.createImageBitmap = async (...args) => {
            const image = await decode(...args);
            decoded = performance.now();
            return image;
          };
          const draw = OffscreenCanvasRenderingContext2D.prototype.drawImage;
          OffscreenCanvasRenderingContext2D.prototype.drawImage = function (
            ...args
          ) {
            thumbnail = performance.now();
            passes++;
            return draw.apply(this, args);
          };
          self.postMessage = (msg, ...args) => {
            if (msg.thumb)
              msg.profile = {
                decode: decoded - start,
                detect: thumbnail - decoded,
                thumbnail: performance.now() - thumbnail,
                second: passes > 2,
              };
            return send(msg, ...args);
          };
        }
        const url = URL.createObjectURL.bind(URL);
        URL.createObjectURL = (blob) =>
          url(
            blob.type.includes("javascript")
              ? new Blob(["(" + measureWorker.toString() + ")();\n", blob], {
                  type: blob.type,
                })
              : blob,
          );
        const names = new WeakMap(),
          faces = {};
        const decode = window.createImageBitmap.bind(window);
        window.createImageBitmap = async (file, ...args) => {
          const start = now(),
            bitmap = await decode(file, ...args);
          if (file instanceof File) {
            stats.decodes++;
            stats.decodeMs += now() - start;
            stats.pixels += bitmap.width * bitmap.height;
            names.set(bitmap, file.name);
          }
          return bitmap;
        };
        const post = Worker.prototype.postMessage;
        Worker.prototype.postMessage = function (message, ...args) {
          if (message.bitmap || (message.file && "scanFaces" in message)) {
            if (!seen.has(this)) {
              stats.workers++;
              seen.add(this);
            }

            const name = message.file?.name ?? names.get(message.bitmap),
              start = now();
            this.addEventListener(
              "message",
              ({ data }) => {
                const profile = data.profile;
                stats.workerMs += now() - start - (profile?.decode ?? 0);
                if (profile) {
                  if (message.file) {
                    stats.decodes++;
                    stats.decodeMs += profile.decode;
                    stats.pixels += data.w * data.h;
                  }
                  stats.detectMs += profile.detect;
                  stats.thumbMs += profile.thumbnail;
                  stats.secondPass += Number(profile.second);
                }
                if (data.thumb) {
                  stats.thumbBytes += data.thumb.size;
                  faces[name] = data.faces;
                }
              },
              { once: true },
            );
          }
          return post.call(this, message, ...args);
        };
        const observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            stats.longTasks++;
            stats.longMs += entry.duration;
          }
        });
        window.startProfile = () => {
          observer.observe({ type: "longtask" });
          const started = now();
          const cards = new MutationObserver(() => {
            if (document.querySelector("article")) {
              stats.firstRenderedMs = Math.round(now() - started);
              cards.disconnect();
            }
          });
          cards.observe(document.body, { subtree: true, childList: true });
        };
        window.result = () => ({
          stats,
          faces: Object.entries(faces).sort(([a], [b]) => a.localeCompare(b)),
        });
      });
      if (disableFaces)
        await p.addInitScript(() => {
          localStorage.setItem(
            "cropperoni-v2",
            JSON.stringify({ scanFaces: false }),
          );
        });
      await p.goto(pathToFileURL(resolve(build)).href);
      const initCPU = cpuTimes();
      await p.waitForTimeout(1000);
      const chromeStart = await chromeCPU();
      await p.evaluate(() => window.startProfile());
      const cpu = cpuTimes();
      const start = performance.now();
      await p.locator("input[type=file]").first().setInputFiles(files);
      await p.locator("article").first().waitFor();
      const first = Math.round(performance.now() - start);
      await p
        .locator(".progress")
        .waitFor({ state: "hidden", timeout: 900000 });
      const ms = Math.round(performance.now() - start);
      const end = cpuTimes();
      const chromeSeconds = +((await chromeCPU()) - chromeStart).toFixed(2);
      const { stats, faces } = await p.evaluate(() => window.result());
      assert.equal(await p.locator("h1 span").innerText(), n);
      assert.equal(faces.length, +n);
      if (disableFaces) assert(faces.every(([, f]) => f.length === 0));
      assert.deepEqual(errors, []);
      const digest = createHash("sha256")
        .update(JSON.stringify(faces))
        .digest("hex")
        .slice(0, 16);
      const result = {
        digest,
        pixels: stats.pixels,
        thumbBytes: stats.thumbBytes,
      };
      if (process.env.CHECK_PARITY === "1") {
        reference ??= result;
        assert.deepEqual(result, reference);
        assert.equal(stats.decodes, +n);
        assert.equal(await p.locator(".issue").count(), 0);
      }
      console.log(
        JSON.stringify({
          build: basename(build),
          scanFaces: !disableFaces,
          round: i + 1,
          sourceBytes,
          chromeSeconds,
          priorBusyPct: Math.round(
            100 * (1 - (cpu.idle - initCPU.idle) / (cpu.total - initCPU.total)),
          ),
          hostBusyPct: Math.round(
            100 * (1 - (end.idle - cpu.idle) / (end.total - cpu.total)),
          ),
          ms,
          first,
          rendererPeakMB: await rendererPeak(),
          ...stats,
          faceCount: faces.reduce((s, [, f]) => s + f.length, 0),
          digest,
        }),
      );
      await p.close();
    }
  }
} finally {
  await browser.close();
}
