import { useState, useRef, useEffect } from "react";
import { ChevronLeft, ChevronRight, ChevronDown } from "lucide-react";
import { dimensions, keys, type Config, type Crop } from "./crop";
import { decorate } from "./watermark";
import lake from "./Lake.jpg";

export function DecorationPreview({ c, tasks }: { c: Config; tasks: Crop[] }) {
  const [index, go] = useState(0),
    [error, warn] = useState(""),
    [open, expand] = useState(true);
  const ref = useRef<HTMLCanvasElement>(null);
  const sizes = keys.filter((k) => c[k].enabled);
  const count = tasks.length || sizes.length;
  const at = index < count ? index : 0;
  const t = tasks[at],
    key = t?.key ?? sizes[at];
  const size = t ? dimensions(t, c) : c[key];
  useEffect(() => {
    if (!open || !key) return;
    let current = true;
    const id = requestAnimationFrame(async () => {
      try {
        const img = new Image();
        img.src = t?.photo.src || lake;
        await img.decode();
        if (!current) return;
        const { w, h } = size,
          scale = Math.min(1, 900 / Math.max(w, h));
        const buffer = document.createElement("canvas");
        buffer.width = Math.max(1, Math.round(w * scale));
        buffer.height = Math.max(1, Math.round(h * scale));
        const ctx = buffer.getContext("2d")!;
        ctx.scale(buffer.width / w, buffer.height / h);
        const ratio = (w * img.height) / (h * img.width);
        const sw = (t?.w ?? Math.min(1, ratio)) * img.width,
          sh = (t?.h ?? Math.min(1, 1 / ratio)) * img.height;
        ctx.drawImage(
          img,
          t ? t.x * img.width : (img.width - sw) / 2,
          t ? t.y * img.height : (img.height - sh) / 2,
          sw,
          sh,
          0,
          0,
          w,
          h,
        );
        await decorate(ctx, c, w, h);
        if (!current || !ref.current) return;
        const canvas = ref.current;
        canvas.width = buffer.width;
        canvas.height = buffer.height;
        canvas.getContext("2d")!.drawImage(buffer, 0, 0);
        warn("");
      } catch (e) {
        if (current) warn((e as Error).message);
      }
    });
    return () => {
      current = false;
      cancelAnimationFrame(id);
    };
  }, [t, key, c, open]);
  if (!key) return <p>Enable a size to preview your design.</p>;
  return (
    <div className="proof">
      <div className="row">
        <button aria-expanded={open} onClick={() => expand(!open)}>
          <ChevronDown />
          Design preview
        </button>
        {count > 1 && (
          <>
            <button
              aria-label="Previous crop"
              onClick={() => go((at + count - 1) % count)}
            >
              <ChevronLeft />
            </button>
            <small>
              {at + 1} / {count}
            </small>
            <button aria-label="Next crop" onClick={() => go((at + 1) % count)}>
              <ChevronRight />
            </button>
          </>
        )}
      </div>
      {open && (
        <>
          {error && <p role="alert">{error}</p>}
          <canvas
            ref={ref}
            hidden={!!error}
            aria-label="Watermark and border preview"
          />
          <small>
            {t?.photo.file.name || "Sample"} · {key} · {size.w} × {size.h}
          </small>
        </>
      )}
    </div>
  );
}
