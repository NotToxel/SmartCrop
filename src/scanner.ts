import { scanLanes, scanQueue } from "./scanLanes";
import VisionWorker from "./vision.worker?worker&inline";
import parts from "virtual:vision";
import { convert } from "./convert";
import type { Config, Face, Photo } from "./crop";

type Result = { thumb: Blob; faces: Face[] };

export function scanSchedule(photos: Photo[], scanFaces: boolean) {
  const memory = (navigator as Navigator & { deviceMemory?: number })
    .deviceMemory;
  const n = scanLanes(
    photos,
    navigator.hardwareConcurrency || 4,
    memory,
    matchMedia("(pointer: coarse)").matches,
  );
  const schedule = scanQueue(n, memory);
  // Start the model during the first decodes. Failed initialization is
  // retried by scan(), which still provides a manual preview on failure.
  if (scanFaces && n > 4) {
    for (let i = 0; i < schedule.initial; i++)
      void detector(i, true).catch(() => {});
  }
  return schedule;
}
const pool: { worker: Worker; ready?: Promise<Result> }[] = [];
function request(
  worker: Worker,
  data: Record<string, unknown>,
  transfer: Transferable[] = [],
): Promise<Result> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      worker.terminate();
      reject(Error("Face detector timed out"));
    }, 45000);
    worker.onerror = (e) => {
      clearTimeout(timer);
      reject(Error(e.message));
    };
    worker.onmessage = (e) => {
      clearTimeout(timer);
      if (e.data.error) reject(Error(e.data.error));
      else resolve(e.data);
    };
    worker.postMessage(data, transfer);
  });
}
async function detector(index: number, enabled: boolean) {
  const slot = (pool[index] ??= { worker: new VisionWorker() });
  if (enabled)
    slot.ready ??= request(slot.worker, { parts: parts.slice(0, 2) });
  try {
    await slot.ready;
    return slot.worker;
  } catch (e) {
    slot.worker.terminate();
    if (pool[index] === slot) delete pool[index];
    throw e;
  }
}
export function releaseExtraWorkers(all = false) {
  for (const slot of pool.splice(all ? 0 : 1)) slot?.worker.terminate();
}
export async function scan(
  p: Photo,
  c: Config,
  deep: boolean,
  schedule: ReturnType<typeof scanSchedule>,
  compact = false,
): Promise<Photo> {
  let index: number | undefined;
  let bitmap: ImageBitmap | undefined;
  let converted = false,
    w = 0,
    h = 0;
  try {
    try {
      bitmap = await createImageBitmap(p.file);
      w = bitmap.width;
      h = bitmap.height;
    } catch {
      const result = await convert(p.file, true);
      converted = true;
      bitmap = result.bitmap;
      w = result.w;
      h = result.h;
    }
    index = await schedule.acquire(w * h);
    const worker = await detector(index, c.scanFaces);
    const result = await request(
      worker,
      {
        range: deep ? "Group" : c.range,
        deep,
        bitmap,
        compact,
        scanFaces: c.scanFaces,
      },
      [bitmap],
    );
    return {
      ...p,
      w,
      h,
      converted,
      src: URL.createObjectURL(result.thumb),
      faces: result.faces,
      scannedRange: c.scanFaces ? c.range : undefined,
      ignored: undefined,
      error: undefined,
      warning: undefined,
    };
  } catch (e) {
    console.warn(e);
    if (w && h && index !== undefined) {
      pool[index]?.worker.terminate();
      delete pool[index];
      // Keep manual cropping available if inference failed.
      return {
        ...p,
        w,
        h,
        converted,
        src: URL.createObjectURL(
          converted ? (await convert(p.file, false)).blob : p.file,
        ),
        warning: c.scanFaces
          ? "Face detection failed. Review manually or retry."
          : "Thumbnail unavailable. Using the original image for preview.",
      };
    }
    return {
      ...p,
      error:
        "Couldn’t open or convert this image. It may be damaged, too large, or use an unsupported codec.",
    };
  } finally {
    bitmap?.close();
    if (index !== undefined) schedule.release(index);
  }
}
