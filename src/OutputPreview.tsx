import { useEffect, useState } from "react";
import { render } from "./media";
import type { Config, Crop } from "./crop";

// Use the export renderer so sizing, compositing, and encoding match the download.
export function OutputPreview({ crop, c }: { crop: Crop; c: Config }) {
  const [src, set] = useState("");
  const [failed, fail] = useState("");
  const { w, h } = c[crop.key];
  useEffect(() => {
    let active = true,
      url = "";
    set("");
    fail("");
    render(crop, c)
      .then((blob) => {
        if (active) {
          url = URL.createObjectURL(blob);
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
  }, [crop.photo.file, crop.key, crop.x, crop.y, crop.w, crop.h, c]);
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
          "Rendering…"
        )}
      </div>
      <div className="row">
        <strong>{crop.key}</strong>
        <small>
          {w} × {h} px · {crop.kept ? "Kept" : "Skipped"}
        </small>
      </div>
    </div>
  );
}
