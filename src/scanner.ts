import { scanLanes, scanQueue } from "./scanLanes";
import VisionWorker from "./vision.worker?worker&inline";
import { model, ComponentError } from "./models";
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
  return { ...schedule, failures: 0, stopped: false };
}
const pool: { worker: Worker; ready?: Promise<Result> }[] = [];
const interrupts = new Map<Worker, () => void>();
export function cancelScan() {
  for (const stop of interrupts.values()) stop();
  releaseExtraWorkers(true);
}
function request(
  worker: Worker,
  data: Record<string, unknown>,
  transfer: Transferable[] = [],
): Promise<Result> {
  return new Promise((resolve, reject) => {
    const clear = () => {
      clearTimeout(timer);
      interrupts.delete(worker);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
    };
    const fail = (message: string) => {
      clear();
      reject(Error(message));
    };
    const timer = setTimeout(() => fail("Face detector timed out"), 45000);
    interrupts.set(worker, () => fail("Scan canceled"));
    worker.onerror = (e) => {
      e.preventDefault();
      fail(e.message);
    };
    worker.onmessageerror = () => fail("Could not read scanner response");
    worker.onmessage = (e) => {
      clear();
      if (e.data.error) reject(Error(e.data.error));
      else resolve(e.data);
    };
    try {
      worker.postMessage(data, transfer);
    } catch (e) {
      clear();
      reject(e);
    }
  });
}
async function detector(index: number, enabled: boolean) {
  const slot = (pool[index] ??= { worker: new VisionWorker() });
  if (enabled)
    slot.ready ??= new Promise<Result>((resolve, reject) => {
      interrupts.set(slot.worker, () => reject(Error("Scan canceled")));
      Promise.all([model(0), model(1)])
        .then((parts) => {
          if (pool[index] !== slot) throw Error("Scan canceled");
          return request(slot.worker, { parts });
        })
        .then(resolve, reject);
    });
  try {
    await slot.ready;
    return slot.worker;
  } catch (e) {
    interrupts.delete(slot.worker);
    slot.worker.terminate();
    if (pool[index] === slot) delete pool[index];
    throw e;
  }
}
export function releaseExtraWorkers(all = false) {
  for (const slot of pool.splice(all ? 0 : 1))
    if (slot) {
      interrupts.get(slot.worker)?.();
      slot.worker.terminate();
    }
}
// When workers are blocked, avoid retaining a full-resolution image in
// every thumbnail slot. The source File stays untouched for export.
async function fallbackThumb(bitmap: ImageBitmap, compact: boolean) {
  const canvas = document.createElement("canvas");
  const scale = Math.min(
    1,
    (compact ? 480 : 640) / Math.max(bitmap.width, bitmap.height),
  );
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  try {
    canvas
      .getContext("2d")!
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", compact ? 0.77 : 0.84),
    );
  } finally {
    canvas.width = 1;
  }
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
  let initializing = false;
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
    if (schedule.stopped) return p;
    // Avoid repeating a failed worker initialization for every remaining
    // file. Retry all starts a fresh schedule.
    if (schedule.failures >= 2) throw Error("Scanner unavailable");
    initializing = true;
    const worker = await detector(index, c.scanFaces);
    initializing = false;
    if (schedule.stopped) return p;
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
    schedule.failures = 0;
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
    if (schedule.stopped) return p;
    if (schedule.failures < 2) console.warn(e);
    if (w && h && index !== undefined) {
      if (e instanceof ComponentError) schedule.failures = 2;
      if (initializing || (e as Error).message === "Face detector timed out")
        schedule.failures++;
      pool[index]?.worker.terminate();
      delete pool[index];
      const thumb = bitmap?.width
        ? await fallbackThumb(bitmap, compact).catch(() => null)
        : null;
      // Keep manual cropping available if inference failed.
      return {
        ...p,
        w,
        h,
        converted,
        src: URL.createObjectURL(
          thumb ?? (converted ? (await convert(p.file, false)).blob : p.file),
        ),
        error: undefined,
        scannedRange: undefined,
        warning:
          e instanceof ComponentError
            ? e.message
            : c.scanFaces
              ? "Face detection failed. Review manually or retry."
              : thumb
                ? undefined
                : "Thumbnail unavailable. Using the original image for preview.",
      };
    }
    return {
      ...p,
      error:
        e instanceof ComponentError
          ? e.message
          : "Couldn’t open or convert this image. It may be damaged, too large, or use an unsupported codec.",
    };
  } finally {
    bitmap?.close();
    if (index !== undefined) schedule.release(index);
  }
}
