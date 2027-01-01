import { exportCapacity, exportLimit } from "./exportLanes";
import { retain } from "./metadata";
import ExportWorker from "./export.worker?worker&inline";
import {
  dimensions,
  formatFor,
  outputSettings,
  type Config,
  type Crop,
} from "./crop";
import { browserJpegs, type JpegJob } from "./browserJpeg";

export function region(t: Crop, c: Config) {
  const { file, converted, w, h } = t.photo;
  if (
    converted ||
    file.type !== "image/jpeg" ||
    w * h > 32_000_000 ||
    c.engine !== "Browser" ||
    c.removeBackground ||
    formatFor(c, file.name) !== "JPEG" ||
    typeof OffscreenCanvas === "undefined" ||
    typeof createImageBitmap === "undefined"
  )
    return;
  const size = dimensions(t, c);
  if (size.w * size.h > 5_000_000 || size.w > 16384 || size.h > 16384) return;
  return { x: t.x, y: t.y, w: t.w, h: t.h, width: size.w, height: size.h };
}

class Lane {
  private worker?: Worker;
  private finish?: (value: Blob[] | null) => void;
  private disabled = false;
  close() {
    this.disabled = true;
    this.worker?.terminate();
    this.finish?.(null);
  }
  run(job: JpegJob, style?: Config): Promise<Blob[] | null> {
    if (this.disabled) return Promise.resolve(null);
    return new Promise((resolve) => {
      const fail = () => this.close();
      const timer = setTimeout(fail, 30000);
      this.finish = (value) => {
        clearTimeout(timer);
        this.finish = undefined;
        resolve(value);
      };
      try {
        const first = !this.worker;
        const worker = (this.worker ??= new ExportWorker());
        worker.onerror = (e) => {
          e.preventDefault();
          fail();
        };
        worker.onmessageerror = fail;
        worker.onmessage = ({ data }) => this.finish?.(data);
        worker.postMessage(first && style ? { ...job, style } : job);
      } catch {
        fail();
      }
    });
  }
}

// Read ahead only a few photos. The writer consumes entries in original order,
// even when later workers finish first. No full-resolution image crosses threads.
export function exportPool(
  tasks: Crop[],
  c: Config,
  cached: (t: Crop) => boolean,
  ceiling = 6,
) {
  const memory =
    (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 0;
  const cores = navigator.hardwareConcurrency || 2;
  const largest = tasks.reduce((max, { photo }) => {
    const pixels = photo.w * photo.h;
    return pixels <= 32_000_000 ? Math.max(max, pixels) : max;
  }, 0);
  const count = Math.min(
    ceiling,
    exportLimit(
      cores,
      memory,
      matchMedia("(pointer: coarse)").matches,
      largest,
    ),
  );
  const capacity = exportCapacity(count);
  // Send settings once per worker. A removed background may leave a second,
  // full-size original logo in the editor that is never needed for drawing.
  const style =
    c.border || c.watermark
      ? {
          ...c,
          originalLogo: "",
          logo: c.watermark && c.markType === "Image" ? c.logo : "",
        }
      : undefined;
  const lanes = Array.from({ length: count }, () => new Lane());
  let cursor = 0;
  let closed = false;
  const ready = new Map<
    number,
    { lane: Lane; job: JpegJob; result: Promise<Blob[] | null> }
  >();
  function add(lane: Lane) {
    while (cursor < tasks.length) {
      const index = cursor++;
      const first = tasks[index],
        next = tasks[cursor];
      const pair = next?.photo === first.photo;
      if (pair) cursor++;
      const cfg = outputSettings(c, first.photo.effects);
      const a = region(first, cfg);
      const b = pair ? region(next, cfg) : undefined;
      // Leave mixed or cached pairs together on the normal render path.
      if (!a || (pair && !b) || cached(first) || (pair && cached(next)))
        continue;
      const job = {
        file: first.photo.file,
        regions: b ? [a, b] : [a],
        quality: c.quality / 100,
      };
      ready.set(index, { lane, job, result: lane.run(job, style) });
      break;
    }
  }
  const idle = lanes.slice();
  function refill() {
    while (cursor < tasks.length && ready.size < capacity.target && idle.length)
      add(idle.pop()!);
  }
  refill();
  let last = performance.now();
  const timer =
    ready.size && count > 1
      ? window.setInterval(() => {
          const now = performance.now();
          if (!document.hidden) capacity.tick(now - last);
          last = now;
        }, 100)
      : undefined;
  return {
    async take(i: number) {
      const item = ready.get(i);
      if (!item) return null;
      const { job, lane, result } = item;
      const processed = await result;
      if (closed) return null;
      const blobs =
        processed ?? (await browserJpegs(job, style).catch(() => null));
      if (closed) return null;
      ready.delete(i);
      if (!processed) capacity.failure();
      if (processed || (!ready.size && !idle.length)) idle.push(lane);
      refill();
      if (blobs && c.metadata) {
        for (const [j, r] of job.regions.entries())
          blobs[j] = await retain(job.file, blobs[j], r.width, r.height);
      }
      return blobs;
    },
    close() {
      if (closed) return;
      closed = true;
      window.clearInterval(timer);
      lanes.forEach((lane) => lane.close());
      ready.clear();
    },
  };
}
