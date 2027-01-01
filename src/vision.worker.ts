import * as ort from "onnxruntime-web/wasm";
import { inflateModel, unpack } from "./unpack";
import { clamp, dedupe, type Face } from "./crop";

let model: ort.InferenceSession;

async function init(parts: (string | Uint8Array)[]) {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmBinary = await inflateModel(parts[0]);
  model = await ort.InferenceSession.create(unpack(parts[1]), {
    executionProviders: ["wasm"],
  });
}
const surface = new OffscreenCanvas(1, 1);
const ctx = surface.getContext("2d", { willReadFrequently: true })!;
// YuNet expects BGR planes, with both image dimensions padded to strides of 32.
async function detect(bitmap: ImageBitmap, side: number) {
  const scale = side / Math.max(bitmap.width, bitmap.height);
  const w = Math.max(1, Math.round(bitmap.width * scale)),
    h = Math.max(1, Math.round(bitmap.height * scale));
  const W = Math.ceil(w / 32) * 32,
    H = Math.ceil(h / 32) * 32;
  surface.width = W;
  surface.height = H;
  ctx.imageSmoothingQuality = "medium";
  ctx.drawImage(bitmap, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, W, H).data;
  const n = W * H,
    input = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    input[i] = pixels[i * 4 + 2];
    input[n + i] = pixels[i * 4 + 1];
    input[2 * n + i] = pixels[i * 4];
  }
  const outputs = await model.run({
    input: new ort.Tensor("float32", input, [1, 3, H, W]),
  });
  const faces: Face[] = [];
  for (const stride of [8, 16, 32]) {
    const cls = outputs["cls_" + stride].data as Float32Array;
    const obj = outputs["obj_" + stride].data as Float32Array;
    const boxes = outputs["bbox_" + stride].data as Float32Array;
    const cols = W / stride;
    for (let i = 0; i < cls.length; i++) {
      const score = Math.sqrt(clamp(cls[i]) * clamp(obj[i]));
      if (score < 0.2) continue;
      const cx = ((i % cols) + boxes[4 * i]) * stride,
        cy = (Math.floor(i / cols) + boxes[4 * i + 1]) * stride;
      const rx = (Math.exp(boxes[4 * i + 2]) * stride) / 2,
        ry = (Math.exp(boxes[4 * i + 3]) * stride) / 2;
      const x = clamp((cx - rx) / w),
        y = clamp((cy - ry) / h);
      const fw = clamp((cx + rx) / w) - x,
        fh = clamp((cy + ry) / h) - y;
      if (fw > 0 && fh > 0) faces.push({ x, y, w: fw, h: fh, score });
    }
  }
  return dedupe(faces);
}
self.onmessage = async ({ data }) => {
  const bitmap: ImageBitmap | undefined = data.bitmap;
  try {
    if (!bitmap) {
      await init(data.parts);
      self.postMessage({ ready: true });
      return;
    }
    const max = Math.max(bitmap.width, bitmap.height);
    const side =
      data.range === "Close-up" ? 320 : data.range === "Group" ? 960 : 576;
    let faces = data.scanFaces
      ? await detect(bitmap, Math.min(side, Math.max(320, max)))
      : [];
    // Recheck at a different scale to catch faces too large or small for the first pass.
    if (
      data.scanFaces &&
      (data.deep ||
        data.range === "Group" ||
        (data.range === "Auto" &&
          faces.some((f) => f.score >= 0.25 && f.score < 0.65) &&
          max >= 700))
    ) {
      const extra = data.deep || data.range === "Group" ? 512 : 864;
      faces = dedupe([...faces, ...(await detect(bitmap, extra))]);
    }
    const scale = Math.min(1, (data.compact ? 480 : 640) / max);
    surface.width = Math.max(1, Math.round(bitmap.width * scale));
    surface.height = Math.max(1, Math.round(bitmap.height * scale));
    ctx.imageSmoothingQuality = "medium";
    ctx.drawImage(bitmap, 0, 0, surface.width, surface.height);
    bitmap.close();
    const thumb = await surface.convertToBlob({
      type: "image/jpeg",
      quality: data.compact ? 0.77 : 0.84,
    });
    self.postMessage({ faces, thumb });
  } catch (e) {
    self.postMessage({ error: String(e) });
  } finally {
    bitmap?.close();
  }
};
