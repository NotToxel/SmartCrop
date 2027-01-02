export const keys = ["Portrait", "Landscape"] as const;
export type Key = (typeof keys)[number];
export const defaults = {
  Portrait: { enabled: true, preset: "", w: 1080, h: 2340, min: 85 },
  Landscape: { enabled: true, preset: "", w: 1920, h: 1080, min: 85 },
  route: "Crop both",
  range: "Auto",
  scanFaces: true,
  autoFocus: false,
  confidence: 60,
  weight: 50,
  all: true,
  faceRule: "Balanced",
  head: 8,
  margin: 6,
  format: "Original",
  quality: 90,
  metadata: false,
  engine: "Browser",
  upscale: "Chosen resolution",
  removeBackground: false,
  subject: "General",
  boost: false,
  markType: "Text",
  logo: "",
  originalLogo: "",
  markX: 100,
  markY: 100,
  font: "Sans-serif",
  ink: "#ffffff",
  angle: 0,
  spacing: 80,
  tiled: false,
  logoWidth: 20,
  inset: 3,
  watermark: false,
  caption: "© Cropperoni",
  position: "Bottom right",
  opacity: 65,
  size: 36,
  border: false,
  color: "#ffffff",
  thickness: 16,
  rename: false,
  pattern: "ORIGINAL-NAME_xxx",
  start: 1,
  digits: 3,
  project: "",
  letterCase: "As typed",
  spaces: "Keep spaces",
};
export type Config = typeof defaults;
export type Point = { x: number; y: number };
type Box = Point & { w: number; h: number };
export type Face = Box & { score: number };
export const engines = ["Browser", "Pica", "AI upscale"];
export const targets = ["Chosen resolution", "2× crop", "3× crop"];
export type Effects = {
  upscale?: string;
  engine?: string;
  background?: string;
};
export function outputSettings(c: Config, effects?: Effects) {
  if (!effects) return c;
  const { engine, background } = effects;
  return {
    ...c,
    engine: engine ?? c.engine,
    upscale: effects.upscale ?? c.upscale,
    removeBackground: background ? background !== "Keep" : c.removeBackground,
    subject: background ?? c.subject,
  };
}
export type Photo = {
  focus?: Point & { label: string };
  picked?: boolean;
  edits?: Partial<
    Record<
      Key,
      {
        w?: number;
        h?: number;
        zoom?: number;
        bounds?: { w: number; h: number };
      }
    >
  >;
  effects?: Effects;
  file: File;
  converted?: boolean;
  id: string;
  src: string;
  w: number;
  h: number;
  faces: Face[];
  ignored?: Face[];
  scannedRange?: string;
  error?: string;
  warning?: string;
  manual: Partial<Record<Key, Point>>;
  keep: Partial<Record<Key, boolean>>;
};
export const shape = ({ w, h }: Photo) =>
  w / h < 0.92 ? "Portrait" : w / h > 1.08 ? "Landscape" : "Square";
export const clamp = (x: number, max = 1, min = 0) =>
  Math.min(max, Math.max(min, x));
export function intersection(a: Box, b: Box) {
  return (
    Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  );
}
export function dedupe(faces: Face[]) {
  const out: Face[] = [];
  for (const f of faces.sort((a, b) => b.score - a.score)) {
    if (
      !out.some(
        (b) =>
          intersection(f, b) >
          0.4 * (f.w * f.h + b.w * b.h - intersection(f, b)),
      )
    )
      out.push(f);
  }
  return out;
}
export function frame(photo: Photo, c: Config, key: Key) {
  const preset = c[key],
    orientation = shape(photo);
  if (
    photo.error ||
    !preset.enabled ||
    !(
      c.route === "Crop both" ||
      orientation === key ||
      (orientation === "Square" && c.route === "Smart match")
    )
  )
    return;
  const {
    w: width = preset.w,
    h: height = preset.h,
    zoom = 100,
  } = photo.edits?.[key] ?? {};
  const ratio = ((width / height) * photo.h) / photo.w;
  const bounds = photo.edits?.[key]?.bounds;
  const w = bounds?.w ?? (Math.min(1, ratio) * 100) / zoom,
    h = bounds?.h ?? (Math.min(1, 1 / ratio) * 100) / zoom;
  const detected = (c.scanFaces ? photo.faces : []).filter(
    (f) => f.score * 100 >= c.confidence,
  );
  const faces = detected.filter((f) => !photo.ignored?.includes(f));
  const strict = c.faceRule === "Every face";
  const weights = faces.map((f) => f.w * f.h);
  const totalArea = weights.reduce((a, b) => a + b, 0);
  function weighted(fits: number[]) {
    return totalArea
      ? fits.reduce((sum, fit, i) => sum + fit * weights[i], 0) / totalArea
      : 100;
  }
  const coverage = (box: Box) =>
    faces.map((f) => (100 * intersection(box, f)) / (f.w * f.h));
  function position(axis: "x" | "y", dim: "w" | "h", length: number) {
    const limit = 1 - length;
    if (!limit) return 0;
    if (photo.manual[key]) return clamp(photo.manual[key]![axis], limit);
    if (!faces.length)
      return c.autoFocus && photo.focus
        ? clamp(photo.focus[axis] - length / 2, limit)
        : limit / 2;
    let total = 0,
      center = 0,
      lo = 0,
      hi = limit;
    for (const f of faces) {
      const weight = (f.w * f.h) ** (c.weight / 90);
      total += weight;
      center += (f[axis] + f[dim] / 2) * weight;
      lo = Math.max(lo, f[axis] + f[dim] * (1 + c.margin / 100) - length);
      hi = Math.min(hi, f[axis] - (f[dim] * c.margin) / 100);
    }
    const target = clamp(
      center / total -
        length / 2 -
        (axis === "y" ? (length * c.head) / 100 : 0),
      limit,
    );
    if (!c.all) return target;
    if (lo <= hi) return clamp(target, hi, lo);
    let best = -Infinity,
      result = target;
    for (let i = 0; i <= 64; i++) {
      const point = (i / 64) * limit;
      const fits = coverage({ x: 0, y: 0, w, h, [axis]: point });
      const score =
        (strict
          ? Math.min(...fits) * 0.45 +
            (fits.reduce((a, b) => a + b, 0) / fits.length) * 0.55
          : weighted(fits)) -
        Math.abs(point - target) * 14;
      if (score > best) {
        best = score;
        result = point;
      }
    }
    return result;
  }
  const box = { x: position("x", "w", w), y: position("y", "h", h), w, h };
  const fits = coverage(box);
  const fullyInside = fits.filter((f) => f >= 99.999).length;
  const outside = fits.filter((f) => f <= 0.001).length;
  const minimum = Math.min(100, ...fits);
  const fit = Math.round(strict ? minimum : weighted(fits));
  return {
    ...box,
    faces,
    detected,
    fullyInside,
    outside,
    strict,
    threshold: preset.min,
    minimum: Math.round(minimum),
    fit,
    focus: !faces.length && c.autoFocus ? photo.focus : undefined,
    key,
    photo,
    kept: photo.keep[key] ?? (!!photo.manual[key] || fit >= preset.min),
  };
}
export type Crop = NonNullable<ReturnType<typeof frame>>;
export function dimensions(t: Crop, c: Config) {
  const { engine, upscale } = outputSettings(c, t.photo.effects);
  const edit = t.photo.edits?.[t.key];
  if (engine === "AI upscale" && targets.slice(1).includes(upscale)) {
    const factor = upscale === "2× crop" ? 2 : 3;
    return {
      w: Math.max(1, Math.round(t.w * t.photo.w)) * factor,
      h: Math.max(1, Math.round(t.h * t.photo.h)) * factor,
    };
  }
  return { w: edit?.w ?? c[t.key].w, h: edit?.h ?? c[t.key].h };
}
export function outputLimit(w: number, h: number) {
  return (
    !Number.isSafeInteger(w) ||
    !Number.isSafeInteger(h) ||
    w < 1 ||
    h < 1 ||
    w > 16384 ||
    h > 16384 ||
    w * h > 67108864
  );
}
export function exportIssue(tasks: Crop[], c: Config) {
  if (c.watermark && c.markType === "Image" && !c.logo)
    return "Choose a watermark image in Output or turn off watermarking.";
  if (c.watermark && c.markType === "Text" && !c.caption.trim())
    return "Enter watermark text in Output or turn off watermarking.";
  for (const t of tasks) {
    const { w, h } = dimensions(t, c);
    if (outputLimit(w, h))
      return (
        t.photo.file.name +
        " · " +
        t.key +
        " (" +
        w +
        " × " +
        h +
        "). Reduce the output to at most 64 megapixels and 16,384 px per side."
      );
  }
  return "";
}
export function formatFor(c: Config, name: string) {
  return c.format === "Original"
    ? /\.png$/i.test(name)
      ? "PNG"
      : /\.webp$/i.test(name)
        ? "WebP"
        : "JPEG"
    : c.format;
}
export const tokens = {
  "Original name": "ORIGINAL-NAME",
  Sequence: "xxx",
  Project: "{project}",
  "Size slot": "{slot}",
  Dimensions: "{width}x{height}",
  "Source number": "{number}",
  "Modified date": "{date}",
  "Modified time": "{time}",
  Folder: "{folder}",
  "Source extension": "{ext}",
  "Export count": "{total}",
  Preset: "{preset}",
};
export function filename(
  c: Config,
  crop:
    | Crop
    | (Pick<Crop, "key"> & {
        photo: {
          file: Pick<File, "name" | "lastModified" | "webkitRelativePath">;
        };
      }),
  index: number,
  ext: string,
  total = 1,
) {
  const file = crop.photo.file,
    stem = file.name.replace(/\.[^.]+$/, "");
  const size =
    "w" in crop ? { ...c[crop.key], ...dimensions(crop, c) } : c[crop.key];
  const d = new Date(file.lastModified ?? 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  const values: Record<string, string> = {
    "ORIGINAL-NAME": stem,
    xxx: String(index + c.start).padStart(c.digits, "0"),
    "{project}": c.project,
    "{slot}": crop.key,
    "{width}": String(size.w),
    "{height}": String(size.h),
    "{number}": stem.match(/\d+(?!.*\d)/)?.[0] ?? "",
    "{date}": [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join(
      "-",
    ),
    "{time}": [d.getHours(), d.getMinutes(), d.getSeconds()].map(pad).join("-"),
    "{folder}": file.webkitRelativePath?.split("/").at(-2) ?? "",
    "{ext}": file.name.slice(stem.length + 1),
    "{total}": String(total),
    "{preset}": size.preset || "Custom",
  };
  let base = c.rename
    ? c.pattern.replace(/ORIGINAL-NAME|xxx|\{[a-z]+\}/g, (t) => values[t] ?? t)
    : stem + "_" + crop.key.toLowerCase();
  if (c.rename) {
    if (c.letterCase === "Uppercase") base = base.toUpperCase();
    if (c.letterCase === "Lowercase") base = base.toLowerCase();
    if (c.spaces !== "Keep spaces")
      base = base.trim().replace(/\s+/g, c.spaces === "Hyphen" ? "-" : "_");
  }
  base =
    base
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
      .trim()
      .slice(0, 180)
      .replace(/[. \uD800-\uDBFF]+$/g, "") || "crop";
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(base)) base = "_" + base;
  return base + "." + ext;
}
// Remember the next suffix for each stem. A custom template may produce
// the same filename for thousands of crops, including literal "(2)" names.
export function uniqueName(base: string, used: Map<string, number>) {
  const key = base.toLowerCase();
  let name = base,
    next = used.get(key) ?? 2;
  while (used.has(name.toLowerCase()))
    name = base.replace(/(\.[^.]+)?$/, " (" + next++ + ")$1");
  used.set(key, next);
  if (name !== base) used.set(name.toLowerCase(), 2);
  return name;
}

export function aspectRatio(w: number, h: number) {
  let a = w,
    b = h;
  while (b) [a, b] = [b, a % b];
  if (Math.max(w, h) / a <= 32) return w / a + ":" + h / a;
  const ratio = Math.max(w, h) / Math.min(w, h);
  const number = Number(ratio.toFixed(2));
  if (number === 1) return w + ":" + h;
  return (
    (number !== ratio ? "≈ " : "") + (w > h ? number + ":1" : "1:" + number)
  );
}
