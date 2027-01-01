import { recovery } from "./recovery";
import { ZipWriter, BlobReader } from "@zip.js/zip.js/lib/zip-core-native.js";
import { device } from "./device";
import { browserJpegs } from "./browserJpeg";
import { exportPool, region } from "./exportPool";
import JpegWorker from "./jpeg.worker?worker&inline";
import { retain } from "./metadata";
import pica from "pica";
import { dimensions, outputLimit, outputSettings, exportIssue } from "./crop";
let resizer: ReturnType<typeof pica> | undefined;
import { enhance } from "./enhance";
import { decorate } from "./watermark";
import { convert } from "./convert";
import { Zip, ZipPassThrough } from "fflate";
import {
  filename,
  formatFor,
  uniqueName,
  type Photo,
  type Config,
  type Crop,
} from "./crop";
function canvas(w: number, h: number) {
  const el = document.createElement("canvas");
  el.width = Math.max(1, Math.round(w));
  el.height = Math.max(1, Math.round(h));
  const ctx = el.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  return ctx;
}
function blob(c: HTMLCanvasElement, mime: string, q: number) {
  return new Promise<Blob>((resolve, reject) =>
    c.toBlob(
      (b) => (b ? resolve(b) : reject(Error("Could not encode this image"))),
      mime,
      q,
    ),
  );
}
export function photo(file: File): Photo {
  return {
    file,
    id: JSON.stringify([file.name, file.size, file.lastModified]),
    w: 1,
    h: 1,
    faces: [],
    src: "",
    manual: {},
    keep: {},
  };
}
// Keep just one converted full-resolution source for consecutive outputs.
let last: { file: File; source: Promise<Blob> } | undefined;
function original(photo: Photo) {
  if (!photo.converted) return photo.file;
  if (last?.file !== photo.file)
    last = {
      file: photo.file,
      source: convert(photo.file, false)
        .then((result) => result.blob)
        .catch((e) => {
          last = undefined;
          throw e;
        }),
    };
  return last.source;
}
// A small recent history avoids re-encoding when stepping back and forth.
// Compare the exact crop, settings and source so downloads never reuse stale pixels.
type Preview = {
  file: File;
  key: Crop["key"];
  c: Config;
  effects: Photo["effects"];
  geometry: string;
  size: number;
  result: Promise<Blob>;
};
const history: Preview[] = [];
export function forgetPreviews(file?: File) {
  for (let i = history.length - 1; i >= 0; i--)
    if (!file || history[i].file === file) history.splice(i, 1);
  if (!file || last?.file === file) last = undefined;
}
function geometryOf(t: Crop, c: Config) {
  const { w, h } = dimensions(t, c);
  return [t.x, t.y, t.w, t.h, w, h].join("/");
}
function previewIndex(t: Crop, c: Config) {
  if (!history.length) return -1;
  const { file, effects } = t.photo;
  const geometry = geometryOf(t, c);
  return history.findIndex(
    (v) =>
      v.file === file &&
      v.c === c &&
      v.key === t.key &&
      v.effects === effects &&
      v.geometry === geometry,
  );
}
export function render(
  t: Crop,
  c: Config,
  preview = false,
  encoder?: JpegEncoder,
  signal?: AbortSignal,
) {
  const index = previewIndex(t, c);
  const { file, effects } = t.photo;
  if (index >= 0) {
    const [hit] = history.splice(index, 1);
    history.push(hit);
    return hit.result;
  }
  const result = encode(t, outputSettings(c, effects), encoder, signal);
  if (preview) {
    const entry = {
      file,
      key: t.key,
      c,
      effects,
      geometry: geometryOf(t, c),
      result,
      size: 0,
    };
    history.push(entry);
    if (history.length > (device.limited ? 6 : 24)) history.shift();
    result.then(
      (blob) => {
        entry.size = blob.size;
        let bytes = history.reduce((n, v) => n + v.size, 0);
        while (bytes > (device.limited ? 8 : 32) * 1024 * 1024)
          bytes -= history.shift()!.size;
      },
      () => {
        const i = history.indexOf(entry);
        if (i >= 0) history.splice(i, 1);
      },
    );
  }
  return result;
}
const decoding = new WeakMap<File, Promise<HTMLImageElement>>();
function decode(photo: Photo) {
  const cached = decoding.get(photo.file);
  if (cached) return cached;
  const next = (async () => {
    const img = new Image();
    img.src = URL.createObjectURL(await original(photo));
    try {
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(img.src);
    }
  })().finally(() => decoding.delete(photo.file));
  decoding.set(photo.file, next);
  return next;
}
export const measurements = new WeakMap<
  Blob,
  { engine: string; ms: number; metadata: boolean }
>();
// Keep drawing identical to Preview output. Transfer only the completed
// canvas to the encoder, with a fresh reply port for each concurrent crop.
class JpegEncoder {
  private worker?: Worker;
  private disabled =
    typeof OffscreenCanvas === "undefined" ||
    typeof createImageBitmap === "undefined";
  close() {
    this.disabled = true;
    this.worker?.terminate();
  }
  async run(canvas: HTMLCanvasElement, quality: number) {
    if (this.disabled || canvas.width * canvas.height > 5_000_000) return;
    let image: ImageBitmap | undefined;
    const { port1, port2 } = new MessageChannel();
    try {
      const worker = (this.worker ??= new JpegWorker());
      image = await createImageBitmap(canvas);
      if (this.disabled) return;
      const result = await new Promise<Blob | null>((resolve, reject) => {
        const fail = () => {
          done();
          reject(Error("JPEG worker unavailable"));
        };
        const timer = setTimeout(fail, 30000);
        worker.addEventListener("error", fail);
        const done = () => {
          clearTimeout(timer);
          worker.removeEventListener("error", fail);
        };
        port1.onmessage = (e) => {
          done();
          resolve(e.data);
        };
        try {
          worker.postMessage({ image, quality }, [image!, port2]);
        } catch (e) {
          done();
          reject(e);
        }
        port1.onmessageerror = fail;
      });
      if (result?.type === "image/jpeg") return result;
    } catch {
      // Older browsers can expose OffscreenCanvas without bitmaprenderer.
    } finally {
      image?.close();
      port1.close();
      port2.close();
    }
    this.disabled = true;
  }
}
async function encode(
  t: Crop,
  c: Config,
  encoder?: JpegEncoder,
  signal?: AbortSignal,
) {
  const start = performance.now();
  const area = region(t, c);
  if (area) {
    const simple = await browserJpegs(
      {
        file: t.photo.file,
        regions: [area],
        quality: c.quality / 100,
      },
      c.watermark || c.border ? c : undefined,
    ).catch(() => null);
    if (simple) {
      const encoded = simple[0];
      const result = c.metadata
        ? await retain(t.photo.file, encoded, area.width, area.height)
        : encoded;
      measurements.set(result, {
        metadata: result !== encoded,
        engine: c.engine,
        ms: performance.now() - start,
      });
      return result;
    }
  }
  const { w, h } = dimensions(t, c);
  if (outputLimit(w, h))
    throw Error(
      "Output exceeds 64 megapixels or 16,384 px per side. Choose a smaller resolution.",
    );
  signal?.throwIfAborted();
  const img = await decode(t.photo);
  signal?.throwIfAborted();
  const ctx = canvas(w, h);
  try {
    const format = formatFor(c, t.photo.file.name);
    if (format === "JPEG") {
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, w, h);
    }
    const crop: [number, number, number, number] = [
      t.x * img.naturalWidth,
      t.y * img.naturalHeight,
      t.w * img.naturalWidth,
      t.h * img.naturalHeight,
    ];
    const sw = Math.max(1, Math.round(crop[2])),
      sh = Math.max(1, Math.round(crop[3]));
    const up = c.engine === "AI upscale" && (w > sw || h > sh);
    const usePica = c.engine === "Pica" && !up;
    if (!usePica && !up && !c.removeBackground)
      ctx.drawImage(img, ...crop, 0, 0, w, h);
    else {
      const source = canvas(sw, sh);
      source.drawImage(img, ...crop, 0, 0, sw, sh);
      let bitmap: ImageBitmap, maskInput: ImageBitmap | undefined;
      if (usePica) {
        const resized = canvas(w, h);
        resizer ??= pica();
        await resizer.resize(source.canvas, resized.canvas, {
          filter: "mks2013",
          alpha: true,
        });
        bitmap = await createImageBitmap(resized.canvas);
        resized.canvas.width = 1;
        if (c.removeBackground)
          maskInput = await createImageBitmap(source.canvas);
      } else bitmap = await createImageBitmap(source.canvas);
      source.canvas.width = 1;
      if (up || c.removeBackground)
        bitmap = await enhance(
          bitmap,
          w,
          h,
          up,
          c.removeBackground,
          c.boost,
          c.subject === "People",
          maskInput,
          signal,
        );
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
    }
    await decorate(ctx, c);
    const encoded =
      (format === "JPEG"
        ? await encoder?.run(ctx.canvas, c.quality / 100)
        : undefined) ??
      (await blob(
        ctx.canvas,
        "image/" + format.toLowerCase(),
        c.quality / 100,
      ));
    const result = c.metadata
      ? await retain(t.photo.file, encoded, w, h)
      : encoded;
    measurements.set(result, {
      metadata: result !== encoded,
      engine: c.engine === "AI upscale" && !up ? "Browser" : c.engine,
      ms: performance.now() - start,
    });
    return result;
  } finally {
    ctx.canvas.width = 1;
  }
}
function download(b: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
// A preview can still own a render when the user starts an export.
// Let cancellation leave that shared job alone and release the export UI.
function waitForRender<T>(job: Promise<T>, signal: AbortSignal) {
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    if (signal.aborted) abort();
    else signal.addEventListener("abort", abort, { once: true });
    job
      .then(resolve, reject)
      .finally(() => signal.removeEventListener("abort", abort));
  });
}
export async function save(
  tasks: Crop[],
  c: Config,
  mode: string,
  progress: (i: number, bytes: number) => boolean,
  signal: AbortSignal,
  resume = false,
) {
  const problem = exportIssue(tasks, c);
  if (problem) throw Error(problem);
  const destination: FileSystemFileHandle | undefined =
    mode === "Disk"
      ? await (window as any).showSaveFilePicker({
          suggestedName: "SmartCrop.zip",
          types: [
            {
              description: "ZIP archive",
              accept: { "application/zip": [".zip"] },
            },
          ],
        })
      : undefined;
  const root: FileSystemDirectoryHandle | undefined =
    mode === "Folder"
      ? await (window as any).showDirectoryPicker({ mode: "readwrite" })
      : undefined;
  if (signal.aborted) return null;
  const used = new Map<string, number>();
  const folders = new Map<string, FileSystemDirectoryHandle>();
  if (mode === "ZIP" && tasks.length >= 65535)
    throw Error(
      "A ZIP supports up to 65,534 crops. Select fewer photos or use Save to folder.",
    );
  // Hand each encoded crop to the browser as a Blob. Avoid a second batch-sized byte array.
  const chunks: Blob[] = [];
  let size = 0,
    bytes = 0;
  const archive = new Zip((error, data) => {
    if (error) throw error;
    size += data.length;
    if (size >= 0xffffffff)
      throw Error(
        "ZIP exceeds 4 GB. Use Save to folder or select fewer photos.",
      );
    // Blob snapshots the bytes. Avoid an additional JS copy of every JPEG.
    chunks.push(
      new Blob([
        data.buffer instanceof ArrayBuffer
          ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
          : new Uint8Array(data),
      ]),
    );
  });
  // Pair adjacent sizes so both use the same in-flight source decode. Keep
  // writes sequential and restrict the extra canvas to modest browser resizes.
  const pixels = (t: Crop) => {
    const { w, h } = dimensions(t, c);
    return w * h;
  };
  const journal =
    root && crypto.subtle ? await recovery(tasks, c, resume) : undefined;
  const start = journal?.count ?? 0;
  for (let i = 0; i < start; i++) {
    if (!progress(i, bytes)) return null;
    const folder = tasks[i].key.toLowerCase();
    const dir = folders.get(folder) ?? (await root!.getDirectoryHandle(folder));
    folders.set(folder, dir);
    bytes += await journal!.verify(i, dir, used);
  }
  if (signal.aborted) return null;
  const pool =
    tasks.length - start >= 20
      ? exportPool(
          tasks.slice(start),
          c,
          (t) => previewIndex(t, c) >= 0,
          mode === "Files" ? 2 : undefined,
        )
      : undefined;
  if (pool) signal.addEventListener("abort", pool.close, { once: true });
  const encoder = tasks.length >= 20 ? new JpegEncoder() : undefined;
  let disk: FileSystemWritableFileStream | undefined;
  try {
    disk = await destination?.createWritable();
    // Keep only the central directory and the current encoded crop in memory.
    // Own the disk stream so failures and cancellation discard pending writes.
    const writer = disk
      ? new ZipWriter(
          new WritableStream<Uint8Array<ArrayBuffer>>({
            async write(chunk) {
              signal.throwIfAborted();
              await disk!.write(chunk);
              size += chunk.byteLength;
            },
          }),
          { zip64: true, level: 0, useWebWorkers: false, bufferedWrite: false },
        )
      : undefined;
    let lastYield = performance.now(),
      nextDownload = 0;
    let paired: Blob | undefined;
    for (let i = start; i < tasks.length; i++) {
      const t = tasks[i];
      if (!progress(i, bytes)) return null;
      const next = tasks[i + 1],
        folder = t.key.toLowerCase();
      const cfg = outputSettings(c, t.photo.effects);
      let b: Blob;
      const fast = paired ? null : await pool?.take(i - start);
      if (signal.aborted) return null;
      if (fast) {
        [b, paired] = fast;
      } else if (paired) {
        b = paired;
        paired = undefined;
      } else if (
        next?.photo === t.photo &&
        cfg.engine === "Browser" &&
        !cfg.removeBackground &&
        pixels(t) + pixels(next) <= 8_000_000 &&
        !device.limited &&
        navigator.hardwareConcurrency >= 4
      ) {
        [b, paired] = await waitForRender(
          Promise.all([
            render(t, c, false, encoder, signal),
            render(next, c, false, encoder, signal),
          ]),
          signal,
        );
      } else
        b = await waitForRender(render(t, c, false, encoder, signal), signal);
      if (!progress(i, bytes)) return null;
      const base = filename(
        c,
        t,
        i,
        b.type.slice(6).replace("jpeg", "jpg"),
        tasks.length,
      );
      let dir = folders.get(folder);
      if (root && !dir) {
        dir = await root.getDirectoryHandle(folder, { create: true });
        folders.set(folder, dir);
      }
      let name = uniqueName(base, used);
      while (dir) {
        if (signal.aborted) return null;
        try {
          await dir.getFileHandle(name);
        } catch (e) {
          if ((e as Error).name === "NotFoundError") break;
          throw e;
        }
        name = uniqueName(base, used);
      }
      if (!progress(i, bytes)) return null;
      if (dir) {
        const stream = await (
          await dir.getFileHandle(name, { create: true })
        ).createWritable();
        try {
          if (signal.aborted) {
            await stream.abort();
            return null;
          }
          await stream.write(b);
          await stream.close();
          await journal?.record(
            i,
            b.type.slice(6).replace("jpeg", "jpg"),
            name === base ? 1 : used.get(base.toLowerCase())! - 1,
            b,
          );
        } catch (error) {
          await stream.abort().catch(() => {});
          throw error;
        }
      } else if (writer) {
        await writer.add(folder + "/" + name, new BlobReader(b), { signal });
      } else if (mode === "ZIP") {
        const entry = new ZipPassThrough(folder + "/" + name);
        archive.add(entry);
        entry.push(new Uint8Array(await b.arrayBuffer()), true);
      } else {
        // Prepare the next JPEGs while downloads are being dispatched. Space
        // browser requests even when results are cached or finish together.
        const remaining = nextDownload - performance.now();
        if (remaining > 0)
          await new Promise((r) => setTimeout(r, Math.ceil(remaining)));
        if (signal.aborted) return null;
        download(b, name);
        nextDownload = performance.now() + 125;
      }
      bytes += b.size;
      const more = i + 1 < tasks.length;
      if (!progress(i + 1, bytes) && (more || mode === "ZIP" || writer))
        return null;
      // Worker replies and file writes already yield to the event loop.
      // Keep fast cached runs responsive without a timer for every crop.
      if (more && mode !== "Files" && performance.now() - lastYield >= 32) {
        await new Promise((r) => setTimeout(r, 0));
        lastYield = performance.now();
      }
    }
    if (writer && disk) {
      await writer.close();
      if (signal.aborted) return null;
      await disk.close();
      disk = undefined;
      return size;
    }
    if (mode === "ZIP") {
      archive.end();
      download(new Blob(chunks, { type: "application/zip" }), "SmartCrop.zip");
    }
    journal?.finish();
    return mode === "ZIP" ? size : bytes;
  } catch (error) {
    if (signal.aborted && error === signal.reason) return null;
    throw error;
  } finally {
    if (pool) signal.removeEventListener("abort", pool.close);
    pool?.close();
    encoder?.close();
    await disk?.abort().catch(() => {});
  }
}
export async function dropped(dt: DataTransfer) {
  const entries = Array.from(dt.items, (i) => i.webkitGetAsEntry?.()).filter(
    Boolean,
  );
  if (!entries.length) return Array.from(dt.files);
  const files: File[] = [];
  async function walk(entry: FileSystemEntry) {
    if (entry.isFile) {
      files.push(
        await new Promise<File>((yes, no) =>
          (entry as FileSystemFileEntry).file(yes, no),
        ),
      );
      return;
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    while (true) {
      const group = await new Promise<FileSystemEntry[]>((yes, no) =>
        reader.readEntries(yes, no),
      );
      if (!group.length) return;
      for (const child of group) await walk(child);
    }
  }
  for (const entry of entries) await walk(entry!);
  return files;
}
