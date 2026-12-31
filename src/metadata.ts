import { parse } from "exifr";
// Only copy known ASCII fields. Never carry over thumbnails, orientation,
// GPS, proprietary blocks or stale pixel dimensions.
const primary = [0x10f, 0x110, 0x132, 0x13b, 0x8298];
const details = [
  0x9003, 0x9004, 0x9010, 0x9011, 0x9012, 0x9290, 0x9291, 0x9292, 0xa433,
  0xa434,
];
const encoder = new TextEncoder();
function tiff(tags: Record<number, unknown>) {
  const fields = (ids: number[]) =>
    ids.flatMap((tag) => {
      const value = tags[tag];
      return typeof value === "string" && value.length && value.length < 512
        ? [{ tag, bytes: encoder.encode(value + "\0") }]
        : [];
    });
  const a = fields(primary),
    b = fields(details);
  if (!a.length && !b.length) return;
  const bytes = new Uint8Array(32768),
    view = new DataView(bytes.buffer);
  function short(p: number, n: number) {
    view.setUint16(p, n, true);
  }
  function long(p: number, n: number) {
    view.setUint32(p, n, true);
  }
  short(0, 0x4949);
  short(2, 42);
  long(4, 8);
  const next = 8 + 6 + 12 * (a.length + 1);
  let tail = next + 6 + 12 * b.length;
  function directory(at: number, entries: typeof a, link = false) {
    short(at, entries.length + Number(link));
    let p = at + 2;
    for (const { tag, bytes: data } of entries) {
      short(p, tag);
      short(p + 2, 2);
      long(p + 4, data.length);
      if (data.length <= 4) bytes.set(data, p + 8);
      else {
        long(p + 8, tail);
        bytes.set(data, tail);
        tail += data.length + (data.length % 2);
      }
      p += 12;
    }
    if (link) {
      short(p, 0x8769);
      short(p + 2, 4);
      long(p + 4, 1);
      long(p + 8, next);
    }
  }
  directory(8, a, true);
  directory(next, b);
  return bytes.slice(0, tail);
}
async function source(file: File) {
  if (file.type !== "image/webp" && !/\.webp$/i.test(file.name)) return file;
  for (let at = 12, i = 0; at + 8 <= file.size && i < 256; i++) {
    const view = new DataView(await file.slice(at, at + 8).arrayBuffer()),
      length = view.getUint32(4, true);
    if (view.getUint32(0) === 0x45584946) {
      const start = at + 8;
      const prefix = await file.slice(start, start + 6).text();
      return file.slice(
        start + (prefix === "Exif\0\0" ? 6 : 0),
        start + length,
      );
    }
    at += 8 + length + (length % 2);
  }
  return file;
}
const cache = new WeakMap<File, Promise<Uint8Array<ArrayBuffer> | undefined>>();
export async function retain(file: File, result: Blob, w: number, h: number) {
  let found = cache.get(file);
  if (!found) {
    found = source(file)
      .then((input) =>
        parse(input, {
          translateKeys: false,
          translateValues: false,
          reviveValues: false,
          gps: false,
          ifd1: false,
          pick: [...primary, ...details],
        }),
      )
      .then((tags) => (tags ? tiff(tags) : undefined))
      .catch(() => undefined);
    cache.set(file, found);
  }
  const data = await found;
  if (!data) return result;
  const type = result.type,
    n = data.length;
  if (type === "image/jpeg")
    return new Blob(
      [
        result.slice(0, 2),
        new Uint8Array([255, 225, (n + 8) >> 8, n + 8]),
        "Exif\0\0",
        data,
        result.slice(2),
      ],
      { type },
    );
  if (type === "image/png") {
    const chunk = new Uint8Array(n + 12),
      view = new DataView(chunk.buffer);
    view.setUint32(0, n);
    chunk.set(encoder.encode("eXIf"), 4);
    chunk.set(data, 8);
    let crc = -1;
    for (const byte of chunk.subarray(4, n + 8)) {
      crc ^= byte;
      for (let i = 0; i < 8; i++)
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    view.setUint32(n + 8, ~crc);
    return new Blob([result.slice(0, 33), chunk, result.slice(33)], { type });
  }
  if (type === "image/webp") {
    const start = new Uint8Array(await result.slice(0, 30).arrayBuffer());
    const extended = start[15] === 88;
    const header = new Uint8Array(30);
    header.set(start.subarray(0, extended ? 30 : 12));
    const view = new DataView(header.buffer);
    if (!extended) {
      header.set(encoder.encode("VP8X"), 12);
      header[16] = 10;
      if (start[15] === 76 && start[24] & 16) header[20] = 16;
      view.setUint16(24, w - 1, true);
      view.setUint16(27, h - 1, true);
    }
    header[20] |= 8;
    view.setUint32(4, result.size + (extended ? 0 : 18) + n, true);
    return new Blob(
      [
        header,
        result.slice(extended ? 30 : 12),
        "EXIF",
        new Uint8Array([n, n >> 8, 0, 0]),
        data,
      ],
      { type },
    );
  }
  return result;
}
