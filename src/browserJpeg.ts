import { decorate } from "./watermark";
import type { Config } from "./crop";
// The preview and worker use the same decode, coordinates and smoothing.
export type Region = {
  x: number;
  y: number;
  w: number;
  h: number;
  width: number;
  height: number;
};
export type JpegJob = { file: File; regions: Region[]; quality: number };

// Small exports and simultaneous preview panes may request the two sizes
// separately. Keep the shared source alive only while callers are drawing.
const active = new WeakMap<
  File,
  { image: Promise<ImageBitmap>; users: number }
>();
export async function browserJpegs(
  { file, regions, quality }: JpegJob,
  style?: Config,
) {
  let entry = active.get(file);
  if (!entry) {
    entry = { image: createImageBitmap(file), users: 0 };
    active.set(file, entry);
  }
  entry.users++;
  let source: ImageBitmap | undefined;
  const results: Blob[] = [];
  try {
    source = await entry.image;
    for (const r of regions) {
      const surface = new OffscreenCanvas(r.width, r.height);
      try {
        const ctx = surface.getContext("2d", { willReadFrequently: true })!;
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, r.width, r.height);
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(
          source,
          r.x * source.width,
          r.y * source.height,
          r.w * source.width,
          r.h * source.height,
          0,
          0,
          r.width,
          r.height,
        );
        if (style) await decorate(ctx, style);
        const result = await surface.convertToBlob({
          type: "image/jpeg",
          quality,
        });
        if (result.type !== "image/jpeg")
          throw Error("JPEG encoding unavailable");
        results.push(result);
      } finally {
        surface.width = 1;
      }
    }
    return results;
  } finally {
    if (--entry.users === 0) {
      active.delete(file);
      source?.close();
    }
  }
}
