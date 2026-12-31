import { build } from "vite";
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import files, { fixtures } from "./fixtures.mjs";
const alternatives = !!process.env.ALTERNATIVES;
const dir = resolve(fixtures, "build");
await build({
  logLevel: "error",
  build: { outDir: dir },
  plugins: [
    {
      name: "benchmark",
      enforce: "pre",
      transform(code, id) {
        if (id.endsWith("/src/main.tsx"))
          return (
            (alternatives ? 'import "../tests/alternatives.js";' : "") +
            'import {render,photo} from "./media";import {defaults} from "./crop";window.test={render,photo,defaults}'
          );
      },
    },
  ],
});
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ offline: true });
  await page.goto(pathToFileURL(resolve(dir, "index.html")).href);
  const rows = [];
  const read = (f) => readFileSync(f, "base64");
  if (alternatives) {
    const { createHash } = await import("node:crypto");
    const path = fixtures + "pp.onnx";
    const { existsSync } = await import("node:fs");
    if (!existsSync(path)) {
      const response = await fetch(
        "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/human_segmentation_pphumanseg/human_segmentation_pphumanseg_2023mar.onnx",
      );
      if (!response.ok) throw Error("Could not download PP-HumanSeg");
      writeFileSync(path, new Uint8Array(await response.arrayBuffer()));
    }
    if (
      createHash("sha256").update(readFileSync(path)).digest("hex") !==
      "552d8a984054e59b5d773d24b9b12022b22046ceb2bbc4c9aaeaceb36a9ddf24"
    )
      throw Error("Unexpected PP-HumanSeg version");
    await page.addScriptTag({ path: "node_modules/pica/dist/pica.min.js" });
    await page.evaluate((models) => (window.models = models), {
      "PP-HumanSeg": read(fixtures + "pp.onnx"),
      MediaPipe: read("src/selfie.onnx"),
    });
  }
  for (const file of [
    ...(process.env.MASK_ONLY ? [] : ["Portrait", "Friends", "Lake", "Peaks"]),
    ...files.filter(
      (f) =>
        (!alternatives && !process.env.PEOPLE_ONLY) || f.startsWith("person"),
    ),
  ]) {
    const name = file.split(".")[0],
      cut = file.includes(".");
    const result = await page.evaluate(
      async ({ name, src, truth, modes, boost, people }) => {
        const { render, photo, defaults } = window.test;
        const decode = (s) =>
          createImageBitmap(
            new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))]),
          );
        const image = await decode(src),
          ref = truth ? await decode(truth) : image;
        const draw = (im, w, h) => {
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const ctx = c.getContext("2d", { willReadFrequently: true });
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(im, 0, 0, w, h);
          return ctx;
        };
        const pixels = (c) =>
          c.getImageData(0, 0, c.canvas.width, c.canvas.height).data;
        const W = image.width,
          H = image.height;
        if (W !== ref.width || H !== ref.height) throw Error(name);
        const gt = pixels(draw(ref, W, H)),
          rows = [];
        for (const mode of truth ? modes : ["3x", "half"]) {
          const scale = mode.startsWith("96px")
            ? 96 / Math.max(W, H)
            : mode === "3x"
              ? 1 / 3
              : 1;
          const ctx = draw(image, Math.round(W * scale), Math.round(H * scale));
          if (mode.startsWith("faded")) {
            ctx.fillStyle = "rgba(128,128,128,0.75)";
            ctx.fillRect(0, 0, W, H);
          }
          const file = new File(
            [await new Promise((ok) => ctx.canvas.toBlob(ok))],
            "input.png",
          );
          const w = mode === "half" ? Math.floor(W / 2) : W,
            h = mode === "half" ? Math.floor(H / 2) : H;
          const t = {
            key: "Portrait",
            photo: photo(file),
            x: 0,
            y: 0,
            w: 1,
            h: 1,
          };
          for (const engine of window.alternative
            ? truth
              ? ["MediaPipe", "PP-HumanSeg"]
              : ["Pica"]
            : truth
              ? people
                ? ["General", "People"]
                : ["Browser"]
              : ["Browser", "Pica", "AI upscale"]) {
            const c = {
              ...defaults,
              boost: mode.endsWith("+") || boost,
              Portrait: { w, h },
              format: "PNG",
              engine: truth ? "Browser" : engine,
              subject: people ? engine : "General",
              removeBackground: !!truth,
            };
            let b;
            const times = [];
            for (let i = 0; i < (truth ? 1 : 4); i++) {
              const start = performance.now();
              b = window.alternative
                ? await window.alternative(file, w, h, engine)
                : await render(t, c, !!truth);
              times.push(performance.now() - start);
            }
            let reuse;
            if (truth && !window.alternative) {
              const start = performance.now();
              const repeated = await render(t, c);
              reuse = performance.now() - start;
              if (repeated !== b)
                throw Error("Unchanged export missed preview cache");
            }
            const d = pixels(draw(await createImageBitmap(b), w, h));
            let err = 0,
              hit = 0,
              union = 0,
              edge = 0,
              miss = 0,
              fp = 0,
              fn = 0;
            if (truth) {
              for (let y = 0; y < H; y++)
                for (let x = 0; x < W; x++) {
                  const i = 4 * (y * W + x);
                  if (gt[i] === 128) continue;
                  const fg = gt[i] > 128,
                    pred = d[i + 3] >= 128;
                  hit += +(fg && pred);
                  union += +(fg || pred);
                  fp += +(pred && !fg);
                  fn += +(!pred && fg);
                  if (
                    (x >= 5 && gt[i - 20] !== gt[i]) ||
                    (x < W - 5 && gt[i + 20] !== gt[i]) ||
                    (y >= 5 && gt[i - W * 20] !== gt[i]) ||
                    (y < H - 5 && gt[i + W * 20] !== gt[i])
                  ) {
                    edge++;
                    miss += +(pred !== fg);
                  }
                }
            } else {
              for (let y = 0; y < h; y++)
                for (let x = 0; x < w; x++)
                  for (let k = 0; k < 3; k++) {
                    const j = (y * w + x) * 4 + k,
                      i = mode === "half" ? (y * W + x) * 8 + k : j;
                    const target =
                      mode === "half"
                        ? (gt[i] +
                            gt[i + 4] +
                            gt[i + 4 * W] +
                            gt[i + 4 * W + 4]) /
                          4
                        : gt[i];
                    err += (d[j] - target) ** 2;
                  }
            }
            rows.push({
              name,
              mode,
              engine,
              ms: times.slice(-3).sort((a, b) => a - b)[
                Math.floor(Math.min(times.length, 3) / 2)
              ],
              first: times[0],
              bytes: b.size,
              ...(truth
                ? {
                    iou: (100 * hit) / union,
                    edgeError: (100 * miss) / edge,
                    reuse,
                    fp,
                    fn,
                  }
                : { psnr: 10 * Math.log10((255 ** 2 * 3 * w * h) / err) }),
            });
          }
        }
        return rows;
      },
      {
        name,
        boost: !!process.env.BOOST,
        people: !!process.env.PEOPLE_ONLY,
        modes: (
          process.env.MODES ||
          (alternatives ? "native,96px" : "native,96px,96px+,faded")
        ).split(","),
        src: read(cut ? fixtures + "data_GT-" + file : "src/" + name + ".jpg"),
        truth: cut ? read(fixtures + "seg_GT-" + name + ".bmp") : null,
      },
    );
    rows.push(...result);
    writeFileSync(
      fixtures + (process.argv[2] || "results") + ".json",
      JSON.stringify(rows, null, 2),
    );
  }
  console.log(browser.version(), rows.length);
} finally {
  await browser.close();
}
