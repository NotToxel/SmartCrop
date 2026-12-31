export const keys = ["Portrait", "Landscape"] as const;
export type Key = (typeof keys)[number];
export const defaults = {
  Portrait: { enabled: true, preset: "", w: 1080, h: 2340, min: 85 },
  Landscape: { enabled: true, preset: "", w: 1920, h: 1080, min: 85 },
  route: "Crop both",
  range: "Auto",
  confidence: 60,
  weight: 50,
  all: true,
  head: 8,
  margin: 6,
  format: "Original",
  quality: 90,
  engine: "Browser",
  removeBackground: false,
  subject: "General",
  boost: false,
  markType: "Text",
  logo: "",
  handle: "",
  font: "Sans-serif",
  ink: "#ffffff",
  angle: 0,
  spacing: 80,
  tiled: false,
  logoWidth: 20,
  inset: 3,
  watermark: false,
  caption: "© SmartCrop",
  position: "Bottom right",
  opacity: 65,
  size: 36,
  border: false,
  color: "#ffffff",
  thickness: 16,
  rename: false,
  pattern: "ORIGINAL-NAME_xxx",
  start: 1,
};
export type Config = typeof defaults;
export type Point = { x: number; y: number };
type Box = Point & { w: number; h: number };
export type Face = Box & { score: number };
export const engines = ["Browser", "Pica", "AI upscale"];
export type Effects = { engine?: string; background?: string };
export function outputSettings(c: Config, effects?: Effects) {
  if (!effects) return c;
  const { engine, background } = effects;
  return {
    ...c,
    engine: engine ?? c.engine,
    removeBackground: background ? background !== "Keep" : c.removeBackground,
    subject: background ?? c.subject,
  };
}
export type Photo = {
  picked?: boolean;
  effects?: Effects;
  file: File;
  converted?: boolean;
  id: string;
  src: string;
  w: number;
  h: number;
  faces: Face[];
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
  const ratio = ((preset.w / preset.h) * photo.h) / photo.w;
  const w = Math.min(1, ratio),
    h = Math.min(1, 1 / ratio);
  const faces = photo.faces.filter((f) => f.score * 100 >= c.confidence);
  const coverage = (box: Box) =>
    faces.map((f) => (100 * intersection(box, f)) / (f.w * f.h));
  function position(axis: "x" | "y", dim: "w" | "h", length: number) {
    const limit = 1 - length;
    if (!limit) return 0;
    if (photo.manual[key]) return clamp(photo.manual[key]![axis], limit);
    if (!faces.length) return limit / 2;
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
        Math.min(...fits) * 0.45 +
        (fits.reduce((a, b) => a + b, 0) / fits.length) * 0.55 -
        Math.abs(point - target) * 14;
      if (score > best) {
        best = score;
        result = point;
      }
    }
    return result;
  }
  const box = { x: position("x", "w", w), y: position("y", "h", h), w, h };
  const fit = Math.round(Math.min(100, ...coverage(box)));
  return {
    ...box,
    faces,
    fit,
    key,
    photo,
    kept: photo.keep[key] ?? (!!photo.manual[key] || fit >= preset.min),
  };
}
export type Crop = NonNullable<ReturnType<typeof frame>>;
export function filename(c: Config, crop: Crop, index: number, ext: string) {
  const stem = crop.photo.file.name.replace(/\.[^.]+$/, "");
  const base = c.rename
    ? c.pattern.replace(/ORIGINAL-NAME|xxx/g, (t) =>
        t === "xxx" ? String(index + c.start).padStart(3, "0") : stem,
      )
    : stem + "_" + crop.key.toLowerCase();
  return (
    (base
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, "_")
      .trim()
      .slice(0, 180) || "crop") +
    "." +
    ext
  );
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
