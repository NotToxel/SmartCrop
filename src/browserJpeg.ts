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

export async function browserJpegs({ file, regions, quality }: JpegJob) {
  const source = await createImageBitmap(file);
  const results: Blob[] = [];
  try {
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
    source.close();
  }
}
