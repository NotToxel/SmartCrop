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
    ["Stories & Reels · 9:16", 1080, 1920],
    ["Social post · 4:5", 1080, 1350],
    ["Square · 1:1", 1080, 1080],
    ["Photo · 2:3", 1200, 1800],
    ["Portrait · 3:4", 1536, 2048],
    ["Pin · 2:3", 1000, 1500],
    ["Phone · 9:19.5", 1170, 2535],
    ["A4 · 300 ppi", 2480, 3508],
  ],
  Landscape: [
    ["Full HD · 1080p", 1920, 1080],
    ["QHD · 1440p", 2560, 1440],
    ["4K UHD", 3840, 2160],
    ["HD thumbnail · 16:9", 1280, 720],
    ["Link preview · 1.91:1", 1200, 630],
    ["Square · 1:1", 1080, 1080],
    ["Photo · 3:2", 1800, 1200],
    ["Tablet · 4:3", 2048, 1536],
    ["Laptop · 16:10", 2560, 1600],
    ["Ultrawide", 3440, 1440],
    ["Profile banner · 3:1", 1500, 500],
    ["A4 · 300 ppi", 3508, 2480],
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
  unit = "%",
}: {
  label: string;
  value: number;
  change: (n: number) => void;
  min?: number;
  unit?: string;
  max?: number;
}) {
  return (
    <label className="slider">
      {label}
      <b>
        {value}
        {unit}
      </b>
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
  const [logoError, setLogoError] = useState("");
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
    k: "watermark" | "border" | "rename" | "all" | "removeBackground",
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
            <section>
              <h3>Resize engine</h3>
              <Select
                label="Resize engine"
                options={["Browser", "Lanczos", "AI upscale"]}
                value={c.engine}
                onChange={(engine) => update({ engine })}
              />
              <p>
                {c.engine === "Browser"
                  ? "Fast, high-quality browser resizing."
                  : c.engine === "Lanczos"
                    ? "Use ImageMagick for sharp, detailed resizing."
                    : "Enhance enlargements locally with a 3× model. Output stays at the selected size. Smaller outputs use Lanczos. Large batches can take longer."}
              </p>
            </section>
            {block(
              "Remove background",
              "removeBackground",
              <p>
                AI isolates the main subject. PNG and WebP keep transparency.
                JPEG uses white.
              </p>,
            )}
            {block(
              "Watermark",
              "watermark",
              <>
                <Select
                  label="Watermark type"
                  options={["Text", "Profile link", "Image"]}
                  value={c.markType}
                  onChange={(markType) =>
                    update(
                      markType === "Profile link"
                        ? {
                            markType,
                            position: "Bottom right",
                            tiled: false,
                            angle: 0,
                          }
                        : { markType },
                    )
                  }
                />
                {c.markType === "Image" ? (
                  <>
                    <input
                      aria-label="Watermark image"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          if (
                            !["image/png", "image/jpeg", "image/webp"].includes(
                              file.type,
                            )
                          )
                            throw Error();
                          const bitmap = await createImageBitmap(file);
                          const el = document.createElement("canvas"),
                            scale = Math.min(
                              1,
                              2048 / Math.max(bitmap.width, bitmap.height),
                            );
                          el.width = Math.max(
                            1,
                            Math.round(bitmap.width * scale),
                          );
                          el.height = Math.max(
                            1,
                            Math.round(bitmap.height * scale),
                          );
                          el.getContext("2d")!.drawImage(
                            bitmap,
                            0,
                            0,
                            el.width,
                            el.height,
                          );
                          bitmap.close();
                          update({ logo: el.toDataURL() });
                          setLogoError("");
                        } catch {
                          setLogoError(
                            "Choose a valid PNG, JPEG or WebP image.",
                          );
                        }
                      }}
                    />
                    {logoError && <p role="alert">{logoError}</p>}
                    {c.logo && <img src={c.logo} alt="Watermark image" />}
                    <p>Image watermarks last for this session.</p>
                    <Slider
                      label="Logo width"
                      min={1}
                      value={c.logoWidth}
                      change={(logoWidth) => update({ logoWidth })}
                    />
                  </>
                ) : (
                  <>
                    {c.markType === "Text" ? (
                      <input
                        placeholder="Watermark text"
                        aria-label="Watermark text"
                        value={c.caption}
                        onChange={(e) => update({ caption: e.target.value })}
                      />
                    ) : (
                      <>
                        <input
                          aria-label="BeReal username"
                          placeholder="BeReal username"
                          autoComplete="off"
                          value={c.handle}
                          onChange={(e) =>
                            update({ handle: e.target.value.replace(/^@/, "") })
                          }
                        />
                        <p>bere.al/{c.handle || "username"}</p>
                      </>
                    )}
                    <Select
                      label="Font"
                      options={[
                        "Sans-serif",
                        "Serif",
                        "Monospace",
                        "Cursive",
                        "Georgia",
                        "Verdana",
                      ]}
                      value={c.font}
                      onChange={(font) => update({ font })}
                    />
                    <label>
                      Text color
                      <input
                        type="color"
                        aria-label="Text color"
                        value={c.ink}
                        onChange={(e) => update({ ink: e.target.value })}
                      />
                    </label>
                    <Slider
                      label="Text size"
                      min={8}
                      max={500}
                      unit=" px"
                      value={c.size}
                      change={(size) => update({ size })}
                    />
                  </>
                )}
                <h3>
                  Repeat across image
                  <Toggle
                    name="Repeat across image"
                    on={c.tiled}
                    change={() => update({ tiled: !c.tiled })}
                  />
                </h3>
                {c.tiled ? (
                  <Slider
                    label="Spacing"
                    min={24}
                    max={500}
                    unit=" px"
                    value={c.spacing}
                    change={(spacing) => update({ spacing })}
                  />
                ) : (
                  <>
                    <Select
                      label="Position"
                      options={[
                        "Top left",
                        "Top center",
                        "Top right",
                        "Middle left",
                        "Center",
                        "Middle right",
                        "Bottom left",
                        "Bottom center",
                        "Bottom right",
                      ]}
                      value={c.position}
                      onChange={(position) => update({ position })}
                    />
                    <Slider
                      label="Inset"
                      max={40}
                      value={c.inset}
                      change={(inset) => update({ inset })}
                    />
                  </>
                )}
                <Slider
                  label="Angle"
                  min={-180}
                  max={180}
                  unit="°"
                  value={c.angle}
                  change={(angle) => update({ angle })}
                />
                <Slider
                  label="Opacity"
                  value={c.opacity}
                  change={(opacity) => update({ opacity })}
                />
                <p>
                  Text size and spacing scale with the short edge from 1080 px.
                </p>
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
