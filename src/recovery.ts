import {
  dimensions,
  filename,
  uniqueName,
  type Config,
  type Crop,
} from "./crop";

// Save only digests, extension and collision suffix. Never persist a path,
// file handle, photo, watermark, or permission to read a folder.
const key = "cropperoni-folder-v1";
type RecordData = [string, string, string, number];
const block = 64;
function read(i: number): RecordData[] {
  return JSON.parse(
    localStorage.getItem(key + "-" + Math.floor(i / block)) || "[]",
  );
}
export function savedCount() {
  try {
    const n = Number(localStorage.getItem(key));
    return Number.isSafeInteger(n) && n > 0 && n <= 1000000 ? n : 0;
  } catch {
    return 0;
  }
}
function clear() {
  const n = savedCount();
  localStorage.removeItem(key);
  for (let i = 0; i < n; i += block)
    localStorage.removeItem(key + "-" + i / block);
}
async function hash(value: Blob | string): Promise<string> {
  if (typeof value !== "string" && value.size > 8 * 1024 * 1024) {
    const pieces = [];
    for (let i = 0; i < value.size; i += 8 * 1024 * 1024)
      pieces.push(await hash(value.slice(i, i + 8 * 1024 * 1024)));
    return hash(JSON.stringify(pieces));
  }
  const bytes =
    typeof value === "string"
      ? new TextEncoder().encode(value)
      : await value.arrayBuffer();
  return btoa(
    String.fromCharCode(
      ...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    ),
  );
}
export async function recovery(tasks: Crop[], c: Config, resume: boolean) {
  const count = resume ? savedCount() : 0;
  if (resume && (!count || count > tasks.length))
    throw Error("Select the same photos in the original order to resume.");
  const config = await hash(
    JSON.stringify([
      __VERSION__,
      Object.entries(c).sort(([a], [b]) => a.localeCompare(b)),
    ]),
  );
  const sources = new WeakMap<File, Promise<string>>();
  async function identity(i: number, ext: string) {
    const t = tasks[i],
      file = t.photo.file;
    if (!sources.has(file)) sources.set(file, hash(file));
    return hash(
      JSON.stringify([
        config,
        await sources.get(file),
        tasks.length,
        i,
        t.key,
        t.x,
        t.y,
        t.w,
        t.h,
        dimensions(t, c),
        t.photo.effects,
        filename(c, t, i, ext, tasks.length),
      ]),
    );
  }
  let enabled = true;
  return {
    count,
    async verify(
      i: number,
      dir: FileSystemDirectoryHandle,
      used: Map<string, number>,
    ) {
      const [id, digest, ext, suffix] = read(i)[i % block] ?? [];
      if (
        !["jpg", "png", "webp"].includes(ext) ||
        id !== (await identity(i, ext))
      )
        throw Error(
          "Restore the same settings, photos and order or start a new folder export.",
        );
      const base = filename(c, tasks[i], i, ext, tasks.length);
      if (suffix > 1) used.set(base.toLowerCase(), suffix);
      const name = uniqueName(base, used);
      const existing = await dir
        .getFileHandle(name)
        .then((f) => f.getFile())
        .catch(() => null);
      if (!existing || (await hash(existing)) !== digest)
        throw Error(
          "Choose the original folder. A saved crop is missing or changed. Start a new export if needed.",
        );
      return existing.size;
    },
    async record(i: number, ext: string, suffix: number, blob: Blob) {
      if (!enabled) return;
      try {
        const entry: RecordData = [
          await identity(i, ext),
          await hash(blob),
          ext,
          suffix,
        ];
        if (!i) clear();
        const entries = i % block ? read(i) : [];
        entries[i % block] = entry;
        localStorage.setItem(
          key + "-" + Math.floor(i / block),
          JSON.stringify(entries),
        );
        localStorage.setItem(key, String(i + 1));
      } catch {
        enabled = false;
      }
    },
    finish() {
      try {
        clear();
      } catch {
        /* Browser storage may be disabled. */
      }
    },
  };
}
