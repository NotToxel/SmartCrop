import { useState, type ReactNode } from "react";
import { RotateCcw, X, Download, ChevronDown } from "lucide-react";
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
  hiddenCount,
  clear,
  canExport,
  onExport,
  visibleControl,
  apply,
  c,
}: {
  items: Photo[];
  hiddenCount: number;
  clear: () => void;
  canExport: boolean;
  onExport: () => void;
  visibleControl: ReactNode;
  apply: (patch: Effects) => void;
  c: Config;
}) {
  const [expanded, expand] = useState(false);
  function field(
    key: keyof Effects,
    label: string,
    options: string[],
    fallback: string,
  ) {
    const values = new Set(items.map((p) => p.effects?.[key]));
    const inherited =
      "Default · " +
      (fallback === "Chosen resolution" ? "Output size" : fallback);
    const display = (v: string) =>
      key === "background" && v !== "Keep" ? "Remove · " + v : v;
    const current = items[0]?.effects?.[key];
    const value =
      values.size > 1 ? "Mixed" : current ? display(current) : inherited;
    return (
      <Select
        label={label}
        value={value}
        options={[inherited, ...options.map(display)]}
        onChange={(v) =>
          apply({
            [key]:
              v === inherited
                ? undefined
                : options.find((opt) => display(opt) === v),
          })
        }
      />
    );
  }
  return (
    <>
      <div className="selection">
        <strong>
          {items.length} selected
          {hiddenCount > 0 ? " · " + hiddenCount + " hidden" : ""}
        </strong>
        {visibleControl}
        <button
          className="expandEffects"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          Effects <ChevronDown size={13} />
        </button>
        <button
          className="primary exportPicked"
          disabled={!canExport}
          onClick={onExport}
          aria-label="Export selected"
        >
          <Download size={15} />
          Export<span>selected</span>
        </button>
        <button
          className="clearPicked"
          aria-label="Deselect all"
          title="Deselect all"
          onClick={clear}
        >
          <X size={17} />
        </button>
      </div>
      <fieldset className="effectBar" data-expanded={expanded}>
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
            title="Follow Output settings for these photos"
            onClick={() =>
              apply({
                engine: undefined,
                background: undefined,
                upscale: undefined,
              })
            }
          >
            <RotateCcw size={14} />
            Reset effects
          </button>
        )}
      </fieldset>
    </>
  );
}
