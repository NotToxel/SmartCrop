import { RotateCcw } from "lucide-react";
import { engines, type Effects, type Photo, type Config } from "./crop";
import { Select } from "./Settings";

export function PhotoEffects({
  items,
  apply,
  c,
  single = false,
  clear,
}: {
  items: Photo[];
  apply: (patch: Effects) => void;
  c: Config;
  single?: boolean;
  clear?: () => void;
}) {
  function field(
    key: keyof Effects,
    label: string,
    options: string[],
    fallback: string,
  ) {
    const values = new Set(items.map((p) => p.effects?.[key]));
    const batch = "Batch · " + fallback;
    const display = (v: string) =>
      key === "background" && v !== "Keep" ? "Remove · " + v : v;
    const current = items[0]?.effects?.[key];
    const value =
      values.size > 1 ? "Mixed" : current ? display(current) : batch;
    return (
      <Select
        label={label}
        value={value}
        options={[batch, ...options.map(display)]}
        onChange={(v) =>
          apply({
            [key]:
              v === batch
                ? undefined
                : options.find((opt) => display(opt) === v),
          })
        }
      />
    );
  }
  return (
    <fieldset className="effectBar" disabled={!items.length}>
      <strong>
        {single
          ? "This photo"
          : items.length
            ? items.length + " selected"
            : "Photo effects"}
      </strong>
      {field("engine", "Photo resize", engines, c.engine)}
      {field(
        "background",
        "Photo background",
        ["Keep", "General", "People"],
        c.removeBackground ? c.subject : "Keep",
      )}
      <button
        className="quiet"
        title="Restore batch settings for these photos"
        onClick={() => apply({ engine: undefined, background: undefined })}
        disabled={!items.some((p) => p.effects)}
      >
        <RotateCcw size={14} />
        Use batch
      </button>
      {clear && (
        <button className="quiet" onClick={clear}>
          Deselect all
        </button>
      )}
      <small>
        {!items.length
          ? "Select photos to apply effects."
          : single
            ? "Applies to both sizes."
            : "Changes apply to all selected photos, including hidden ones."}{" "}
        Choose General for objects or People for portraits. PNG and WebP
        preserve transparency.
      </small>
    </fieldset>
  );
}
