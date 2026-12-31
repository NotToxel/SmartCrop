import {
  ChevronDown,
  ScanFace,
  Crop as CropIcon,
  Scissors,
  Sparkles,
  Eye,
  RotateCcw,
} from "lucide-react";
import {
  type Config,
  type Photo,
  type Crop,
  type Effects,
  dimensions,
  engines,
  outputSettings,
  targets,
  clamp,
  frame,
} from "./crop";
import { Toggle, Slider, Num } from "./Settings";

export const modes = [
  "Adjust crops",
  "Resize only",
  "Background only",
  "Preview output",
];
export function QuickTools({
  handles,
  setHandles,
  ratioLock,
  lockRatio,
  slot,
  choose,
  compact,
  c,
  p,
  crops,
  edit,
  apply,
  change,
}: {
  handles: boolean;
  setHandles: (b: boolean) => void;
  ratioLock: boolean;
  lockRatio: (b: boolean) => void;
  slot: string;
  choose: (slot: string) => void;
  compact: boolean;
  c: Config;
  p: Photo;
  crops: Crop[];
  edit: (v: Partial<Photo>) => void;
  apply: (v: Effects) => void;

  change: (v: number) => void;
}) {
  const effective = outputSettings(c, p.effects);

  const t = crops.find((crop) => crop.key === slot) ?? crops[0];
  if (!t) return null;
  const key = t.key,
    custom = p.edits?.[key],
    zoom = custom?.zoom ?? 100;
  function adjust(value: { w?: number; h?: number; zoom?: number }) {
    const edits = {
      ...p.edits,
      [key]: { ...custom, bounds: undefined, ...value },
    };
    const next = frame({ ...p, edits }, c, key)!;
    const center = p.manual[key];
    edit({
      edits,
      manual: center
        ? {
            ...p.manual,
            [key]: {
              x: clamp(t.x + (t.w - next.w) / 2, 1 - next.w),
              y: clamp(t.y + (t.h - next.h) / 2, 1 - next.h),
            },
          }
        : p.manual,
    });
  }
  function options(
    title: string,
    field: keyof Effects,
    choices: string[],
    batch: string,
  ) {
    const active = p.effects?.[field];
    return (
      <div className="options" role="group" aria-label={title}>
        <div className="row">
          <strong>{title}</strong>
          <button
            aria-pressed={!active}
            onClick={() => apply({ [field]: undefined })}
          >
            Default · {batch}
          </button>
        </div>
        <div>
          {choices.map((v) => (
            <button
              key={v}
              aria-pressed={active === v}
              onClick={() => apply({ [field]: v })}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="quickTools">
      <h3>
        <CropIcon />
        Custom crop {compact ? " · " + key : ""}
        <Toggle
          name="Custom crop"
          on={handles}
          change={() => {
            setHandles(!handles);
            change(0);
          }}
        />
      </h3>
      {handles && (
        <>
          <div className="row">
            <strong>Lock ratio</strong>
            <Toggle
              name="Lock ratio"
              on={ratioLock}
              change={() => lockRatio(!ratioLock)}
            />
          </div>
          <small>
            {ratioLock
              ? "Drag an edge or corner to zoom at the current ratio."
              : "Drag freely. Dimensions follow the selected source pixels."}
          </small>
        </>
      )}
      {!compact && (
        <div className="slotTabs">
          {crops.map((a) => (
            <button
              key={a.key}
              aria-pressed={key === a.key}
              onClick={() => {
                choose(a.key);
                change(0);
              }}
            >
              {a.key}
            </button>
          ))}
        </div>
      )}
      <div className="customDims">
        {(["w", "h"] as const).map((k) => (
          <Num
            key={k}
            label={k === "w" ? "Width" : "Height"}
            value={custom?.[k] ?? c[key][k]}
            change={(v) => {
              change(0);
              adjust({ [k]: v });
            }}
          />
        ))}
      </div>
      <Slider
        label="Zoom"
        value={zoom}
        min={100}
        max={500}
        change={(zoom) => {
          change(0);
          adjust({ zoom });
        }}
        initial={100}
      />
      <small>
        Drag to position this crop. Output {dimensions(t, c).w} ×{" "}
        {dimensions(t, c).h} px
      </small>
      {!!t.detected.length && (
        <details className="faceChoices">
          <summary>
            <ScanFace />
            Faces to include · {t.faces.length}/{t.detected.length}
            <ChevronDown />
          </summary>
          <small>
            Choose who counts for both sizes. Manual crops stay in place.
          </small>
          <div>
            {t.detected.map((face, i) => {
              const included = t.faces.includes(face);
              const side = Math.max(face.w * p.w, face.h * p.h) * 1.5;
              const x = (face.x + face.w / 2) * p.w - side / 2,
                y = (face.y + face.h / 2) * p.h - side / 2;
              return (
                <button
                  key={i}
                  aria-label={"Include face " + (i + 1)}
                  aria-pressed={included}
                  onClick={() => {
                    const ignored = included
                      ? [...(p.ignored ?? []), face]
                      : (p.ignored ?? []).filter((f) => f !== face);
                    edit({ ignored: ignored.length ? ignored : undefined });
                    change(0);
                  }}
                >
                  <svg
                    aria-hidden="true"
                    viewBox={[x, y, side, side].join(" ")}
                  >
                    <image
                      href={p.src}
                      width={p.w}
                      height={p.h}
                      preserveAspectRatio="none"
                    />
                  </svg>
                </button>
              );
            })}
          </div>
          {!!p.ignored?.length && (
            <button onClick={() => edit({ ignored: undefined })}>
              <RotateCcw size={14} />
              Include all faces
            </button>
          )}
        </details>
      )}
      <h3>
        <Sparkles />
        Resize &amp; AI upscale
      </h3>
      {options("Photo resize", "engine", engines, c.engine)}
      {effective.engine === "AI upscale" &&
        options("Upscale to", "upscale", targets, c.upscale)}
      <small>
        {effective.engine === "AI upscale"
          ? effective.upscale === "Chosen resolution"
            ? "Exports the exact size above. AI runs only for enlargement."
            : effective.upscale +
              " uses the cropped source pixels. Select Chosen resolution for exact dimensions."
          : effective.engine === "Pica"
            ? "Sharpens edges and fine detail."
            : "Fast browser smoothing at the chosen size."}
      </small>
      <h3>
        <Scissors />
        Background
      </h3>
      {options(
        "Photo background",
        "background",
        ["Keep", "General", "People"],
        c.removeBackground ? c.subject : "Keep",
      )}
      <small>
        General isolates objects. People keeps portraits. Use PNG or WebP for
        transparency.
      </small>
      {p.effects && (
        <button
          className="quiet"
          onClick={() =>
            apply({
              engine: undefined,
              background: undefined,
              upscale: undefined,
            })
          }
        >
          <RotateCcw />
          Reset effects
        </button>
      )}
    </div>
  );
}
export function PreviewModes({
  mode,
  change,
  c,
  p,
}: {
  mode: number;
  change: (mode: number) => void;
  c: Config;
  p: Photo;
}) {
  const settings = outputSettings(c, p.effects);
  const effects = [
    settings.engine +
      (settings.engine === "AI upscale" ? " · " + settings.upscale : ""),
    settings.removeBackground
      ? settings.subject + " cutout"
      : "Original background",
    c.watermark && "Watermark",
    c.border && "Border",
    c.format,
  ].filter(Boolean);
  return (
    <>
      <div className="previewModes">
        {modes.map((name, i) => (
          <button key={i} aria-pressed={mode === i} onClick={() => change(i)}>
            {i === 3 && <Eye />}
            {name}
          </button>
        ))}
      </div>
      <small className="scope">
        {
          [
            "Adjust framing for each size. Resize and background choices apply to this photo.",
            effects[0] + " · Original background, no watermark or border",
            effects[1] + " · Browser resize, no watermark or border",
            effects.join(" · "),
          ][mode]
        }
      </small>
    </>
  );
}
