import Converter from "./convert.worker?worker&inline";
import parts from "virtual:vision";
const extensions =
  "jpg jpeg jpe jfif png apng gif bmp ico cur webp avif heic heif hif heics heifs avifs tif tiff ptif jxl jp2 j2k jpc jpf jng mpo psd psb tga pcx dds exr hdr qoi xcf svg svgz xbm xpm pbm pgm ppm pnm pam pfm fits fit miff dng cr2 cr3 arw nef nrw raf orf rw2 pef srw 3fr erf raw".split(
    " ",
  );
export const accept = ["image/*", ...extensions.map((ext) => "." + ext)].join(
  ",",
);
export function isImage(file: File) {
  return (
    file.type.startsWith("image/") ||
    extensions.includes(file.name.split(".").pop()!.toLowerCase())
  );
}

// Serialize memory-intensive format conversions separately from parallel face detection.
type Converted = { w: number; h: number; blob: Blob; bitmap: ImageBitmap };
let queue = Promise.resolve();
export function convert(
  file: File,
  preview: boolean,
  resize?: [number, number],
) {
  const next = queue.then(() => decode(file, preview, resize));
  queue = next.then(
    () => {},
    () => {},
  );
  return next;
}
let worker: Worker | undefined;
let idle: number | undefined;
function dispose() {
  worker?.terminate();
  worker = undefined;
  window.clearTimeout(idle);
}
function decode(
  file: File,
  preview: boolean,
  resize?: [number, number],
): Promise<Converted> {
  return new Promise((resolve, reject) => {
    window.clearTimeout(idle);
    const wasm = worker ? undefined : parts[2];
    const active = (worker ??= new Converter());
    function fail(reason: string) {
      window.clearTimeout(timer);
      dispose();
      reject(Error(reason));
    }
    const timer = window.setTimeout(() => fail("Conversion timed out"), 90000);
    active.onerror = (e) => fail(e.message);
    active.onmessageerror = () => fail("Could not receive converted image");
    active.onmessage = ({ data }) => {
      if (!data.converted) return fail(data.error);
      window.clearTimeout(timer);
      idle = window.setTimeout(dispose, 15000);
      resolve(data.converted);
    };
    active.postMessage({ file, wasm, preview, resize });
  });
}
