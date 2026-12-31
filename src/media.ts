import { enhance } from "./enhance";
import { watermark } from "./watermark";
import { convert } from "./convert";
import { Zip, ZipPassThrough } from "fflate";
import { filename, type Photo, type Config, type Crop } from "./crop";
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
export async function render(t: Crop, c: Config) {
  const img = new Image();
  img.src = URL.createObjectURL(await original(t.photo));
  try {
    await img.decode();
    const { w, h } = c[t.key],
      ctx = canvas(w, h);
    const format =
      c.format === "Original"
        ? /\.png$/i.test(t.photo.file.name)
          ? "PNG"
          : /\.webp$/i.test(t.photo.file.name)
            ? "WebP"
            : "JPEG"
        : c.format;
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
    if (c.engine === "Browser" && !c.removeBackground)
      ctx.drawImage(img, ...crop, 0, 0, w, h);
    else {
      const source = canvas(sw, sh);
      source.drawImage(img, ...crop, 0, 0, sw, sh);
      let bitmap: ImageBitmap;
      if (!up && c.engine !== "Browser") {
        const file = new File(
          [await blob(source.canvas, "image/png", 1)],
          "crop.png",
        );
        bitmap = (await convert(file, false, [w, h])).bitmap;
      } else bitmap = await createImageBitmap(source.canvas);
      source.canvas.width = 1;
      if (up || c.removeBackground)
        bitmap = await enhance(bitmap, w, h, up, c.removeBackground);
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
    }
    if (c.watermark) await watermark(ctx, c);
    if (c.border) {
      ctx.strokeStyle = c.color;
      ctx.lineWidth = c.thickness * 2;
      ctx.strokeRect(0, 0, w, h);
    }
    return await blob(
      ctx.canvas,
      "image/" + format.toLowerCase(),
      c.quality / 100,
    );
  } finally {
    URL.revokeObjectURL(img.src);
  }
}
function download(b: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(b);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export async function save(
  tasks: Crop[],
  c: Config,
  mode: string,
  progress: (i: number) => boolean,
) {
  const root: FileSystemDirectoryHandle | undefined =
    mode === "Folder"
      ? await (window as any).showDirectoryPicker({ mode: "readwrite" })
      : undefined;
  const used = new Set<string>();
  // Hand each encoded crop to the browser as a Blob. Avoid a second batch-sized byte array.
  const chunks: Blob[] = [];
  let size = 0;
  const archive = new Zip((error, data) => {
    if (error) throw error;
    size += data.length;
    if (size >= 0xffffffff)
      throw Error("ZIP exceeds 4 GB. Use Save to folder for this batch.");
    chunks.push(new Blob([new Uint8Array(data)]));
  });
  for (const [i, t] of tasks.entries()) {
    if (!progress(i)) return false;
    const b = await render(t, c),
      folder = t.key.toLowerCase();
    const base = filename(c, t, i, b.type.slice(6).replace("jpeg", "jpg"));
    const dir = await root?.getDirectoryHandle(folder, { create: true });
    let name = base;
    for (let n = 2; ; n++) {
      if (!used.has(name.toLowerCase())) {
        if (!dir) break;
        try {
          await dir.getFileHandle(name);
        } catch (e) {
          if ((e as Error).name === "NotFoundError") break;
          throw e;
        }
      }
      name = base.replace(/(\.[^.]+)$/, " (" + n + ")$1");
    }
    used.add(name.toLowerCase());
    if (dir) {
      const stream = await (
        await dir.getFileHandle(name, { create: true })
      ).createWritable();
      await stream.write(b);
      await stream.close();
    } else if (mode === "ZIP") {
      const entry = new ZipPassThrough(folder + "/" + name);
      archive.add(entry);
      entry.push(new Uint8Array(await b.arrayBuffer()), true);
    } else {
      download(b, name);
      await new Promise((r) => setTimeout(r, 220));
    }
  }
  if (!progress(tasks.length)) return false;
  if (mode === "ZIP") {
    archive.end();
    download(new Blob(chunks, { type: "application/zip" }), "SmartCrop.zip");
  }
  return true;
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
