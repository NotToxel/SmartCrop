import { device } from "./device";
import { useEffect, useMemo, useState } from "react";
import {
  dimensions,
  filename,
  formatFor,
  outputSettings,
  uniqueName,
  type Config,
  type Crop,
} from "./crop";
import { render } from "./media";
import { ChevronLeft, ChevronRight, Grid2x2, LayoutGrid } from "lucide-react";

const thumbnails = new WeakMap<Blob, Blob>();
async function thumbnail(result: Blob, w: number, h: number) {
  const cached = thumbnails.get(result);
  if (cached) return cached;
  const scale = Math.min(1, 460 / Math.max(w, h));
  if (scale === 1) return result;
  const image = await createImageBitmap(result, {
    resizeWidth: Math.max(1, Math.round(w * scale)),
    resizeHeight: Math.max(1, Math.round(h * scale)),
  });
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d")!.drawImage(image, 0, 0);
  image.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error("Thumbnail unavailable"))),
      result.type === "image/jpeg" ? "image/jpeg" : "image/webp",
      0.87,
    ),
  );
  thumbnails.set(result, blob);
  return blob;
}
export function PreviewAll({
  tasks,
  c,
  open,
  exportBatch,
}: {
  tasks: Crop[];
  c: Config;
  open: (t: Crop) => void;
  exportBatch: () => void;
}) {
  const [batch] = useState(tasks);
  const [filter, select] = useState("All"),
    [page, go] = useState(0),
    [large, zoom] = useState(false);
  const [items, setItems] = useState<Record<number, string>>({});
  const names = useMemo(() => {
    const used = new Map<string, number>();
    return batch.map((t, i) =>
      uniqueName(
        filename(
          c,
          t,
          i,
          formatFor(c, t.photo.file.name).toLowerCase().replace("jpeg", "jpg"),
          batch.length,
        ),
        used,
      ),
    );
  }, [batch, c]);
  const visible = useMemo(
    () =>
      batch
        .map((t, i) => ({ t, i }))
        .filter(({ t }) => filter === "All" || t.key === filter),
    [batch, filter],
  );
  const pages = Math.ceil(visible.length / 30);
  const current = useMemo(
    () => visible.slice(page * 30, page * 30 + 30),
    [visible, page],
  );
  useEffect(() => {
    let active = true,
      cursor = 0;
    const urls: string[] = [];
    async function worker() {
      while (active && cursor < current.length) {
        const { t, i } = current[cursor++];
        let url = "";
        try {
          const result = await render(t, c, true);
          if (!active) return;
          const { w, h } = dimensions(t, c);
          const blob = await thumbnail(result, w, h);
          if (!active) return;
          url = URL.createObjectURL(blob);
          urls.push(url);
        } catch {}
        if (active) setItems((old) => ({ ...old, [i]: url }));
      }
    }
    setItems({});
    void worker();
    if (
      !device.limited &&
      innerWidth > 900 &&
      !current.some(({ t }) => {
        const s = outputSettings(c, t.photo.effects),
          d = dimensions(t, c);
        return (
          s.engine !== "Browser" || s.removeBackground || d.w * d.h > 5000000
        );
      })
    )
      void worker();
    return () => {
      active = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [current, c]);
  const count = Object.keys(items).length;
  const errors = Object.values(items).filter((url) => !url).length;
  return (
    <>
      <div className="reviewTools">
        {["All", "Portrait", "Landscape"].map((label) => (
          <button
            key={label}
            aria-pressed={filter === label}
            onClick={() => {
              go(0);
              select(label);
            }}
          >
            {label}{" "}
            <span>
              {label === "All"
                ? batch.length
                : batch.filter((t) => t.key === label).length}
            </span>
          </button>
        ))}
        <button
          aria-label="Larger previews"
          aria-pressed={large}
          onClick={() => zoom(!large)}
        >
          {large ? <LayoutGrid /> : <Grid2x2 />}
        </button>
      </div>
      <div
        className="reviewSheet reviewGrid"
        data-large={large}
        key={filter + page}
      >
        {!current.length && <p>No kept crops for this size.</p>}
        {current.map(({ t, i }) => {
          const url = items[i],
            { w, h } = dimensions(t, c),
            settings = outputSettings(c, t.photo.effects);
          const framing = t.photo.manual[t.key]
            ? "Edited"
            : t.faces.length
              ? t.fit + "% fit"
              : (t.focus?.label ?? "Centered");
          return (
            <button
              onClick={() => open(t)}
              key={i}
              title={"Edit " + t.photo.file.name}
            >
              {url ? (
                <img src={url} alt={t.key + " export"} />
              ) : (
                <div className="waiting">
                  {url === undefined
                    ? "Rendering…"
                    : "Preview failed · Open photo"}
                </div>
              )}
              <strong>{names[i]}</strong>
              <small>
                {t.key} · {w} × {h}
              </small>
              <small>
                {framing} · {settings.engine}
                {settings.removeBackground ? " · Cutout" : ""}
              </small>
            </button>
          );
        })}
      </div>
      <div className="reviewEnd">
        <div className="meter">
          <small role="status">
            {count} / {current.length} rendered
            {errors ? " · " + errors + " failed" : ""}
          </small>
          <progress value={count} max={current.length || 1} />
        </div>
        {pages > 1 && (
          <>
            <button
              disabled={!page}
              aria-label="Previous page"
              onClick={() => go(page - 1)}
            >
              <ChevronLeft />
            </button>
            {page + 1} / {pages}
            <button
              aria-label="Next page"
              disabled={page + 1 === pages}
              onClick={() => go(page + 1)}
            >
              <ChevronRight />
            </button>
          </>
        )}
        <button className="primary" onClick={exportBatch}>
          Export all ({batch.length})
        </button>
      </div>
    </>
  );
}
