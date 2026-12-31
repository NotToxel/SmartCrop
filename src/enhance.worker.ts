import * as ort from "onnxruntime-web/wasm";
import { gunzipSync } from "fflate";
const unpack = (s: string) =>
  gunzipSync(Uint8Array.from(atob(s), (x) => x.charCodeAt(0)));
const models = new Map<string, ort.InferenceSession>();
async function infer(
  key: string,
  bytes: string,
  input: Float32Array,
  channels: number,
  side: number,
) {
  let session = models.get(key);
  if (!session) {
    session = await ort.InferenceSession.create(unpack(bytes), {
      executionProviders: ["wasm"],
    });
    models.set(key, session);
  }
  const name = session.outputNames[0];
  const outputs = await session.run(
    {
      [session.inputNames[0]]: new ort.Tensor("float32", input, [
        1,
        channels,
        side,
        side,
      ]),
    },
    [name],
  );
  return outputs[name].data as Float32Array;
}
function surface(w: number, h: number) {
  const ctx = new OffscreenCanvas(w, h).getContext("2d", {
    willReadFrequently: true,
  })!;
  ctx.imageSmoothingQuality = "high";
  return ctx;
}
async function mask(
  source: ImageBitmap,
  bytes: string,
  boost: boolean,
  people: boolean,
) {
  const side = people ? 256 : 320,
    n = side * side,
    ctx = surface(side, side);
  // A light sharpening pass on tiny inputs affects the mask only.
  if (boost && Math.max(source.width, source.height) < 160) {
    const small = surface(source.width, source.height);
    small.drawImage(source, 0, 0);
    const original = small.getImageData(0, 0, source.width, source.height);
    const copy = original.data.slice(),
      stride = source.width * 4;
    for (let y = 1; y < source.height - 1; y++)
      for (let x = 1; x < source.width - 1; x++)
        for (let k = 0; k < 3; k++) {
          const i = y * stride + x * 4 + k;
          original.data[i] +=
            0.25 *
            (4 * copy[i] -
              copy[i - stride] -
              copy[i + stride] -
              copy[i - 4] -
              copy[i + 4]);
        }
    small.putImageData(original, 0, 0);
    ctx.drawImage(small.canvas, 0, 0, side, side);
  } else ctx.drawImage(source, 0, 0, side, side);
  const pixels = ctx.getImageData(0, 0, side, side),
    input = new Float32Array(n * 3);
  const mean = [0.485, 0.456, 0.406],
    std = [0.229, 0.224, 0.225];
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++)
      input[k * n + i] = people
        ? pixels.data[4 * i + k] / 255
        : (pixels.data[4 * i + k] / 255 - mean[k]) / std[k];
  const scores = await infer(people ? "people" : "mask", bytes, input, 3, side);
  let low = 1,
    high = 0;
  if (people) {
    low = 0;
    high = 1;
  } else
    for (const x of scores) {
      low = Math.min(low, x);
      high = Math.max(high, x);
    }
  if (high - low < 1e-6) throw Error("No distinct subject found");
  for (let i = 0; i < n; i++)
    pixels.data[i * 4 + 3] = (255 * (scores[i] - low)) / (high - low);
  ctx.putImageData(pixels, 0, 0);
  return ctx.canvas;
}
const luma = (data: Uint8ClampedArray, i: number) =>
  0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
async function upscale(
  source: ImageBitmap,
  bytes: string,
  out: OffscreenCanvasRenderingContext2D,
) {
  // The network predicts 3x luminance. Keep interpolated chroma and alpha.
  const side = 224,
    pad = 8,
    step = side - 2 * pad,
    large = side * 3;
  const tile = surface(side, side),
    rgb = surface(large, large),
    input = new Float32Array(side * side);
  const sx = out.canvas.width / source.width,
    sy = out.canvas.height / source.height;
  for (let y = 0; y < source.height; y += step)
    for (let x = 0; x < source.width; x += step) {
      tile.clearRect(0, 0, side, side);
      tile.drawImage(source, pad - x, pad - y);
      const pixels = tile.getImageData(0, 0, side, side);
      // Replicate the outermost pixels into the halo.
      for (let j = 0; j < side; j++)
        for (let i = 0; i < side; i++) {
          const u = Math.min(source.width - 1 - x + pad, Math.max(pad - x, i)),
            v = Math.min(source.height - 1 - y + pad, Math.max(pad - y, j));
          const index = (v * side + u) * 4;
          if (u !== i || v !== j)
            pixels.data.copyWithin((j * side + i) * 4, index, index + 4);
          input[j * side + i] = luma(pixels.data, index) / 255;
        }
      tile.putImageData(pixels, 0, 0);
      const values = await infer("upscale", bytes, input, 1, side);
      rgb.clearRect(0, 0, large, large);
      rgb.drawImage(tile.canvas, 0, 0, large, large);
      const image = rgb.getImageData(0, 0, large, large);
      for (let i = 0; i < values.length; i++) {
        const delta = 255 * values[i] - luma(image.data, i * 4);
        for (let k = 0; k < 3; k++) image.data[i * 4 + k] += delta;
      }
      rgb.putImageData(image, 0, 0);
      // Clip at integer output boundaries while preserving continuous sampling.
      out.save();
      out.beginPath();
      out.rect(
        Math.round(x * sx),
        Math.round(y * sy),
        Math.round((x + step) * sx) - Math.round(x * sx),
        Math.round((y + step) * sy) - Math.round(y * sy),
      );
      out.clip();
      out.drawImage(
        rgb.canvas,
        (x - pad) * sx,
        (y - pad) * sy,
        side * sx,
        side * sy,
      );
      out.restore();
    }
}
let weights: string[];
self.onmessage = async ({ data }) => {
  const { source, w, h, wasm, cut, up } = data;
  try {
    if (wasm) {
      weights = data.weights;
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmBinary = unpack(wasm);
    }
    const out = surface(w, h);
    if (up) await upscale(source, weights[1], out);
    else out.drawImage(source, 0, 0, w, h);
    if (cut) {
      const alpha = await mask(
        data.maskInput ?? source,
        weights[data.people ? 2 : 0],
        data.boost,
        data.people,
      );
      out.globalCompositeOperation = "destination-in";
      out.drawImage(alpha, 0, 0, w, h);
    }
    const bitmap = out.canvas.transferToImageBitmap();
    (self as unknown as Worker).postMessage({ bitmap }, [bitmap]);
  } catch (e) {
    self.postMessage({ error: String(e) });
  } finally {
    source.close();
    data.maskInput?.close();
  }
};
