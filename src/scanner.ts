import VisionWorker from "./vision.worker?worker&inline";
import parts from "virtual:vision";
import { convert } from "./convert";
import type { Config, Face, Photo } from "./crop";

type Result = { thumb: Blob; faces: Face[] };
import { scanLanes } from "./scanLanes";
export function concurrency(photos: Photo[]) {
  const memory = (navigator as Navigator & { deviceMemory?: number })
    .deviceMemory;
  return scanLanes(
    photos,
    navigator.hardwareConcurrency || 4,
    memory,
    matchMedia("(pointer: coarse)").matches,
  );
}
const pool: { worker: Worker; ready: Promise<Result> }[] = [];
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
export async function detector(index = 0) {
  if (!pool[index]) {
    const worker = new VisionWorker();
    pool[index] = {
      worker,
      ready: request(worker, { parts: parts.slice(0, 2) }),
    };
  }
  const slot = pool[index];
  try {
    await slot.ready;
    return slot.worker;
  } catch (e) {
    slot.worker.terminate();
    delete pool[index];
    throw e;
  }
}
export function releaseExtraWorkers() {
  for (const slot of pool.splice(1)) slot?.worker.terminate();
}
export async function scan(
  p: Photo,
  c: Config,
  deep: boolean,
  index: number,
  compact = false,
): Promise<Photo> {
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
    const worker = await detector(index);
    const result = await request(
      worker,
      { range: deep ? "Group" : c.range, deep, bitmap, compact },
      [bitmap],
    );
    return {
      ...p,
      w,
      h,
      converted,
      src: URL.createObjectURL(result.thumb),
      faces: result.faces,
      ignored: undefined,
      error: undefined,
      warning: undefined,
    };
  } catch (e) {
    console.warn(e);
    if (w && h) {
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
        warning: "Face detection failed. Review manually or retry.",
      };
    }
    return {
      ...p,
      error:
        "Couldn’t open or convert this image. It may be damaged, too large, or use an unsupported codec.",
    };
  } finally {
    bitmap?.close();
  }
}
