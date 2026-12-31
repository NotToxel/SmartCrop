import { CropDetails } from "./CropDetails";
import { useLayoutEffect, useState } from "react";
import { render, measurements } from "./media";
import { dimensions, type Config, type Crop } from "./crop";

// Use the export renderer so sizing, compositing, and encoding match the download.
export function OutputPreview({
  crop,
  c,
  toggle,
}: {
  crop: Crop;
  c: Config;
  toggle: () => void;
}) {
  const [src, set] = useState("");
  const [stats, report] = useState("");
  const [failed, fail] = useState("");
  const { w, h } = dimensions(crop, c);
  useLayoutEffect(() => {
    let active = true,
      url = "";
    set("");
    fail("");
    render(crop, c, true)
      .then((blob) => {
        if (active) {
          url = URL.createObjectURL(blob);
          const info = measurements.get(blob)!;
          const size =
            blob.size >= 1e6
              ? (blob.size / 1e6).toFixed(2) + " MB"
              : (blob.size / 1000).toFixed(1) + " kB";
          report(
            [
              info.engine,
              blob.type.slice(6).toUpperCase(),
              size,
              Math.round(info.ms) + " ms",
            ].join(" · ") +
              (c.metadata
                ? info.metadata
                  ? " · EXIF copied"
                  : " · No supported EXIF"
                : ""),
          );
          set(url);
        }
      })
      .catch((error) => {
        if (active)
          fail(error instanceof Error ? error.message : "Preview unavailable");
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [
    w,
    h,
    crop.photo.effects,
    crop.photo.file,
    crop.key,
    crop.x,
    crop.y,
    crop.w,
    crop.h,
    c,
  ]);
  return (
    <div className="pane">
      <div className="stage">
        {src ? (
          <img
            className="finished"
            src={src}
            alt={crop.key + " export preview"}
          />
        ) : failed ? (
          <p role="alert">{failed}</p>
        ) : (
          <div
            className="renderPending"
            style={{
              aspectRatio: w / h,
              width: "min(100cqw, " + (100 * w) / h + "cqh)",
            }}
          >
            <img
              alt=""
              src={crop.photo.src}
              style={{
                width: 100 / crop.w + "%",
                height: 100 / crop.h + "%",
                left: (-100 * crop.x) / crop.w + "%",
                top: (-100 * crop.y) / crop.h + "%",
              }}
            />
            <small>Rendering…</small>
          </div>
        )}
      </div>
      <CropDetails t={crop} toggle={toggle} />
      <small className="outputSize">
        {w} × {h} px
      </small>
      {src && (
        <small
          className="stats"
          title="Original render time includes decoding, processing, queue time and encoding. Reopening an unchanged preview reuses it."
        >
          {stats}
        </small>
      )}
    </div>
  );
}
