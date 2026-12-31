import { useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  targets,
  engines,
  type Effects,
  type Photo,
  type Config,
} from "./crop";
import { Select } from "./Settings";

export function PhotoEffects({
  items,
  apply,
  c,
  hiddenCount = 0,
  single = false,
  clear,
}: {
  items: Photo[];
  apply: (patch: Effects) => void;
  c: Config;
  hiddenCount?: number;
  single?: boolean;
  clear?: () => void;
}) {
  const [expanded, expand] = useState(false);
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
    <fieldset className="effectBar" data-expanded={expanded}>
      <strong>
        {single
          ? "This photo"
          : items.length +
            " selected" +
            (hiddenCount ? " (" + hiddenCount + " hidden)" : "")}
      </strong>
      <button
        className="expandEffects"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
      >
        {expanded ? "Hide effects" : "Effects"}
      </button>
      {field("engine", "Photo resize", engines, c.engine)}
      {items.some((p) => (p.effects?.engine ?? c.engine) === "AI upscale") &&
        field("upscale", "Upscale to", targets, c.upscale)}
      {field(
        "background",
        "Photo background",
        ["Keep", "General", "People"],
        c.removeBackground ? c.subject : "Keep",
      )}
      {items.some((p) => p.effects) && (
        <button
          className="quiet"
          title="Restore batch settings for these photos"
          onClick={() =>
            apply({
              engine: undefined,
              background: undefined,
              upscale: undefined,
            })
          }
        >
          <RotateCcw size={14} />
          Use batch
        </button>
      )}
      {clear && (
        <button className="quiet" onClick={clear}>
          Deselect all
        </button>
      )}
      {single && (
        <small>Applies to both sizes. Batch uses Output settings.</small>
      )}
    </fieldset>
  );
}
