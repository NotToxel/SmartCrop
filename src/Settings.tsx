import { useState, type ReactNode } from "react";
import {
  Smartphone,
  Monitor,
  ScanFace,
  SlidersHorizontal,
  RotateCcw,
  Crop,
  ChevronDown,
  FileOutput,
  ArrowLeftRight,
  ShieldCheck,
} from "lucide-react";
import { keys, clamp, type Config, type Key } from "./crop";
const presets = {
  Portrait: [
    ["Galaxy S24", 1080, 2340],
    ["Galaxy S24+ / Ultra", 1440, 3120],
    ["Tall 9:16", 2052, 3648],
  ],
  Landscape: [
    ["Full HD · 1080p", 1920, 1080],
    ["QHD · 1440p", 2560, 1440],
    ["4K UHD", 3840, 2160],
  ],
} as const;
export function Select({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (s: string) => void;
}) {
  return (
    <div className="select">
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      <ChevronDown size={15} />
    </div>
  );
}
function Num({
  label,
  value,
  change,
  max = 8192,
}: {
  label: string;
  value: number;
  change: (n: number) => void;
  max?: number;
}) {
  return (
    <label>
      {label}
      <div className="num">
        <input
          aria-label={label}
          key={value}
          type="number"
          min="1"
          max={max}
          defaultValue={value}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={(e) => {
            const n = clamp(Math.round(+e.target.value) || value, max, 1);
            e.target.value = String(n);
            change(n);
          }}
        />
        {label !== "Starting number" && <span>px</span>}
      </div>
    </label>
  );
}
function Toggle({
  name,
  on,
  change,
}: {
  name: string;
  on: boolean;
  change: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={name}
      aria-checked={on}
      onClick={change}
    />
  );
}
function Slider({
  label,
  value,
  change,
  min = 0,
  max = 100,
}: {
  label: string;
  value: number;
  change: (n: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <label className="slider">
      {label}
      <b>{value}%</b>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => change(+e.target.value)}
      />
    </label>
  );
}
export function Settings({
  c,
  update,
  resetDrags,
  reset,
}: {
  c: Config;
  update: (p: Partial<Config>) => void;
  resetDrags: () => void;
  reset: () => void;
}) {
  const [tab, set] = useState("Sizes");
  function size(k: Key) {
    const s = c[k],
      opts = presets[k],
      names = opts.map((o) => o[0] as string);
    const patch = (v: Partial<typeof s>) => update({ [k]: { ...s, ...v } });
    return (
      <section key={k}>
        <h3>
          <i className={k}>{k === "Portrait" ? <Smartphone /> : <Monitor />}</i>
          {k}
          <Toggle
            name={k}
            on={s.enabled}
            change={() => patch({ enabled: !s.enabled })}
          />
        </h3>
        {s.enabled && (
          <>
            <Select
              label={k + " preset"}
              options={[...names, "Custom"]}
              value={
                s.custom
                  ? "Custom"
                  : (names[
                      opts.findIndex((o) => o[1] === s.w && o[2] === s.h)
                    ] ?? "Custom")
              }
              onChange={(v) => {
                const o = opts[names.indexOf(v)];
                if (o) patch({ custom: false, w: o[1], h: o[2] });
                else patch({ custom: true });
              }}
            />
            <div className="dims">
              <Num label="Width" value={s.w} change={(w) => patch({ w })} />
              <button
                title={"Swap " + k + " dimensions"}
                onClick={() => patch({ w: s.h, h: s.w })}
              >
                <ArrowLeftRight size={15} />
              </button>
              <Num label="Height" value={s.h} change={(h) => patch({ h })} />
            </div>
          </>
        )}
      </section>
    );
  }
  function block(
    name: string,
    k: "watermark" | "border" | "rename" | "all",
    body?: ReactNode,
  ) {
    return (
      <section>
        <h3>
          {name}
          <Toggle name={name} on={c[k]} change={() => update({ [k]: !c[k] })} />
        </h3>
        {c[k] && body}
      </section>
    );
  }
  return (
    <aside>
      <div className="settings-title">
        <h2>Crop settings</h2>
        <button className="quiet" onClick={reset}>
          <RotateCcw size={14} />
          Reset
        </button>
      </div>
      <nav>
        {[
          ["Sizes", Crop],
          ["Framing", ScanFace],
          ["Output", FileOutput],
        ].map(([name, Icon]) => (
          <button
            key={String(name)}
            className={tab === name ? "active" : ""}
            onClick={() => set(String(name))}
          >
            <Icon size={16} />
            {String(name)}
          </button>
        ))}
      </nav>
      <div className="controls">
        {tab === "Sizes" ? (
          <>
            {keys.map(size)}
            <div className="stack">
              <h3>
                <SlidersHorizontal />
                Orientation routing
              </h3>
              <Select
                label="Orientation routing"
                options={["Smart match", "Match strictly", "Crop both"]}
                value={c.route}
                onChange={(route) => update({ route })}
              />
              <p>
                {c.route === "Smart match"
                  ? "Match each photo to its orientation. Square photos use both sizes."
                  : c.route === "Match strictly"
                    ? "Only matching orientations are cropped. Square photos are skipped."
                    : "Create every enabled size for each photo."}
              </p>
            </div>
            <details>
              <summary>
                <ShieldCheck />
                Face cut protection
                <ChevronDown />
              </summary>
              {keys.map((k) => (
                <Slider
                  key={k}
                  label={k + " minimum fit"}
                  value={c[k].min}
                  change={(min) => update({ [k]: { ...c[k], min } })}
                />
              ))}
              <p>
                Skip a crop when it includes less than this much of any detected
                face.
              </p>
            </details>
          </>
        ) : tab === "Framing" ? (
          <>
            <section>
              <h3>Face detection</h3>
              <Select
                label="Detection range"
                options={["Auto", "Close-up", "Group"]}
                value={c.range}
                onChange={(range) => update({ range })}
              />
              <p>
                Auto balances speed and accuracy. Group checks two scales for
                small or distant faces. Close-up uses a faster, smaller scan.
              </p>
              <Slider
                label="Minimum confidence"
                min={20}
                value={c.confidence}
                change={(confidence) => update({ confidence })}
              />
            </section>
            {block(
              "Keep everyone in frame",
              "all",
              <p>Try to fit all faces before favoring larger faces.</p>,
            )}
            <section>
              <Slider
                label="Favor closer faces"
                value={c.weight}
                change={(weight) => update({ weight })}
              />
              <Slider
                label="Headroom"
                max={40}
                value={c.head}
                change={(head) => update({ head })}
              />
              <Slider
                label="Safety margin"
                max={40}
                value={c.margin}
                change={(margin) => update({ margin })}
              />
            </section>
            <button className="outline" onClick={resetDrags}>
              Reset manual crops
            </button>
          </>
        ) : (
          <>
            <section>
              <h3>File format</h3>
              <Select
                label="File format"
                value={c.format}
                options={["Original", "JPEG", "PNG", "WebP"]}
                onChange={(format) => update({ format })}
              />
              {c.format === "Original" && (
                <p>Keep JPEG, PNG and WebP. Convert other formats to JPEG.</p>
              )}
              {c.format !== "PNG" && (
                <Slider
                  label="Quality"
                  value={c.quality}
                  min={1}
                  change={(quality) => update({ quality })}
                />
              )}
            </section>
            {block(
              "Watermark",
              "watermark",
              <>
                <input
                  aria-label="Watermark text"
                  value={c.caption}
                  onChange={(e) => update({ caption: e.target.value })}
                />
                <Select
                  label="Position"
                  options={[
                    "Top left",
                    "Top center",
                    "Top right",
                    "Center",
                    "Bottom left",
                    "Bottom center",
                    "Bottom right",
                  ]}
                  value={c.position}
                  onChange={(position) => update({ position })}
                />
                <Slider
                  label="Opacity"
                  value={c.opacity}
                  change={(opacity) => update({ opacity })}
                />
                <Num
                  label="Font size"
                  value={c.size}
                  max={500}
                  change={(size) => update({ size })}
                />
              </>,
            )}
            {block(
              "Border",
              "border",
              <>
                <input
                  type="color"
                  aria-label="Border color"
                  value={c.color}
                  onChange={(e) => update({ color: e.target.value })}
                />
                <Num
                  label="Thickness"
                  value={c.thickness}
                  max={500}
                  change={(thickness) => update({ thickness })}
                />
              </>,
            )}
            {block(
              "Rename files",
              "rename",
              <>
                <input
                  aria-label="Naming pattern"
                  value={c.pattern}
                  onChange={(e) => update({ pattern: e.target.value })}
                />
                <p>Use ORIGINAL-NAME for the name and xxx for the sequence.</p>
                <Num
                  label="Starting number"
                  value={c.start}
                  max={999999}
                  change={(start) => update({ start })}
                />
                <p>
                  {c.pattern
                    .replaceAll("ORIGINAL-NAME", "photo")
                    .replaceAll("xxx", String(c.start).padStart(3, "0"))}
                </p>
              </>,
            )}
          </>
        )}
      </div>
    </aside>
  );
}
