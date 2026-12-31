import { clamp, type Photo, type Crop } from "./crop";
export function Handles({
  t,
  edit,
  locked,
}: {
  t: Crop;
  edit: (v: Partial<Photo>) => void;
  locked: boolean;
}) {
  const p = t.photo,
    k = t.key;
  return (
    <>
      {["nw", "n", "ne", "e", "se", "s", "sw", "w"].map((dir) => {
        const dx = dir.includes("w") ? -1 : dir.includes("e") ? 1 : 0,
          dy = dir.includes("n") ? -1 : dir.includes("s") ? 1 : 0;
        return (
          <span
            key={dir}
            className="grip"
            data-handle={dir}
            style={{
              left: (t.x + (t.w * (dx + 1)) / 2) * 100 + "%",
              top: (t.y + (t.h * (dy + 1)) / 2) * 100 + "%",
              cursor: dir + "-resize",
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              const grip = e.currentTarget,
                rect = grip.parentElement!.getBoundingClientRect(),
                sx = e.clientX,
                sy = e.clientY;
              grip.setPointerCapture(e.pointerId);
              const anchorX = t.x + (t.w * (1 - dx)) / 2,
                anchorY = t.y + (t.h * (1 - dy)) / 2;
              const maxW =
                dx < 0
                  ? anchorX
                  : dx > 0
                    ? 1 - anchorX
                    : 2 * Math.min(anchorX, 1 - anchorX);
              const maxH =
                dy < 0
                  ? anchorY
                  : dy > 0
                    ? 1 - anchorY
                    : 2 * Math.min(anchorY, 1 - anchorY);
              grip.onpointermove = (ev) => {
                const dw = ((ev.clientX - sx) * dx) / rect.width,
                  dh = ((ev.clientY - sy) * dy) / rect.height;
                let w = clamp(t.w + dw, maxW, Math.min(maxW, 24 / rect.width)),
                  h = clamp(t.h + dh, maxH, Math.min(maxH, 24 / rect.height));
                if (locked) {
                  const scale =
                    1 +
                    (dw * t.w * rect.width ** 2 + dh * t.h * rect.height ** 2) /
                      ((dx * t.w * rect.width) ** 2 +
                        (dy * t.h * rect.height) ** 2);
                  const factor = clamp(
                    scale,
                    Math.min(maxW / t.w, maxH / t.h),
                    0.2 / Math.max(t.w, t.h),
                  );
                  w = t.w * factor;
                  h = t.h * factor;
                }
                const x = anchorX - (w * (1 - dx)) / 2,
                  y = anchorY - (h * (1 - dy)) / 2;
                const size = locked
                  ? {}
                  : {
                      w: Math.max(1, Math.round(w * p.w)),
                      h: Math.max(1, Math.round(h * p.h)),
                    };
                const keep = { ...p.keep };
                delete keep[k];
                edit({
                  edits: {
                    ...p.edits,
                    [k]: {
                      ...p.edits?.[k],
                      ...size,
                      zoom: Math.round(100 / Math.max(w, h)),
                      bounds: { w, h },
                    },
                  },
                  manual: { ...p.manual, [k]: { x, y } },
                  keep,
                });
              };
              grip.onlostpointercapture = () => {
                grip.onpointermove = null;
              };
            }}
          />
        );
      })}
    </>
  );
}
