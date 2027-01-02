import { chromium } from "playwright";
import { unzipSync } from "fflate";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const file = readFileSync("src/Lake.jpg");
const hash = (data) => createHash("sha256").update(data).digest("hex");
try {
  for (const settings of [
    { border: true },
    {
      watermark: true,
      font: "Georgia",
      position: "Manual",
      markX: 22,
      markY: 31,
      angle: 19,
    },
    { watermark: true, border: true, tiled: true, angle: -28 },
    { watermark: true, markType: "Image", angle: 13 },
    {
      watermark: true,
      markType: "Image",
      border: true,
      tiled: true,
      angle: 37,
    },
  ]) {
    const page = await browser.newPage({
      offline: true,
      viewport: { width: 1440, height: 900 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    await page.addInitScript((style) => {
      window.saved = [];
      window.showDirectoryPicker = async () => ({
        getDirectoryHandle: async (folder) => ({
          getFileHandle: async (name, options) => {
            if (!options?.create)
              throw new DOMException("missing", "NotFoundError");
            let digest;
            return {
              createWritable: async () => ({
                write: async (blob) => {
                  const bytes = await blob.arrayBuffer();
                  digest = Array.from(
                    new Uint8Array(
                      await crypto.subtle.digest("SHA-256", bytes),
                    ),
                    (n) => n.toString(16).padStart(2, "0"),
                  ).join("");
                },
                close: async () =>
                  window.saved.push([folder + "/" + name, digest]),
              }),
            };
          },
        }),
      });
      const slot = (w, h) => ({ enabled: true, w, h, min: 0, preset: "" });
      const logo = document.createElement("canvas");
      logo.width = 100;
      logo.height = 80;
      const ctx = logo.getContext("2d");
      ctx.fillStyle = "#ff00ff";
      ctx.fillRect(0, 0, 100, 80);
      ctx.clearRect(36, 25, 28, 30);
      localStorage.setItem(
        "cropperoni-v2",
        JSON.stringify({
          Portrait: slot(320, 400),
          Landscape: slot(640, 360),
          scanFaces: false,
          metadata: true,
          logo: logo.toDataURL(),
          originalLogo: "unused",
          caption: "Studio",
          size: 96,
          color: "#00ff80",
          ink: "#ff00ff",
          thickness: 12,
          logoWidth: 22,
          opacity: 85,
          ...style,
        }),
      );
    }, settings);
    await page.goto(new URL("../Cropperoni.html", import.meta.url).href);
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles(
        Array.from({ length: 10 }, (_, i) => ({
          name: "image" + i + ".jpg",
          mimeType: "image/jpeg",
          buffer: file,
        })),
      );
    await page.locator("article").first().waitFor();
    await page.locator(".progress").waitFor({ state: "hidden" });
    await page.evaluate(() => {
      window.styled = 0;
      window.workersCreated = 0;
      window.jobs = 0;
      window.results = 0;
      window.Worker = class extends Worker {
        constructor(...args) {
          if (window.block) throw Error("Worker disabled");
          super(...args);
          window.workersCreated++;
          this.addEventListener("message", (e) => {
            if (e.data?.length === 2) window.results++;
          });
        }
        postMessage(msg, ...args) {
          if (msg.regions) {
            window.jobs++;
            if (msg.style) {
              window.styled++;
              if (msg.style.originalLogo) throw Error("Unneeded original sent");
            }
          }
          return super.postMessage(msg, ...args);
        }
      };
    });
    const run = async () => {
      await page.locator("button.export").click();
      const pending = page.waitForEvent("download");
      await page.getByRole("button", { name: "Download ZIP" }).click();
      const entries = Object.entries(
        unzipSync(readFileSync(await (await pending).path())),
      );
      assert.equal(entries.length, 20);
      return entries.map(([name, data]) => [name, hash(data)]);
    };
    const normal = await run();
    const metrics = await page.evaluate(() => [
      window.styled,
      window.workersCreated,
      window.jobs,
      window.results,
    ]);
    assert.equal(metrics[0], metrics[1]);
    assert.deepEqual(metrics.slice(2), [10, 10]);
    for (let i = 2; i < 20; i++) assert.equal(normal[i][1], normal[i % 2][1]);
    await page.locator("button.export").click();
    await page.getByRole("button", { name: "Save to folder" }).click();
    await page.getByText(/Saved to folder/).waitFor();
    assert.deepEqual(
      await page.evaluate(() => window.saved.slice().sort()),
      normal.slice().sort(),
    );
    assert.equal(await page.evaluate(() => window.results), 20);
    await page.evaluate(() => {
      window.block = true;
    });
    assert.deepEqual(await run(), normal);
    await page.getByTitle("Open preview").first().click();
    await page
      .getByRole("button", { name: "Preview output", exact: true })
      .click();
    for (const [i, key] of ["Portrait", "Landscape"].entries()) {
      const image = page.getByAltText(key + " export preview");
      const result = await image.evaluate(async (img) => {
        await img.decode();
        const bytes = await (await fetch(img.src)).arrayBuffer();
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let pink = 0;
        for (let j = 0; j < pixels.length; j += 4)
          if (pixels[j] > 180 && pixels[j + 1] < 80 && pixels[j + 2] > 180)
            pink++;
        return {
          pink,
          edge: [...ctx.getImageData(4, 4, 1, 1).data],
          digest: Array.from(
            new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
            (n) => n.toString(16).padStart(2, "0"),
          ).join(""),
        };
      });
      assert.equal(result.digest, normal[i][1]);
      assert.equal(result.pink > 30, !!settings.watermark);
      assert.equal(
        result.edge[1] > 220 && result.edge[0] < 40,
        !!settings.border,
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      "Passed ZIP, folder, fallback and preview",
      JSON.stringify(settings),
    );
    await page.close();
  }
} finally {
  await browser.close();
}
