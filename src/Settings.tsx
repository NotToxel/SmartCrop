import { enhance } from "./enhance";
import { DecorationPreview } from "./DecorationPreview";
import { menuChoice, type Choice } from "./menuChoice";
import { device } from "./device";
import {
  aspectRatio,
  filename,
  formatFor,
  uniqueName,
  tokens,
  type Crop as Job,
} from "./crop";
import { hint } from "./Guide";
import { useId, useEffect, useState, useRef, type ReactNode } from "react";
import {
  Smartphone,
  Monitor,
  ScanFace,
  SlidersHorizontal,
  RotateCcw,
  Crop,
  Check,
  ChevronDown,
  FileOutput,
  ArrowLeftRight,
  ShieldCheck,
} from "lucide-react";
import {
  targets,
  defaults,
  engines,
  keys,
  clamp,
  type Config,
  type Key,
} from "./crop";
const presets = {
  Portrait: [
    ["Galaxy S24", 1080, 2340],
    ["Galaxy S24+ / Ultra", 1440, 3120],
    ["4K vertical · 9:16", 2160, 3840],
    ["Vertical HD · 9:16", 720, 1280],
    ["Tablet · 10:16", 1600, 2560],
    ["Print 5 × 7 · 5:7", 1500, 2100],
    ["Print 8 × 10 · 4:5", 2400, 3000],
    ["Stories & Reels · 9:16", 1080, 1920],
    ["Social post · 4:5", 1080, 1350],
    ["Square · 1:1", 1080, 1080],
    ["Print 4 × 6 · 2:3", 1200, 1800],
    ["Classic portrait · 3:4", 1536, 2048],
    ["Pinterest pin · 2:3", 1000, 1500],
    ["Tall wallpaper · 9:19.5", 1170, 2535],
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
    ["WUXGA · 16:10", 1920, 1200],
    ["Wide HD · 16:10", 1280, 800],
    ["Wide UHD · 16:10", 3840, 2400],
    ["Ultrawide", 3440, 1440],
    ["Profile banner · 3:1", 1500, 500],
    ["A4 · 300 ppi", 3508, 2480],
  ],
} as const;
const common: Record<Key, string[]> = {
  Portrait: [
    "Stories & Reels · 9:16",
    "Social post · 4:5",
    "Square · 1:1",
    "Classic portrait · 3:4",
    "Print 4 × 6 · 2:3",
    "Galaxy S24",
  ],
  Landscape: [
    "Full HD · 1080p",
    "4K UHD",
    "QHD · 1440p",
    "Laptop · 16:10",
    "Photo · 3:2",
    "HD thumbnail · 16:9",
  ],
};
function PresetPicker({
  slot,
  size,
  choose,
}: {
  slot: Key;
  size: Config[Key];
  choose: (name: string) => void;
}) {
  const { button, body, close } = usePanel();
  const [expanded, expand] = useState(false);
  const [opened, markOpen] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  const presetsForSlot = presets[slot];
  const active =
    presetsForSlot.find(([name]) => name === size.preset)?.[0] ?? "Custom";
  const popular = common[slot];
  const extra = presetsForSlot.filter(([name]) => !popular.includes(name));
  const label = slot + " preset";
  const ratio =
    active.match(/ · (16:10|10:16|9:19.5)$/)?.[1] ??
    aspectRatio(size.w, size.h);
  const isExtra = extra.some(([name]) => name === active);
  function option(name: string) {
    const preset = presetsForSlot.find(([n]) => n === name);
    const w = preset?.[1] ?? size.w,
      h = preset?.[2] ?? size.h;
    return (
      <button
        key={name}
        aria-pressed={name === active}
        onClick={() => {
          choose(name);
          close();
          button.ref.current?.focus({ preventScroll: true });
        }}
      >
        {previewSize(w, h).icon}
        <span>
          {name}
          <small>
            {w} × {h} px
          </small>
        </span>
        {name === active && <Check size={16} />}
      </button>
    );
  }
  return (
    <div className="select">
      <div className="fieldName choiceHeading">
        {label}
        <span className="ratioBadge" aria-label={"Aspect ratio " + ratio}>
          {ratio}
        </span>
      </div>
      <button
        {...button}
        className="presetTrigger"
        aria-expanded={opened}
        aria-label={label}
        {...hint(label)}
        aria-description={active + ", " + size.w + " × " + size.h + " px"}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            body.ref.current?.showPopover();
          }
        }}
      >
        {previewSize(size.w, size.h).icon}
        {active}
        <ChevronDown size={15} />
      </button>
      <div
        {...body}
        className="presetList"
        role="group"
        aria-label={slot + " sizes"}
        onToggle={(e) => {
          const open = e.currentTarget.matches(":popover-open");
          markOpen(open);
          expand(open && isExtra);
          if (open)
            requestAnimationFrame(() => {
              const el = body.ref.current;
              if (!el?.matches(":popover-open")) return;
              const selected = el.querySelector<HTMLButtonElement>(
                "[aria-pressed=true]",
              );
              el.scrollTop = 0;
              selected?.focus({ preventScroll: true });
              selected?.scrollIntoView({ block: "nearest" });
            });
        }}
        onBlur={(e) => {
          if (
            e.relatedTarget &&
            !e.currentTarget.contains(e.relatedTarget) &&
            e.relatedTarget !== button.ref.current
          )
            close();
        }}
        onKeyDown={(e) => {
          const buttons = Array.from(
            e.currentTarget.querySelectorAll("button"),
          );
          const i = buttons.indexOf(e.target as HTMLButtonElement);
          const next =
            e.key === "Home"
              ? 0
              : e.key === "End"
                ? buttons.length - 1
                : e.key === "ArrowDown"
                  ? (i + 1) % buttons.length
                  : e.key === "ArrowUp"
                    ? (i + buttons.length - 1) % buttons.length
                    : -1;
          if (next !== -1) {
            e.preventDefault();
            buttons[next].focus();
          } else if (
            e.key.length === 1 &&
            /^[a-z0-9]$/i.test(e.key) &&
            !e.ctrlKey &&
            !e.metaKey
          ) {
            const ordered = buttons
              .slice(i + 1)
              .concat(buttons.slice(0, i + 1));
            ordered
              .find((b) =>
                b.textContent?.toLowerCase().startsWith(e.key.toLowerCase()),
              )
              ?.focus();
          }
        }}
      >
        {popular.map(option)}
        {option("Custom")}
        <button
          className="morePresets"
          ref={more}
          aria-expanded={expanded}
          onClick={() => {
            expand(!expanded);
            requestAnimationFrame(() => {
              const panel = body.ref.current;
              if (panel)
                panel.scrollTop = expanded
                  ? 0
                  : (more.current?.offsetTop ?? 0) - 6;
            });
          }}
        >
          {expanded ? "Fewer options" : "More options"}
          <ChevronDown size={15} />
        </button>
        {expanded && extra.map(([name]) => option(name))}
      </div>
    </div>
  );
}
function Restore({
  label,
  action,
  value,
}: {
  label: string;
  action: () => void;
  value?: string;
}) {
  return (
    <button
      type="button"
      className="restore"
      aria-label={"Reset " + label}
      title={"Reset " + label + (value ? " to " + value : "")}
      onClick={action}
    >
      <RotateCcw size={13} />
    </button>
  );
}
function previewSize(w: number, h: number): Choice {
  const max = Math.max(w, h);
  const width = Math.max(2, (w / max) * 26),
    height = Math.max(2, (h / max) * 26);
  const ratio = aspectRatio(w, h);
  return {
    badge: ratio,
    detail: w + " × " + h + " px  ·  " + ratio,
    icon: (
      <svg
        className="ratioFrame"
        aria-hidden="true"
        viewBox="0 0 32 32"
        width="30"
        height="30"
      >
        <g
          transform={
            "translate(" + (32 - width) / 2 + " " + (32 - height) / 2 + ")"
          }
        >
          <rect
            width={width}
            height={height}
            rx={Math.min(2, width / 3, height / 3)}
            fill="currentColor"
            fillOpacity=".09"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          {Math.min(width, height) > 7 &&
            [1 / 3, 2 / 3].map((t) => (
              <path
                key={t}
                d={
                  "M" +
                  width * t +
                  " 0v" +
                  height +
                  " M0 " +
                  height * t +
                  "h" +
                  width
                }
                stroke="currentColor"
                strokeOpacity=".35"
                strokeWidth=".8"
              />
            ))}
        </g>
      </svg>
    ),
  };
}
export function Select({
  label,
  value,
  options,
  initial,
  onChange,
}: {
  label: string;
  value: string;
  initial?: string;
  options: string[];
  onChange: (s: string) => void;
}) {
  const appearance = (option: string) => menuChoice(label, option);
  const current = appearance(value);
  return (
    <div className={current ? "select illustrated" : "select"}>
      {![
        "Sort by",
        "Filter",
        "Orientation",
        "Preview sizes",
        "Orientation routing",
        "File format",
        "Resize engine",
      ].includes(label) && (
        <div className="fieldName choiceHeading">{label}</div>
      )}
      <div className="selectLine">
        <div className="selectBox">
          {current && (
            <span className="activeSymbol" aria-hidden="true">
              {current.icon}
            </span>
          )}
          <select
            style={label === "Font" ? { fontFamily: value } : undefined}
            {...hint(label)}
            title={current?.detail ?? hint(label).title}
            aria-label={label}
            aria-description={
              current?.detail ?? hint(label)["aria-description"]
            }
            value={value}
            onChange={(e) => onChange(e.target.value)}
          >
            {value === "Mixed" && <option disabled>Mixed</option>}
            {options.map((s) => {
              const choice = appearance(s);
              if (!device.richMenus)
                return (
                  <option key={s} value={s}>
                    {s}
                  </option>
                );
              return (
                <option
                  key={s}
                  value={s}
                  aria-label={
                    choice?.detail ? s + ", " + choice.detail : undefined
                  }
                >
                  {choice && (
                    <span className="menuSymbol" aria-hidden="true">
                      {choice.icon}
                    </span>
                  )}
                  <span
                    className="optionText"
                    style={label === "Font" ? { fontFamily: s } : undefined}
                    data-detail={choice?.detail}
                  >
                    {choice?.title ?? s}
                  </span>
                </option>
              );
            })}
          </select>
          <ChevronDown size={15} />
        </div>
        {initial !== undefined && initial !== value && (
          <Restore
            label={label}
            value={initial}
            action={() => onChange(initial)}
          />
        )}
      </div>
    </div>
  );
}
type NumericProps = {
  label: string;
  value: number;
  change: (n: number) => void;
  min?: number;
  max?: number;
  unit?: string;
  initial?: number;
  paired?: boolean;
};
function NumberField({
  label,
  value,
  change,
  min = 1,
  max = 8192,
  unit = "px",
  paired = false,
}: NumericProps) {
  return (
    <div className="num">
      <input
        {...hint(label)}
        aria-label={paired ? label + " value" : label}
        type="number"
        inputMode={min < 0 ? "text" : "numeric"}
        min={min}
        max={max}
        key={value}
        defaultValue={value}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.currentTarget.value = String(value);
            e.currentTarget.blur();
          }
          if (e.key === "Enter") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const raw = e.currentTarget.valueAsNumber;
          const n = Number.isFinite(raw)
            ? clamp(Math.round(raw), max, min)
            : value;
          e.currentTarget.value = String(n);
          if (n !== value) change(n);
        }}
      />
      {unit && <span>{unit}</span>}
    </div>
  );
}
export function Num(props: NumericProps) {
  return (
    <div className="numeric">
      <span>{props.label}</span>
      {props.initial !== undefined && props.initial !== props.value && (
        <Restore
          label={props.label}
          value={String(props.initial)}
          action={() => props.change(props.initial!)}
        />
      )}
      <NumberField
        {...props}
        unit={props.label === "Starting number" ? "" : "px"}
      />
    </div>
  );
}
export function Toggle({
  disabled = false,
  name,
  on,
  change,
}: {
  disabled?: boolean;
  name: string;
  on: boolean;
  change: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      disabled={disabled}
      {...hint(name)}
      aria-label={name}
      aria-checked={on}
      onClick={change}
    />
  );
}
export function Slider({
  label,
  value,
  change,
  min = 0,
  max = 100,
  unit = "%",
  initial,
}: NumericProps) {
  return (
    <div className="slider">
      <div className="sliderTop">
        <span>{label}</span>
        <span className="sliderActions">
          {initial !== undefined && initial !== value && (
            <Restore
              label={label}
              value={initial + unit}
              action={() => change(initial)}
            />
          )}
          <NumberField paired {...{ label, value, change, min, max, unit }} />
        </span>
      </div>
      <input
        {...hint(label)}
        aria-label={label}
        aria-valuetext={value + unit}
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => change(+e.target.value)}
      />
    </div>
  );
}
export function Settings({
  importing,
  dirty,
  tasks,
  tab,
  set,
  c,
  update,
  resetDrags,
  reset,
}: {
  importing: boolean;
  dirty: boolean;
  tasks: Job[];
  tab: string;
  set: (value: string) => void;
  c: Config;
  update: (p: Partial<Config>) => void;
  resetDrags: () => void;
  reset: () => void;
}) {
  const [processing, processLogo] = useState(false);
  const job = useRef(0);
  useEffect(() => {
    if (!c.watermark || c.markType !== "Image") {
      job.current++;
      processLogo(false);
      setLogoError("");
    }
  }, [c.markType, c.watermark]);
  const [logoError, setLogoError] = useState("");
  function size(k: Key) {
    const s = c[k],
      opts = presets[k],
      names = opts.map((o) => o[0] as string);
    function choosePreset(name: string) {
      const o = opts[names.indexOf(name)];
      if (o) patch({ preset: name, w: o[1], h: o[2] });
      else patch({ preset: "" });
    }
    const patch = (v: Partial<typeof s>) => update({ [k]: { ...s, ...v } });
    return (
      <section key={k}>
        <h3>
          <i className={k}>{k === "Portrait" ? <Smartphone /> : <Monitor />}</i>
          {k}
          {(s.w !== defaults[k].w ||
            s.h !== defaults[k].h ||
            s.preset ||
            !s.enabled) && (
            <Restore
              label={k + " size"}
              action={() => patch({ ...defaults[k], min: s.min })}
            />
          )}
          <Toggle
            name={k}
            on={s.enabled}
            change={() => patch({ enabled: !s.enabled })}
          />
        </h3>
        {s.enabled && (
          <>
            <PresetPicker slot={k} size={s} choose={choosePreset} />
            <div className="dims">
              <Num
                label="Width"
                value={s.w}
                change={(w) => patch({ w, preset: "" })}
              />
              <button
                title={"Swap " + k + " dimensions"}
                onClick={() => patch({ preset: "", w: s.h, h: s.w })}
              >
                <ArrowLeftRight size={15} />
              </button>
              <Num
                label="Height"
                value={s.h}
                change={(h) => patch({ h, preset: "" })}
              />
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
          {k === "watermark" && c.watermark && (
            <Restore
              label="watermark settings"
              action={() =>
                update(
                  Object.fromEntries(
                    (
                      [
                        "markType",
                        "caption",
                        "originalLogo",
                        "markX",
                        "markY",
                        "logo",
                        "font",
                        "ink",
                        "position",
                        "size",
                        "opacity",
                        "inset",
                        "spacing",
                        "angle",
                        "tiled",
                        "logoWidth",
                      ] as const
                    ).map((field) => [field, defaults[field]]),
                  ),
                )
              }
            />
          )}
          {k === "removeBackground" && c.removeBackground && (
            <Restore
              label="background settings"
              action={() =>
                update({ boost: defaults.boost, subject: defaults.subject })
              }
            />
          )}
          {k === "border" && c.border && (
            <Restore
              label="border settings"
              action={() =>
                update({ color: defaults.color, thickness: defaults.thickness })
              }
            />
          )}
          {k === "rename" && c.rename && (
            <Restore
              label="filename settings"
              action={() => update(namingDefaults)}
            />
          )}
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
        {(dirty ||
          Object.keys(defaults).some((field) => {
            const key = field as keyof Config;
            const a = c[key],
              b = defaults[key];
            if (typeof b === "object" && typeof a === "object")
              return Object.entries(b).some(
                ([k, v]) => Reflect.get(a, k) !== v,
              );
            return a !== b;
          })) && (
          <button className="quiet" onClick={reset}>
            <RotateCcw size={14} />
            Reset all
          </button>
        )}
      </div>
      <nav>
        {[
          ["Sizes", Crop],
          ["Framing", ScanFace],
          ["Output", FileOutput],
        ].map(([name, Icon]) => (
          <button
            key={String(name)}
            aria-pressed={tab === name}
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
                initial={defaults.route}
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
            {c.scanFaces && (
              <details>
                <summary>
                  <ShieldCheck />
                  Face cut protection
                  <ChevronDown />
                </summary>
                <Select
                  label="Face priority"
                  value={c.faceRule}
                  initial={defaults.faceRule}
                  options={["Balanced", "Every face"]}
                  onChange={(faceRule) => update({ faceRule })}
                />
                {keys.map((k) => (
                  <Slider
                    key={k}
                    label={k + " minimum fit"}
                    initial={defaults[k].min}
                    value={c[k].min}
                    change={(min) => update({ [k]: { ...c[k], min } })}
                  />
                ))}
                <p>
                  {c.faceRule === "Every face"
                    ? "Each face must meet the minimum. A missing face scores 0%."
                    : "Fit measures the share of total face area inside the crop. Smaller faces have less influence."}{" "}
                  Manual moves and explicit keep or skip choices take priority.
                </p>
              </details>
            )}
          </>
        ) : tab === "Framing" ? (
          <>
            <section>
              <h3>
                AI subject framing
                <Toggle
                  name="AI subject framing"
                  on={c.autoFocus}
                  change={() => update({ autoFocus: !c.autoFocus })}
                />
              </h3>
              <p>
                {c.scanFaces
                  ? "Look for a subject when no face qualifies."
                  : "Look for a subject in every photo."}{" "}
                Manual crops take priority. Runs locally and adds processing
                time.
              </p>
            </section>
            <section>
              <h3>
                Face scanning
                <Toggle
                  disabled={importing}
                  name="Face scanning"
                  on={c.scanFaces}
                  change={() => update({ scanFaces: !c.scanFaces })}
                />
              </h3>
              {!c.scanFaces ? (
                <p>
                  {c.autoFocus
                    ? "AI subject framing now applies to every photo."
                    : "Photos start centered. Drag them to adjust."}{" "}
                  Turn on to check existing photos for faces.
                </p>
              ) : (
                <>
                  <Select
                    label="Detection range"
                    options={["Auto", "Close-up", "Group"]}
                    initial={defaults.range}
                    value={c.range}
                    onChange={(range) => update({ range })}
                  />
                  <p>
                    Auto balances speed and accuracy. Group checks two scales
                    for small or distant faces. Close-up uses a faster, smaller
                    scan.
                  </p>
                  <Slider
                    label="Minimum confidence"
                    min={20}
                    initial={defaults.confidence}
                    value={c.confidence}
                    change={(confidence) => update({ confidence })}
                  />
                </>
              )}
            </section>
            {c.scanFaces && (
              <>
                {block(
                  "Keep everyone in frame",
                  "all",
                  <p>Try to fit all faces before favoring larger faces.</p>,
                )}
                <section>
                  <Slider
                    label="Favor closer faces"
                    initial={defaults.weight}
                    value={c.weight}
                    change={(weight) => update({ weight })}
                  />
                  <Slider
                    label="Headroom"
                    max={40}
                    initial={defaults.head}
                    value={c.head}
                    change={(head) => update({ head })}
                  />
                  <Slider
                    label="Safety margin"
                    max={40}
                    initial={defaults.margin}
                    value={c.margin}
                    change={(margin) => update({ margin })}
                  />
                </section>
              </>
            )}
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
                initial={defaults.format}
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
                  initial={defaults.quality}
                  value={c.quality}
                  min={1}
                  change={(quality) => update({ quality })}
                />
              )}
              <h3>
                Keep photo metadata
                <Toggle
                  name="Keep photo metadata"
                  on={c.metadata}
                  change={() => update({ metadata: !c.metadata })}
                />
              </h3>
              {c.metadata && (
                <p>
                  Copies available EXIF capture time, camera, lens and author
                  details. Excludes GPS and thumbnails. Check Preview output for
                  each file.
                </p>
              )}
            </section>
            <section>
              <h3>Resize &amp; AI upscale</h3>
              <Select
                label="Resize engine"
                options={engines}
                initial={defaults.engine}
                value={c.engine}
                onChange={(engine) => update({ engine })}
              />
              {c.engine === "AI upscale" ? (
                <Select
                  label="Upscale to"
                  options={targets}
                  initial={targets[0]}
                  value={c.upscale}
                  onChange={(upscale) => update({ upscale })}
                />
              ) : (
                <button
                  className="aiAction"
                  onClick={() => update({ engine: "AI upscale" })}
                >
                  Enable AI upscale
                </button>
              )}
              <p>
                {c.engine === "Browser"
                  ? "Canvas resizes photos using your browser’s high-quality smoothing. Fast for large collections."
                  : c.engine === "Pica"
                    ? "Magic Kernel Sharp adds edge contrast. Try it for detailed enlargements."
                    : "Chosen resolution exports the exact dimensions in Sizes. AI runs when enlargement is needed. The 2× and 3× choices multiply the cropped source pixels instead."}
              </p>
            </section>
            {block(
              "Remove background",
              "removeBackground",
              <>
                <Select
                  label="Subject"
                  value={c.subject}
                  options={["General", "People"]}
                  initial={defaults.subject}
                  onChange={(subject) => update({ subject })}
                />
                <p>
                  {c.subject === "People"
                    ? "MediaPipe isolates people in portraits."
                    : "U²-Net isolates the main subject."}{" "}
                  PNG and WebP keep transparency. JPEG uses white.
                </p>
                <h3>
                  Sharpen small inputs
                  <Toggle
                    name="Sharpen small inputs"
                    on={c.boost}
                    change={() => update({ boost: !c.boost })}
                  />
                </h3>
                <p>
                  For crops under 160 px on the long side, sharpen the mask
                  input only. Check Preview output for missing details.
                </p>
              </>,
            )}
            {(c.watermark || c.border) && (
              <DecorationPreview c={c} tasks={tasks} />
            )}
            {block(
              "Watermark",
              "watermark",
              <>
                <Select
                  label="Watermark type"
                  options={["Text", "Image"]}
                  initial={defaults.markType}
                  value={c.markType}
                  onChange={(markType) => update({ markType })}
                />
                {c.markType === "Image" ? (
                  <>
                    <label className="fieldName">
                      Watermark image
                      <input
                        {...hint("Watermark image")}
                        aria-label="Watermark image"
                        type="file"
                        disabled={processing}
                        accept="image/png,image/jpeg,image/webp"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const id = ++job.current;
                          e.target.value = "";
                          try {
                            if (
                              ![
                                "image/png",
                                "image/jpeg",
                                "image/webp",
                              ].includes(file.type)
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
                            if (id !== job.current) return;
                            const logo = el.toDataURL();
                            update({ logo, originalLogo: logo });
                            setLogoError("");
                          } catch {
                            setLogoError(
                              "Choose a valid PNG, JPEG or WebP image.",
                            );
                          }
                        }}
                      />
                    </label>
                    {logoError && <p role="alert">{logoError}</p>}
                    {c.logo && (
                      <div className="logoTool">
                        <img src={c.logo} alt="Watermark image" />
                        <button
                          className="outline"
                          disabled={processing}
                          onClick={async () => {
                            if (c.originalLogo !== c.logo) {
                              update({ logo: c.originalLogo });
                              return;
                            }
                            const id = ++job.current;
                            processLogo(true);
                            setLogoError("");
                            try {
                              const img = new Image();
                              img.src = c.logo;
                              await img.decode();
                              const { width: w, height: h } = img;
                              const cut = await enhance(
                                await createImageBitmap(img),
                                w,
                                h,
                                false,
                                true,
                                false,
                                false,
                              );
                              const el = document.createElement("canvas");
                              el.width = w;
                              el.height = h;
                              el.getContext("2d")!.drawImage(cut, 0, 0);
                              cut.close();
                              if (id === job.current)
                                update({ logo: el.toDataURL() });
                            } catch {
                              setLogoError(
                                "Could not isolate the logo. Try a transparent PNG.",
                              );
                            } finally {
                              processLogo(false);
                            }
                          }}
                        >
                          {processing
                            ? "Removing…"
                            : c.logo === c.originalLogo
                              ? "Remove logo background"
                              : "Restore original logo"}
                        </button>
                        <button
                          className="quiet danger"
                          onClick={() => {
                            job.current++;
                            update({ logo: "", originalLogo: "" });
                          }}
                        >
                          Remove image
                        </button>
                      </div>
                    )}
                    <p>Image watermarks last for this session.</p>
                    <Slider
                      label="Logo width"
                      min={1}
                      initial={defaults.logoWidth}
                      value={c.logoWidth}
                      change={(logoWidth) => update({ logoWidth })}
                    />
                  </>
                ) : (
                  <>
                    <label className="fieldName">
                      Watermark text
                      <input
                        placeholder="Watermark text"
                        {...hint("Watermark text")}
                        aria-label="Watermark text"
                        value={c.caption}
                        onChange={(e) => update({ caption: e.target.value })}
                      />
                    </label>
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
                      initial={defaults.font}
                      value={c.font}
                      onChange={(font) => update({ font })}
                    />
                    <Color
                      label="Text color"
                      value={c.ink}
                      change={(ink) => update({ ink })}
                    />
                    <Slider
                      label="Text size"
                      min={8}
                      max={500}
                      unit=" px"
                      initial={defaults.size}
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
                    initial={defaults.spacing}
                    value={c.spacing}
                    change={(spacing) => update({ spacing })}
                  />
                ) : (
                  <>
                    <div className="anchors">
                      {[
                        "Bottom left",
                        "Bottom center",
                        "Bottom right",
                        "Center",
                      ].map((position) => (
                        <button
                          aria-label={position}
                          title={position}
                          key={position}
                          aria-pressed={position === c.position}
                          onClick={() => update({ position })}
                        >
                          {menuChoice("Position", position)?.icon}
                        </button>
                      ))}
                    </div>
                    <details className="advanced">
                      <summary>Advanced position · {c.position}</summary>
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
                          "Manual",
                        ]}
                        value={c.position}
                        initial={defaults.position}
                        onChange={(position) => update({ position })}
                      />
                      {c.position === "Manual" && (
                        <>
                          <Slider
                            label="Horizontal position"
                            value={c.markX}
                            change={(markX) => update({ markX })}
                            initial={defaults.markX}
                          />
                          <Slider
                            label="Vertical position"
                            value={c.markY}
                            change={(markY) => update({ markY })}
                            initial={defaults.markY}
                          />
                        </>
                      )}
                    </details>
                    <Slider
                      label="Inset"
                      max={40}
                      initial={defaults.inset}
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
                  initial={defaults.angle}
                  value={c.angle}
                  change={(angle) => update({ angle })}
                />
                <Slider
                  label="Opacity"
                  initial={defaults.opacity}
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
                <Color
                  label="Border color"
                  value={c.color}
                  change={(color) => update({ color })}
                />
                <Num
                  label="Thickness"
                  initial={defaults.thickness}
                  value={c.thickness}
                  max={500}
                  change={(thickness) => update({ thickness })}
                />
              </>,
            )}
            {block(
              "Rename files",
              "rename",
              <Naming c={c} tasks={tasks} update={update} />,
            )}
          </>
        )}
      </div>
    </aside>
  );
}
export function usePanel() {
  const id = useId(),
    trigger = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = panel.current!;
    function position() {
      if (!el.matches(":popover-open") || !trigger.current) return;
      const box = trigger.current.getBoundingClientRect();
      if (el.classList.contains("presetList")) {
        const above = box.top > innerHeight - box.bottom;
        el.style.setProperty("--left", box.left + "px");
        el.style.setProperty("--width", box.width + "px");
        el.style.setProperty("--top", above ? "auto" : box.bottom + 5 + "px");
        el.style.setProperty(
          "--bottom",
          above ? innerHeight - box.top + 5 + "px" : "auto",
        );
        el.style.setProperty(
          "--space",
          Math.max(100, (above ? box.top : innerHeight - box.bottom) - 14) +
            "px",
        );
        return;
      }
      const left = box.left - el.offsetWidth - 16;
      el.style.setProperty(
        "--panel-x",
        Math.max(
          8,
          left >= 8
            ? left
            : Math.min(innerWidth - el.offsetWidth - 8, box.left),
        ) + "px",
      );
      el.style.setProperty(
        "--panel-y",
        Math.max(
          8,
          Math.min(
            innerHeight - el.offsetHeight - 8,
            box.top + box.height / 2 - el.offsetHeight / 2,
          ),
        ) + "px",
      );
    }
    el.addEventListener("toggle", position);
    window.addEventListener("resize", position);
    const sidebar = el.closest(".sidebar");
    sidebar?.addEventListener("scroll", position);
    return () => {
      el.removeEventListener("toggle", position);
      window.removeEventListener("resize", position);
      sidebar?.removeEventListener("scroll", position);
    };
  }, []);
  return {
    button: { ref: trigger, popoverTarget: id },
    body: { ref: panel, id, popover: "auto" as const },
    close: () => panel.current?.hidePopover(),
  };
}
function Color({
  label,
  value,
  change,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
}) {
  const panel = usePanel();
  const [draft, write] = useState<string | null>(null);
  const colors = [
    "#ffffff",
    "#e2e8f0",
    "#64748b",
    "#182338",
    "#000000",
    "#f34e54",
    "#f59e0b",
    "#10b981",
    "#2563eb",
    "#805ad5",
  ];
  const rgb = [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
  return (
    <div className="colors">
      <div className="row">
        <button aria-label={label} {...hint(label)} {...panel.button}>
          <span style={{ background: value }} />
          {label}
          <ChevronDown />
        </button>
        <input
          {...hint(label)}
          aria-label={label + " hex"}
          maxLength={7}
          spellCheck={false}
          value={draft ?? value}
          onChange={(e) => {
            const hex = e.target.value;
            write(hex);
            if (/^#?[a-f0-9]{6}$/i.test(hex)) change("#" + hex.slice(-6));
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          onBlur={() => {
            if (draft && /^#?[a-f0-9]{3}$/i.test(draft))
              change("#" + draft.slice(-3).replace(/./g, "$&$&"));
            write(null);
          }}
        />
      </div>
      <div
        {...panel.body}
        className="floatingPanel colorPanel"
        role="group"
        aria-label={label + " picker"}
      >
        <div className="row">
          <strong>{label}</strong>
          <span style={{ background: value }} />
          <code>{value}</code>
          <button onClick={panel.close}>Done</button>
        </div>
        <Wheel rgb={rgb} change={change} />
        <div className="swatches">
          {colors.map((v) => (
            <button
              aria-label={label + " " + v}
              key={v}
              style={{ background: v }}
              aria-pressed={v === value}
              onClick={() => change(v)}
            />
          ))}
        </div>
        {["Red", "Green", "Blue"].map((channel, i) => (
          <Slider
            key={channel}
            label={channel}
            unit=""
            value={rgb[i]}
            initial={255}
            max={255}
            change={(n) =>
              change(
                "#" +
                  rgb
                    .map((v, j) =>
                      (i === j ? n : v).toString(16).padStart(2, "0"),
                    )
                    .join(""),
              )
            }
          />
        ))}
      </div>
    </div>
  );
}
const namingDefaults = {
  pattern: defaults.pattern,
  start: defaults.start,
  digits: defaults.digits,
  spaces: defaults.spaces,
  letterCase: defaults.letterCase,
  project: defaults.project,
};
const patterns: Record<string, string> = {
  "Name and sequence": defaults.pattern,
  "Name and dimensions": "ORIGINAL-NAME_{width}x{height}",
  "Project and sequence": "{project}-xxx",
  "Modified date and name": "{date}_ORIGINAL-NAME",
  "Folder and original number": "{folder}_{number}_{slot}",
  "Sequence and size": "xxx-of-{total}_{slot}",
};
const storeKey = "cropperoni-naming";
type Template = Omit<typeof namingDefaults, "project">;
function Naming({
  c,
  tasks,
  update,
}: {
  c: Config;
  tasks: Job[];
  update: (changes: Partial<Config>) => void;
}) {
  const panel = usePanel();
  const input = useRef<HTMLInputElement>(null);
  function insert(token: string) {
    const el = input.current!;
    const a = el.selectionStart ?? el.value.length,
      b = el.selectionEnd ?? a;
    update({ pattern: el.value.slice(0, a) + token + el.value.slice(b) });
    panel.close();
    requestAnimationFrame(() => {
      el.focus({ preventScroll: true });
      el.setSelectionRange(a + token.length, a + token.length);
    });
  }
  const [saved, setSaved] = useState<Record<string, Template>>(() => {
    try {
      return (
        JSON.parse(
          localStorage.getItem(storeKey) ||
            localStorage.getItem("smartcrop-naming") ||
            "{}",
        ) || {}
      );
    } catch {
      return {};
    }
  });
  const [name, setName] = useState(""),
    [error, warn] = useState("");
  const current = {
    pattern: c.pattern,
    start: c.start,
    digits: c.digits,
    spaces: c.spaces,
    letterCase: c.letterCase,
  };
  const active =
    Object.keys(saved).find(
      (n) => JSON.stringify(current) === JSON.stringify(saved[n]),
    ) ||
    Object.keys(patterns).find((n) => patterns[n] === c.pattern) ||
    "Custom";
  function save(next: typeof saved) {
    try {
      localStorage.setItem(storeKey, JSON.stringify(next));
      setSaved(next);
      setName("");
      warn("");
    } catch {
      warn("Template storage unavailable in this browser.");
    }
  }
  const used = new Map<string, number>();
  const samples = tasks.length
    ? tasks.slice(0, 3)
    : [
        {
          key: keys.find((k) => c[k].enabled) ?? keys[0],
          photo: {
            file: {
              name: "Photo_0123.jpg",
              lastModified: Date.now(),
              webkitRelativePath: "Photos/Photo_0123.jpg",
            },
          },
        },
      ];
  const id = "Saved · " + name.trim();
  return (
    <>
      <Select
        label="Template"
        value={active}
        options={["Custom", ...Object.keys(patterns), ...Object.keys(saved)]}
        onChange={(n) => {
          if (n === "Custom") input.current?.select();
          else update(saved[n] ?? { pattern: patterns[n] });
        }}
      />
      <label className="fieldName">
        Naming pattern
        <input
          ref={input}
          {...hint("Naming pattern")}
          aria-label="Naming pattern"
          value={c.pattern}
          onChange={(e) => update({ pattern: e.target.value })}
        />
      </label>
      <div className="fieldTools">
        {["-", "_", " "].map((s) => (
          <button key={s} onClick={() => insert(s)}>
            {s === " " ? "Space" : s}
          </button>
        ))}
        <button {...panel.button}>+ Insert field</button>
      </div>
      <div {...panel.body} className="floatingPanel tokenPicker">
        <div className="row">
          <strong>Insert field</strong>
          <button onClick={panel.close}>Close</button>
        </div>
        <p>Insert at the cursor or replace selected text.</p>
        {Object.entries(tokens).map(([name, token]) => (
          <button key={name} onClick={() => insert(token)}>
            {name}
            <code>{token}</code>
          </button>
        ))}
      </div>
      {c.pattern.includes("{project}") && (
        <label className="fieldName">
          Project
          <input
            {...hint("Project")}
            value={c.project}
            onChange={(e) => update({ project: e.target.value })}
          />
        </label>
      )}
      <div className="nameExamples">
        <strong>{tasks.length ? "Export names" : "Example name"}</strong>
        {samples.map((t, i) => (
          <code key={i}>
            {uniqueName(
              filename(
                c,
                t,
                i,
                formatFor(c, t.photo.file.name)
                  .toLowerCase()
                  .replace("jpeg", "jpg"),
                tasks.length || 1,
              ),
              used,
            )}
          </code>
        ))}
      </div>
      <p>
        Type your own text around fields. Dates and times use local file
        modification time. Duplicate names get a number.
      </p>
      <Num
        label="Starting number"
        initial={defaults.start}
        value={c.start}
        max={999999}
        change={(start) => update({ start })}
      />
      <Num
        label="Sequence digits"
        initial={defaults.digits}
        value={c.digits}
        min={1}
        max={8}
        change={(digits) => update({ digits })}
      />
      <Select
        label="Letter case"
        initial={defaults.letterCase}
        value={c.letterCase}
        options={["As typed", "Uppercase", "Lowercase"]}
        onChange={(letterCase) => update({ letterCase })}
      />
      <Select
        label="Word separator"
        initial={defaults.spaces}
        value={c.spaces}
        options={["Keep spaces", "Hyphen", "Underscore"]}
        onChange={(spaces) => update({ spaces })}
      />
      <div className="row">
        <input
          {...hint("Save as")}
          aria-label="Save as"
          placeholder="Template name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={32}
        />
        <button
          className="outline"
          disabled={!name.trim() || !!saved[id]}
          onClick={() => save({ ...saved, [id]: current })}
        >
          Save
        </button>
      </div>
      {saved[id] && <p>Choose a different template name.</p>}
      {saved[active] && (
        <button
          className="quiet danger"
          onClick={() => {
            const next = { ...saved };
            delete next[active];
            save(next);
          }}
        >
          Delete saved template
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
function Wheel({
  rgb,
  change,
}: {
  rgb: number[];
  change: (v: string) => void;
}) {
  const [r, g, b] = rgb,
    max = Math.max(...rgb),
    delta = max - Math.min(...rgb);
  const hue = delta
    ? ((max === r
        ? (g - b) / delta
        : max === g
          ? (b - r) / delta + 2
          : (r - g) / delta + 4) +
        6) %
      6
    : 0;
  const sat = max ? delta / max : 0;
  const angle = (hue * Math.PI) / 3;
  function set(h: number, s: number, v: number) {
    change(
      "#" +
        [5, 3, 1]
          .map((n) => {
            const k = (n + h) % 6;
            return Math.round(v * (1 - s * Math.max(0, Math.min(k, 4 - k, 1))))
              .toString(16)
              .padStart(2, "0");
          })
          .join(""),
    );
  }
  function pick(e: React.PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = (2 * (e.clientX - box.left)) / box.width - 1,
      y = (2 * (e.clientY - box.top)) / box.height - 1;
    set(
      ((Math.atan2(y, x) * 3) / Math.PI + 6) % 6,
      Math.min(1, Math.hypot(x, y)),
      max || 255,
    );
  }
  return (
    <>
      <div
        className="wheel"
        aria-hidden
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pick(e);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e);
        }}
      >
        <span
          style={{
            left: 50 + 50 * sat * Math.cos(angle) + "%",
            top: 50 + 50 * sat * Math.sin(angle) + "%",
          }}
        />
      </div>
      <Slider
        label="Brightness"
        value={Math.round((max * 100) / 255)}
        initial={100}
        change={(v) => set(hue, sat, (v * 255) / 100)}
      />
    </>
  );
}
