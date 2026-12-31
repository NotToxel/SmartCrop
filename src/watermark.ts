import type { Config } from "./crop";
type DrawingContext =
  CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Logo = ImageBitmap | HTMLImageElement;

// The UI normalizes imported and background-removed logos to local PNGs.
// A worker owns one export and one configuration. Reuse the decoded logo
// across both orientations and all its photos, without retaining past edits.
const logos = new WeakMap<Config, Promise<Logo>>();
async function decodeLogo(src: string): Promise<Logo> {
  if (!src) throw Error("Choose a watermark image in Output.");
  if (!src.startsWith("data:image/png;base64,"))
    throw Error("Choose a valid watermark image in Output.");
  if (typeof createImageBitmap !== "undefined") {
    try {
      const blob = await (await fetch(src)).blob();
      return await createImageBitmap(blob);
    } catch {
      // Let the page try its native image element if bitmap decoding fails.
    }
  }
  if (typeof Image === "undefined")
    throw Error("Watermark decoding unavailable");
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}
function loadLogo(c: Config) {
  let image = logos.get(c);
  if (!image) {
    image = decodeLogo(c.logo).catch((error) => {
      logos.delete(c);
      throw error;
    });
    logos.set(c, image);
  }
  return image;
}

export async function decorate(
  ctx: DrawingContext,
  c: Config,
  w = ctx.canvas.width,
  h = ctx.canvas.height,
) {
  if (c.watermark) await watermark(ctx, c, w, h);
  if (c.border) {
    ctx.strokeStyle = c.color;
    ctx.lineWidth = c.thickness * 2;
    ctx.strokeRect(0, 0, w, h);
  }
}
async function watermark(ctx: DrawingContext, c: Config, w: number, h: number) {
  const short = Math.min(w, h),
    scale = short / 1080;
  const logo = c.markType === "Image" ? await loadLogo(c) : null;
  const text = c.caption;
  if (!logo && !text.trim()) throw Error("Enter watermark text in Output.");
  ctx.save();
  ctx.globalAlpha = c.opacity / 100;
  ctx.font = "600 " + c.size * scale + "px " + c.font;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.fillStyle = c.ink;
  if (!logo) {
    ctx.shadowColor = "#0009";
    ctx.shadowBlur = (5 * scale * ctx.canvas.width) / w;
  }
  const width = logo ? (w * c.logoWidth) / 100 : ctx.measureText(text).width,
    height = logo ? (width * logo.height) / logo.width : c.size * scale * 1.2;
  const angle = (c.angle * Math.PI) / 180,
    cos = Math.abs(Math.cos(angle)),
    sin = Math.abs(Math.sin(angle));
  const bw = width * cos + height * sin,
    bh = height * cos + width * sin;
  const border = c.border ? c.thickness : 0;
  const pad = Math.min(
    short * 0.48,
    border + (c.tiled ? 0 : (c.inset * short) / 100),
  );
  const fit = Math.min(1, (w - 2 * pad) / bw, (h - 2 * pad) / bh);
  function stamp(x: number, y: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(fit, fit);
    if (logo) ctx.drawImage(logo, -width / 2, -height / 2, width, height);
    else ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  if (c.tiled) {
    const gap = Math.max(1, c.spacing * scale),
      dx = bw * fit + gap,
      dy = bh * fit + gap;
    const cols = Math.ceil(w / dx / 2),
      rows = Math.ceil(h / dy / 2);
    for (let j = -rows; j <= rows; j++)
      for (let i = -cols; i <= cols; i++)
        stamp(w / 2 + (i + (j % 2) * 0.5) * dx, h / 2 + j * dy);
  } else {
    const x = pad + (bw * fit) / 2,
      y = pad + (bh * fit) / 2;
    stamp(
      c.position === "Manual"
        ? x + ((w - 2 * x) * c.markX) / 100
        : c.position.includes("left")
          ? x
          : c.position.includes("right")
            ? w - x
            : w / 2,
      c.position === "Manual"
        ? y + ((h - 2 * y) * c.markY) / 100
        : c.position.startsWith("Top")
          ? y
          : c.position.startsWith("Bottom")
            ? h - y
            : h / 2,
    );
  }
  ctx.restore();
}
