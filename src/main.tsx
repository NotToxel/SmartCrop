import { modelStatus, retryModels } from "./models";
import { savedCount } from "./recovery";
import { exportIssue } from "./crop";
import { PreviewAll } from "./Review";
import { Handles } from "./Handles";
import { CropDetails } from "./CropDetails";
import peaks from "./Peaks.jpg";
import { Samples } from "./Samples";
import { focalPoint } from "./focus";
import { PreviewModes, QuickTools } from "./QuickEdit";
import { device } from "./device";
import { useSelection } from "./useSelection";
import { PhotoEffects } from "./PhotoEffects";
import { Guide, hint } from "./Guide";
import {
  useLayoutEffect,
  useSyncExternalStore,
  useMemo,
  useState,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Pause,
  Play,
  CircleHelp,
  Download,
  FolderPlus,
  ImagePlus,
  Images,
  Crop as CropIcon,
  ScanFace,
  FileOutput,
  SlidersHorizontal,
  Image as PhotoIcon,
  ChevronDown,
  X,
  Check,
  RotateCcw,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Expand,
  FileArchive,
  FolderDown,
  Files,
  LockKeyhole,
  TriangleAlert,
} from "lucide-react";

import "./style.css";
import {
  defaults,
  dimensions,
  outputSettings,
  frame,
  keys,
  shape,
  clamp,
  type Config,
  type Effects,
  type Photo,
  type Crop,
} from "./crop";
import { cancelScan, scan, scanSchedule, releaseExtraWorkers } from "./scanner";
import { photo, save, dropped, forgetPreviews } from "./media";
import { isImage, accept } from "./convert";
import { OutputPreview } from "./OutputPreview";
import { Settings, Toggle, Select } from "./Settings";
import lake from "./Lake.jpg";

import sunset from "./Sunset.jpg";
import portrait from "./Portrait.jpg";

const sortFields = [
  "Date added",
  "Name",
  "Date modified",
  "File size",
  "Resolution",
  "Width",
  "Height",
  "File type",
  "Face count",
];
const names = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});
const storage = "smartcrop-v2";
function load() {
  try {
    const stored = localStorage.getItem(storage);
    const raw = JSON.parse(
      stored || localStorage.getItem("smartcrop-v1") || "{}",
    );
    // Merge only known, correctly typed values. An incomplete size from
    // older storage must not prevent the workspace from mounting.
    function restore<T extends object>(base: T, source: any): T {
      const result = { ...base };
      for (const key of Object.keys(base) as (keyof T)[]) {
        const value = source?.[key];
        if (
          typeof value === typeof base[key] &&
          typeof value !== "object" &&
          (typeof value !== "number" || Number.isFinite(value))
        )
          result[key] = value;
      }
      return result;
    }
    const saved = restore(defaults, raw);
    for (const key of keys) {
      const slot = restore(defaults[key], raw?.[key]);
      for (const dim of ["w", "h"] as const)
        if (!Number.isSafeInteger(slot[dim]) || slot[dim] < 1)
          slot[dim] = defaults[key][dim];
      saved[key] = slot;
    }
    if (!stored) saved.route = "Crop both";
    if (saved.markType !== "Image" && saved.markType !== "Text") {
      saved.markType = "Text";
      saved.watermark = false;
    }
    if (saved.engine === "Lanczos") saved.engine = "Pica";
    return saved;
  } catch {
    return defaults;
  }
}
const percent = (v: number) => 100 * v + "%";
function View({
  handles,
  ratioLock,
  t,
  boxes,
  shade,
  edit,
}: {
  handles: boolean;
  ratioLock: boolean;
  t: Crop;
  boxes: boolean;
  shade: string;
  edit: (changes: Partial<Photo>) => void;
}) {
  const { photo: p, key: k } = t;
  let lastX = t.x,
    lastY = t.y;
  function move(x: number, y: number) {
    x = clamp(x, 1 - t.w);
    y = clamp(y, 1 - t.h);
    if (x === lastX && y === lastY) return;
    lastX = x;
    lastY = y;
    const keep = { ...p.keep };
    delete keep[k];
    edit({ manual: { ...p.manual, [k]: { x, y } }, keep });
  }
  return (
    <div className="pane">
      <div className="stage">
        <div
          className="view"
          data-axis={t.w < 1 && t.h === 1 ? "x" : "y"}
          role="group"
          tabIndex={0}
          aria-label={k + " crop, drag or use arrow keys"}
          style={{
            aspectRatio: p.w / p.h,
            width: "min(100cqw, " + (100 * p.w) / p.h + "cqh)",
          }}
          onKeyDown={(e) => {
            if (e.key.startsWith("Arrow")) {
              e.preventDefault();
              e.stopPropagation();
              move(
                t.x +
                  (e.key === "ArrowLeft"
                    ? -0.01
                    : e.key === "ArrowRight"
                      ? 0.01
                      : 0),
                t.y +
                  (e.key === "ArrowUp"
                    ? -0.01
                    : e.key === "ArrowDown"
                      ? 0.01
                      : 0),
              );
            }
          }}
          onPointerDown={(e) => {
            if (
              e.currentTarget.closest("fieldset:disabled") ||
              ((e.shiftKey || e.ctrlKey || e.metaKey) &&
                e.currentTarget.closest("article"))
            )
              return;
            const el = e.currentTarget,
              r = el.getBoundingClientRect(),
              sx = e.clientX,
              sy = e.clientY;
            el.setPointerCapture(e.pointerId);
            el.onpointermove = (ev) =>
              move(
                t.x + (ev.clientX - sx) / r.width,
                t.y + (ev.clientY - sy) / r.height,
              );
            el.onlostpointercapture = () => {
              el.onpointermove = null;
            };
          }}
        >
          <img src={p.src} draggable={false} alt={p.file.name} />
          {shade && (
            <div
              className={shade === "Zebra" ? "zebra" : "solidShade"}
              style={{
                clipPath:
                  "polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0," +
                  [
                    [t.x, t.y],
                    [t.x + t.w, t.y],
                    [t.x + t.w, t.y + t.h],
                    [t.x, t.y + t.h],
                    [t.x, t.y],
                  ]
                    .map(([x, y]) => percent(x) + " " + percent(y))
                    .join(",") +
                  ")",
              }}
            />
          )}
          <div
            className={"frame " + (t.kept ? "" : "skipped")}
            style={{
              left: percent(t.x),
              top: percent(t.y),
              width: percent(t.w),
              height: percent(t.h),
            }}
          />
          {handles && <Handles t={t} edit={edit} locked={ratioLock} />}
          {t.focus && !p.manual[k] && boxes && t.focus.label !== "Centered" && (
            <span
              className="subjectPoint"
              style={{ left: percent(t.focus.x), top: percent(t.focus.y) }}
            />
          )}
          {boxes &&
            t.detected.map((f, i) => (
              <div
                key={i}
                className={t.faces.includes(f) ? "face" : "face ignoredFace"}
                style={{
                  left: percent(f.x),
                  top: percent(f.y),
                  width: percent(f.w),
                  height: percent(f.h),
                }}
              />
            ))}
        </div>
      </div>
      <CropDetails
        t={t}
        toggle={() => edit({ keep: { ...p.keep, [k]: !t.kept } })}
      />
    </div>
  );
}
function fileSize(bytes: number) {
  return bytes >= 1048576
    ? (bytes / 1048576).toFixed(1) + " MB"
    : Math.ceil(bytes / 1024) + " KB";
}
// Only the meter subscribes to per-crop changes. Keep the gallery, selection
// and settings out of the render loop while a large export is in progress.
function startExport(mode: string, total: number) {
  const controller = new AbortController();
  let current = {
    done: 0,
    bytes: 0,
    file: "Preparing photos…",
    timing: "Estimating time…",
  };
  const subscribers = new Set<() => void>();
  let start = 0;
  let lastUpdate = -Infinity;
  return {
    mode,
    total,
    controller,
    read: () => current,
    subscribe(fn: () => void) {
      subscribers.add(fn);
      return () => {
        subscribers.delete(fn);
      };
    },
    report(done: number, bytes: number, t?: Crop) {
      const now = performance.now();
      // Exclude time spent choosing the destination folder.
      if (!start) start = now;
      if (done < total && now - lastUpdate < 100) return;
      lastUpdate = now;
      const elapsed = (now - start) / 1000;
      let timing = current.timing;
      if (done >= total) timing = "Finishing export…";
      else if (elapsed >= 2 && done >= 4) {
        const rate = done / elapsed;
        const remaining = Math.ceil((total - done) / rate);
        const mins = Math.floor(remaining / 60);
        timing =
          rate.toFixed(1) +
          " crops/s · About " +
          (mins ? mins + "m " : "") +
          (remaining % 60) +
          "s left";
      }
      current = {
        done,
        bytes,
        timing,
        file: t ? t.photo.file.name + " · " + t.key : "Writing files…",
      };
      subscribers.forEach((fn) => fn());
    },
  };
}
function ToolStatus() {
  const loading = useSyncExternalStore(modelStatus.subscribe, modelStatus.read);
  return loading ? (
    <small role="status">
      Downloading processing tools… Photos stay on this device.
    </small>
  ) : null;
}
function ExportMeter({ session }: { session: ReturnType<typeof startExport> }) {
  const { done, bytes, file, timing } = useSyncExternalStore(
    session.subscribe,
    session.read,
  );
  return (
    <div className="saving meter">
      <div className="meterLine">
        <strong>
          {done} of {session.total} crops
        </strong>
        <span>{fileSize(bytes)}</span>
      </div>
      <ToolStatus />
      <progress aria-label="Export progress" value={done} max={session.total} />
      <small title={file}>{file}</small>
      {session.total >= 20 && <small className="exportTiming">{timing}</small>}
    </div>
  );
}
function Dialog({
  pending = false,
  title,
  close,
  children,
  large = false,
}: {
  pending?: boolean;
  title: string;
  close: () => void;
  children: ReactNode;
  large?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={large ? "large" : ""}
      onCancel={(e) => {
        if (pending) e.preventDefault();
        else close();
      }}
      onClick={(e) => {
        if (!pending && e.target === ref.current) close();
      }}
    >
      <div className="dialogBody">
        <div className="row">
          <h2>{title}</h2>
          {!pending && (
            <button aria-label="Close" onClick={close}>
              <X />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}
function Gallery<T>({
  items,
  render,
  grid,
  stacked,
}: {
  items: T[];
  render: (item: T) => ReactNode;
  grid: React.RefObject<HTMLDivElement | null>;
  stacked: (item: T) => boolean;
}) {
  const [bounds, resize] = useState({ width: 0, height: 0 });
  const [top, scroll] = useState(0);
  useLayoutEffect(() => {
    const el = grid.current!;
    const measure = () =>
      resize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [grid]);
  const gap = 12;
  const columns = Math.max(1, Math.floor((bounds.width + gap) / (340 + gap)));
  const count = Math.ceil(items.length / columns);
  // On phones, only cards with two previews need a second row.
  const offsets = [0];
  if (bounds.width <= 450)
    for (const item of items)
      offsets.push(
        offsets[offsets.length - 1] + (stacked(item) ? 661 : 373) + gap,
      );
  const offset = (row: number) => offsets[row] ?? row * (373 + gap);
  function rowAt(pixel: number) {
    let lo = 0,
      hi = count;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (offset(mid + 1) <= pixel) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  const y = Math.min(top, Math.max(0, offset(count) - gap - bounds.height));
  const first = Math.max(0, rowAt(y) - 2);
  const end = Math.min(count, rowAt(y + bounds.height) + 3);
  return (
    <div
      className="grid"
      ref={grid}
      onScroll={(e) => scroll(e.currentTarget.scrollTop)}
    >
      {count ? (
        <div
          className="cards"
          style={{
            gridTemplateColumns: "repeat(" + columns + ", minmax(0,1fr))",
            gridAutoRows: 373,
            gridTemplateRows:
              offsets.length > 1
                ? offsets
                    .slice(first, end)
                    .map((v, i) => offset(first + i + 1) - v - gap + "px")
                    .join(" ")
                : undefined,
            gap,
            paddingTop: offset(first),
            paddingBottom: offset(count) - offset(end),
          }}
        >
          {items.slice(first * columns, end * columns).map(render)}
        </div>
      ) : (
        <p>No photos match these filters.</p>
      )}
    </div>
  );
}
function App() {
  const [panel, setPanel] = useState("Photos"),
    [tab, setTab] = useState("Sizes"),
    [filtersOpen, openFilters] = useState(false);
  const settingsPane = useRef<HTMLFieldSetElement>(null);
  function switchPanel(name: string) {
    setPanel(name);
    if (name !== "Photos") {
      setTab(name);
      requestAnimationFrame(() => settingsPane.current?.scrollTo(0, 0));
    }
  }
  const [c, config] = useState(load),
    [photos, set] = useState<Photo[]>([]),
    [issues, report] = useState<string[]>([]);
  const [busy, status] = useState(""),
    [paused, pause] = useState(false),
    [message, tell] = useState("");
  const [handles, setHandles] = useState(false),
    [ratioLock, lockRatio] = useState(true);
  const [slot, choose] = useState("");
  const [compact, resizeEditor] = useState(
    () => matchMedia("(max-width:600px)").matches,
  );
  useEffect(() => {
    const query = matchMedia("(max-width:600px)");
    const resize = () => resizeEditor(query.matches);
    query.addEventListener("change", resize);
    return () => query.removeEventListener("change", resize);
  }, []);
  const [preview, previewOutput] = useState(0);
  const [reviewing, fromReview] = useState(false);
  const [modal, show] = useState(""),
    [order, sortBy] = useState("Date added"),
    [descending, reverse] = useState(false),
    [filter, filterBy] = useState("All photos"),
    [orient, orientBy] = useState("All shapes"),
    [view, changeView] = useState("Both sizes"),
    [boxes, box] = useState(true),
    [shade, dim] = useState(true),
    [pattern, patternTo] = useState("Zebra"),
    [drag, hover] = useState(false);
  const inputs = useRef<HTMLInputElement>(null),
    folders = useRef<HTMLInputElement>(null),
    job = useRef({
      schedule: undefined as ReturnType<typeof scanSchedule> | undefined,
      stop: false,
      paused: false,
      running: false,
    });
  const task = job.current;

  const grid = useRef<HTMLDivElement>(null);
  const [progress, progressTo] = useState({ done: 0, total: 0, rate: 0 });
  const [exporting, exportStatus] = useState<ReturnType<
    typeof startExport
  > | null>(null);
  const [stopping, stop] = useState(false);
  const locked = !!exporting;
  const scanning = !!busy || locked;
  const eligible = useMemo(
    () =>
      c.autoFocus
        ? photos.filter(
            (p) =>
              !p.error &&
              p.src &&
              (!c.scanFaces ||
                !p.faces.some(
                  (f) =>
                    !p.ignored?.includes(f) && f.score * 100 >= c.confidence,
                )),
          )
        : [],
    [photos, c.autoFocus, c.scanFaces, c.confidence],
  );
  const [focusPaused, setFocusPaused] = useState(false);
  const focusWork = useRef<{
    src: string;
    result: ReturnType<typeof focalPoint>;
  } | null>(null);
  const [focusRate, setFocusRate] = useState(0);
  const queue = eligible.filter((p) => !p.focus);
  const framed = eligible.length - queue.length;
  const pending = queue[0];
  useEffect(() => {
    if (!pending) {
      setFocusPaused(false);
      setFocusRate(0);
      focusWork.current = null;
    }
  }, [pending]);
  useEffect(() => {
    if (!pending || focusPaused) return;
    let active = true;
    // Resume the same inference even if it finished while the queue was paused.
    if (focusWork.current?.src !== pending.src) {
      const start = performance.now();
      const result = focalPoint(pending.src).then((focus) => {
        if (focusWork.current?.src === pending.src) {
          const rate = 1000 / Math.max(1, performance.now() - start);
          setFocusRate((previous) =>
            previous ? previous * 0.8 + rate * 0.2 : rate,
          );
        }
        return focus;
      });
      focusWork.current = { src: pending.src, result };
    }
    focusWork.current.result
      .catch(() => ({ x: 0.5, y: 0.5, label: "Centered" }))
      .then((focus) => {
        if (active)
          set((list) =>
            list.map((p) => (p.file === pending.file ? { ...p, focus } : p)),
          );
      });
    return () => {
      active = false;
    };
  }, [pending?.src, focusPaused]);
  const canExport = !pending && !locked && (!scanning || paused);
  const removed = useRef(new Set<string>());
  function scrollToStart() {
    grid.current?.scrollTo(0, 0);
  }

  useEffect(() => {
    try {
      localStorage.setItem(
        storage,
        JSON.stringify({
          ...c,
          logo: "",
          originalLogo: "",
          markType: c.markType === "Image" ? "Text" : c.markType,
          watermark: c.watermark && c.markType !== "Image",
        }),
      );
    } catch {}
  }, [c]);
  useEffect(() => {
    if (message && !message.startsWith("Export failed")) {
      const timer = setTimeout(() => tell(""), 3800);
      return () => clearTimeout(timer);
    }
  }, [message]);
  function patch(p: Photo, changes: Partial<Photo>) {
    set((items) =>
      items.map((it) => (it.id === p.id ? { ...it, ...changes } : it)),
    );
  }
  function finish() {
    task.schedule = undefined;
    task.stop = task.paused = task.running = false;
    pause(false);
    status("");
  }
  async function run(batch: Photo[], cfg = c, deep = false) {
    if (task.running || !batch.length) return;
    retryModels();
    task.running = true;
    removed.current.clear();
    status("Scanning");
    progressTo({ done: 0, total: batch.length, rate: 0 });
    let cursor = 0,
      published = 0,
      last = 0;
    const results = new Map<number, Photo>();
    const start = performance.now();
    let pausedMS = 0;
    const rescan = new Set(photos.map((p) => p.id));
    function flush(force = false) {
      const now = performance.now();
      // An out-of-order completion cannot advance the gallery. Keep the
      // next UI update available for the first publishable photo.
      if (!results.has(published)) return;
      if (!force && last && now - last < 175) return;
      last = now;
      const group: Photo[] = [];
      while (results.has(published)) {
        const p = results.get(published)!;
        results.delete(published++);
        if (removed.current.has(p.id)) {
          URL.revokeObjectURL(p.src);
          continue;
        }
        group.push(p);
      }
      if (group.length) {
        const updates = new Map(group.map((p) => [p.id, p]));
        const additions = group.filter((p) => !rescan.has(p.id));
        for (const p of group) {
          const old = batch[batchIndex.get(p.id)!];
          if (old.src && old.src !== p.src) URL.revokeObjectURL(old.src);
        }
        set((list) => [
          ...(updates.size === additions.length
            ? list
            : list.map((old) => {
                const next = updates.get(old.id);
                return next
                  ? {
                      ...next,
                      focus: old.focus,
                      manual: old.manual,
                      edits: old.edits,
                      keep: old.keep,
                      picked: old.picked,
                      effects: old.effects,
                    }
                  : old;
              })),
          ...additions,
        ]);
      }
      progressTo({
        done: published,
        total: batch.length,
        rate: (published * 1000) / Math.max(1, now - start - pausedMS),
      });
    }
    const batchIndex = new Map(batch.map((p, i) => [p.id, i]));
    const schedule = scanSchedule(batch, cfg.scanFaces);
    task.schedule = schedule;
    async function lane(index: number) {
      while (cursor < batch.length && !task.stop) {
        if (task.paused) {
          const before = performance.now();
          flush(true);
          while (task.paused && !task.stop)
            await new Promise((r) => setTimeout(r, 80));
          if (!index) pausedMS += performance.now() - before;
          continue;
        }
        const i = cursor++,
          p = batch[i];
        let next: Photo;
        try {
          next = await scan(p, cfg, deep, schedule, batch.length >= 250);
        } catch {
          next = { ...p, error: "Could not process this file." };
        }
        if (task.stop) {
          if (next.src && next.src !== p.src) URL.revokeObjectURL(next.src);
          return;
        }
        results.set(i, next);
        flush();
      }
    }
    try {
      await Promise.all(
        Array.from({ length: schedule.count }, (_, i) => lane(i)),
      );
    } finally {
      flush(true);
      for (const [i, result] of results)
        if (result.src && result.src !== batch[i].src)
          URL.revokeObjectURL(result.src);
      releaseExtraWorkers();
      finish();
    }
  }
  function add(files: File[]) {
    if (task.running || locked) {
      tell("Wait for processing to finish.");
      return;
    }
    const ids = new Set(photos.map((p) => p.id)),
      batch: Photo[] = [],
      warnings: string[] = [];
    for (const f of files) {
      if (/^(\.|thumbs.db$|desktop.ini$)/i.test(f.name)) continue;
      if (!isImage(f)) {
        warnings.push(f.name + " · Unsupported file");
        continue;
      }
      const p = photo(f);
      if (ids.has(p.id)) {
        warnings.push(f.name + " · Duplicate");
        continue;
      }
      batch.push(p);
      ids.add(p.id);
    }
    report((old) => old.concat(warnings));
    if (warnings.length) tell(warnings.length + " files skipped. See issues.");
    else if (!batch.length) tell("No new photos found.");
    scrollToStart();
    filterBy("All photos");
    orientBy("All shapes");
    changeView("Both sizes");
    void run(batch);
  }

  function update(changes: Partial<Config>) {
    if (changes.autoFocus) retryModels();
    const next = { ...c, ...changes };
    if (task.running && next.scanFaces !== c.scanFaces) {
      next.scanFaces = c.scanFaces;
      changes = { ...changes, scanFaces: c.scanFaces };
      tell("Finish importing before changing face scanning.");
    }
    if (task.running && next.range !== c.range) {
      next.range = c.range;
      tell("Finish scanning before changing detection mode.");
    }
    config((prev) => ({
      ...prev,
      ...changes,
      ...(changes.range ? { range: next.range } : {}),
    }));
    if (next.scanFaces !== c.scanFaces) {
      if (filter === "Faces found" || filter === "No face")
        filterBy("All photos");
      if (!next.scanFaces) {
        if (order === "Face count") sortBy("Date added");
        releaseExtraWorkers(true);
      }
    }
    if (next.scanFaces && (next.range !== c.range || !c.scanFaces))
      void run(
        photos.filter((p) => !p.error && p.scannedRange !== next.range),
        next,
      );
  }
  const rowFor = useMemo(() => {
    function evaluate(p: Photo) {
      return {
        p,
        crops: keys.flatMap((k) => frame(p, c, k) ?? []),
        count: c.scanFaces
          ? p.faces.filter((f) => f.score * 100 >= c.confidence).length
          : 0,
      };
    }
    const cache = new WeakMap<Photo, ReturnType<typeof evaluate>>();
    return (p: Photo) => {
      let row = cache.get(p);
      if (!row) {
        row = evaluate(p);
        cache.set(p, row);
      }
      return row;
    };
  }, [
    c.Portrait,
    c.Landscape,
    c.confidence,
    c.weight,
    c.head,
    c.margin,
    c.all,
    c.faceRule,
    c.scanFaces,
    c.route,
    c.autoFocus,
  ]);
  // Keep the source list in import order. Sorting the derived rows also keeps
  // range selection, Quick Edit, preview and export numbering in sync.
  const rows = useMemo(() => {
    const list = photos.map(rowFor);
    if (order === "Date added") return descending ? list.reverse() : list;
    function compare(a: (typeof list)[number], b: (typeof list)[number]) {
      const x = a.p,
        y = b.p;
      switch (order) {
        case "Name":
          return names.compare(x.file.name, y.file.name);
        case "Date modified":
          return x.file.lastModified - y.file.lastModified;
        case "File size":
          return x.file.size - y.file.size;
        case "Resolution":
          return x.w * x.h - y.w * y.h;
        case "Width":
          return x.w - y.w;
        case "Height":
          return x.h - y.h;
        case "File type":
          return names.compare(
            x.file.name.split(".").pop()!,
            y.file.name.split(".").pop()!,
          );
        case "Face count":
          return a.count - b.count;
        default:
          return 0;
      }
    }
    return list.sort((a, b) => (descending ? compare(b, a) : compare(a, b)));
  }, [photos, rowFor, order, descending]);
  const tasks = useMemo(
    () => rows.flatMap((r) => r.crops.filter((t) => t.kept)),
    [rows],
  );
  const problems = rows.filter((r) => r.p.error || r.p.warning);
  const total = issues.length + problems.length;
  const [draggingId, setDraggingId] = useState("");
  const visible = useMemo(
    () =>
      rows.filter(
        ({ p, count, crops }) =>
          (orient === "All shapes" || shape(p) === orient) &&
          (filter === "All photos" ||
            (filter === "Faces found"
              ? count
              : filter === "No face"
                ? !count && !p.error
                : filter === "Issues"
                  ? p.error || p.warning
                  : p.id === draggingId ||
                    !crops.length ||
                    crops.some((t) => !t.kept))),
      ),
    [rows, orient, filter, draggingId],
  );
  const picked = photos.filter((p) => p.picked && !p.error);
  const selectable = visible.filter((r) => !r.p.error);
  const hiddenCount =
    picked.length - selectable.filter((r) => r.p.picked).length;
  const selectedTasks = useMemo(
    () => tasks.filter((t) => t.photo.picked),
    [tasks],
  );
  const selectionOnly = modal === "exportSelected";
  const exportItems = selectionOnly ? selectedTasks : tasks;
  const largeExport = exportItems.length >= (device.limited ? 100 : 500);
  const canSaveZip = typeof (window as any).showSaveFilePicker === "function";
  const recommended = !largeExport
    ? ""
    : canSaveZip
      ? "Disk"
      : device.folder
        ? "Folder"
        : "";
  const recoverable = modal === "export" || selectionOnly ? savedCount() : 0;
  const problem = useMemo(
    () =>
      modal === "export" || selectionOnly ? exportIssue(exportItems, c) : "",
    [modal, selectionOnly, exportItems, c],
  );
  const allPicked =
    selectable.length > 0 && selectable.every((r) => r.p.picked);
  const selection = useSelection(
    selectable.map((r) => r.p),
    picked,
    set,
    locked || !!modal,
  );
  function applyEffects(items: Photo[], changes: Effects) {
    const ids = new Set(items.map((p) => p.id));
    set((list) =>
      list.map((p) => {
        if (!ids.has(p.id)) return p;
        const effects = { ...p.effects, ...changes };
        return {
          ...p,
          effects:
            effects.engine || effects.background || effects.upscale
              ? effects
              : undefined,
        };
      }),
    );
  }
  const selected = rows.find((r) => r.p.id === modal);
  const proof = useMemo(() => {
    if (!selected || preview === 0 || preview === 3) return c;
    const effective = outputSettings(c, selected.p.effects);
    return {
      ...effective,
      border: false,
      watermark: false,
      engine: preview === 1 ? effective.engine : "Browser",
      removeBackground: preview === 2 && effective.removeBackground,
    };
  }, [c, preview, selected?.p.effects, !!selected]);
  const navigation = selected
    ? selectable.includes(selected)
      ? selectable
      : rows.filter((r) => !r.p.error)
    : [];
  function step(d: number) {
    const list = navigation;
    if (list.length)
      show(
        list[(list.indexOf(selected!) + d + list.length) % list.length].p.id,
      );
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "F1" && !modal && !locked) {
        e.preventDefault();
        show("help");
        return;
      }
      if (
        selected &&
        !(e.target instanceof HTMLInputElement) &&
        !e.defaultPrevented &&
        !(
          e.target instanceof HTMLSelectElement ||
          e.target instanceof HTMLOptionElement
        )
      ) {
        if (e.key === "ArrowRight") step(1);
        if (e.key === "ArrowLeft") step(-1);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  async function output(mode: string, items = tasks) {
    if (!canExport) return;
    retryModels();
    const resume = mode === "Resume";
    if (resume) mode = "Folder";
    close();
    const session = startExport(mode, items.length);
    const { controller } = session;
    tell("");
    stop(false);
    let complete = 0;
    function progress(done: number, bytes: number) {
      complete = done;
      if (controller.signal.aborted) return false;
      session.report(done, bytes, items[done]);
      return true;
    }
    exportStatus(session);
    try {
      const bytes = await save(
        items,
        c,
        mode,
        progress,
        controller.signal,
        resume,
      );
      const count = items.length + (items.length === 1 ? " file" : " files");
      if (bytes === null)
        tell(
          "Export canceled" +
            (mode === "Disk"
              ? " · ZIP not saved"
              : mode === "ZIP"
                ? " · No ZIP downloaded"
                : mode === "Folder"
                  ? " · " + complete + " saved"
                  : " · " + complete + " downloads requested"),
        );
      else
        tell(
          (mode === "Disk"
            ? "Saved ZIP"
            : mode === "Folder"
              ? "Saved to folder"
              : mode === "ZIP"
                ? "ZIP download requested"
                : items.length === 1
                  ? "Download requested"
                  : "Downloads requested") +
            " · " +
            count +
            " · " +
            fileSize(bytes),
        );
    } catch (e) {
      tell(
        (e as Error).name === "AbortError"
          ? "Export canceled"
          : "Export failed. " +
              (mode === "Folder"
                ? complete + " of " + items.length + " files saved. "
                : mode === "Disk"
                  ? "ZIP not saved. "
                  : mode === "ZIP"
                    ? "No ZIP downloaded. "
                    : complete + " downloads requested. ") +
              (items[complete] ? items[complete].photo.file.name + " · " : "") +
              ((e as Error).name === "QuotaExceededError"
                ? "Free up storage or choose another destination."
                : (e as Error).name === "NotAllowedError"
                  ? "Check folder permissions or try a ZIP download."
                  : (e as Error).message || "Try exporting fewer photos."),
      );
    } finally {
      exportStatus(null);
    }
  }
  const close = () => {
    fromReview(false);
    show("");
    setHandles(false);
    choose("");
    previewOutput(0);
  };
  const buttons = (
    <>
      <button
        className="primary"
        disabled={scanning}
        onClick={() => inputs.current?.click()}
      >
        <ImagePlus />
        Add photos
      </button>
      <button
        className="outline"
        disabled={scanning}
        onClick={() => folders.current?.click()}
      >
        <FolderPlus />
        Add folder
      </button>
    </>
  );
  const issueButton = total > 0 && (
    <button className="issue" onClick={() => show("issues")}>
      <TriangleAlert />
      Issues ({total})
    </button>
  );
  function views(r: (typeof rows)[number], big = false) {
    const { p, crops, count } = r;
    const shown =
      big && compact && crops.length
        ? [crops.find((t) => t.key === slot) ?? crops[0]]
        : crops.filter((t) => big || view === "Both sizes" || view === t.key);
    return (
      <>
        <div className="row info">
          <small>
            {p.w} × {p.h}
            {c.scanFaces && " · " + count + (count === 1 ? " face" : " faces")}
            {p.converted && " · Converted"}
          </small>
          {(p.edits ||
            p.ignored?.length ||
            Object.keys(p.manual).length > 0 ||
            Object.keys(p.keep).length > 0) && (
            <button
              onClick={() =>
                patch(p, {
                  manual: {},
                  keep: {},
                  edits: undefined,
                  ignored: undefined,
                })
              }
            >
              <RotateCcw />
              Reset
            </button>
          )}
        </div>
        <div className="panes">
          {shown.map((t) =>
            big && preview ? (
              <OutputPreview
                key={p.id + t.key}
                crop={
                  proof === c
                    ? t
                    : { ...t, photo: { ...t.photo, effects: undefined } }
                }
                toggle={() =>
                  patch(p, { keep: { ...p.keep, [t.key]: !t.kept } })
                }
                c={proof}
              />
            ) : (
              <View
                key={t.key}
                handles={
                  big &&
                  handles &&
                  t.key === (crops.find((a) => a.key === slot) ?? crops[0]).key
                }
                ratioLock={ratioLock}
                t={t}
                boxes={boxes}
                shade={shade ? pattern : ""}
                edit={(changes) => patch(p, changes)}
              />
            ),
          )}
          {!shown.length && (
            <div className="pane">
              <div className="excluded">
                <img src={p.src} alt="" />
              </div>
              <div className="row skipReason">
                <span>
                  {crops.length
                    ? crops[0].key + " hidden by filter"
                    : !keys.some((k) => c[k].enabled)
                      ? "Both sizes off"
                      : shape(p) === "Square"
                        ? "Strict matching skips squares"
                        : shape(p) + " size off"}
                </span>
                <button
                  onClick={() => {
                    if (crops.length) changeView("Both sizes");
                    else {
                      close();
                      switchPanel("Sizes");
                    }
                  }}
                >
                  {crops.length ? "Show both" : "Edit sizes"}
                </button>
              </div>
            </div>
          )}
        </div>
      </>
    );
  }
  return (
    <div
      className="app"
      data-panel={panel}
      onDragOver={(e) => {
        e.preventDefault();
        if (!scanning) hover(true);
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) hover(false);
      }}
      onDrop={async (e) => {
        e.preventDefault();
        hover(false);
        try {
          add(await dropped(e.dataTransfer));
        } catch {
          tell("Could not read the folder. Try Add folder.");
        }
      }}
    >
      <header>
        <div className="brand">
          <svg viewBox="0 0 40 40" width="37" height="37">
            <rect width="40" height="40" rx="11" fill="currentColor" />
            <path
              d="M12 7v18q0 3 3 3h18M7 12h18q3 0 3 3v18"
              stroke="white"
              strokeWidth="3.2"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="20" cy="20" r="2.7" fill="white" />
          </svg>
          SmartCrop <span className="version">v{__VERSION__}</span>
        </div>
        <span className="local">
          <LockKeyhole size={15} />
          Processed locally
        </span>
        <button
          className="help"
          title={device.touch ? "Using SmartCrop" : "Using SmartCrop (F1)"}
          aria-label="Help"
          aria-haspopup="dialog"
          onClick={() => show("help")}
        >
          <CircleHelp size={20} />
          <span>Help</span>
        </button>
        <button
          className="primary export"
          disabled={!tasks.length || !canExport}
          onClick={() => show("export")}
        >
          <Download />
          Export{tasks.length ? " (" + tasks.length + ")" : ""}
          <ChevronDown size={15} />
        </button>
      </header>
      <input
        hidden
        multiple
        type="file"
        accept={accept}
        ref={inputs}
        onChange={(e) => {
          add(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <input
        hidden
        multiple
        type="file"
        {...{ webkitdirectory: "" }}
        ref={folders}
        onChange={(e) => {
          add(Array.from(e.target.files ?? []));
          e.target.value = "";
        }}
      />
      <main>
        <div className="toolbar">
          <h1>
            Photos <span>{photos.length}</span>
          </h1>
          {photos.length ? (
            <div className="imports">
              <button
                className="outline reviewAll"
                disabled={!tasks.length || !canExport}
                onClick={() => show("review")}
              >
                Preview all
              </button>
              {buttons}
              <button
                className="danger"
                title="Clear all"
                onClick={() => show("clear")}
                disabled={scanning}
              >
                <Trash2 />
              </button>
            </div>
          ) : (
            <button
              className="sample"
              disabled={scanning}
              onClick={() => show("samples")}
            >
              <Images />
              Try sample photos
            </button>
          )}
        </div>
        {c.autoFocus && !!photos.length && (
          <div className="focusBanner" role="status">
            <ScanFace size={17} />
            <div className="meter">
              {!busy && <ToolStatus />}
              <div className="meterLine">
                <strong>
                  AI subject framing{focusPaused ? " · Paused" : ""}
                </strong>
                <span>
                  {pending || busy
                    ? framed.toLocaleString() +
                      " of " +
                      eligible.length.toLocaleString() +
                      (busy ? " so far" : " photos") +
                      (pending && !focusPaused && focusRate > 0
                        ? " · " + focusRate.toFixed(1) + "/s"
                        : "")
                    : "On · " +
                      framed.toLocaleString() +
                      " processed" +
                      (c.scanFaces ? " · Faces first" : "")}
                </span>
              </div>
              {(pending || busy) && (
                <progress
                  aria-label="AI subject framing progress"
                  max={eligible.length || 1}
                  value={framed}
                />
              )}
            </div>
            {pending && (
              <button
                aria-label={
                  focusPaused
                    ? "Resume AI subject framing"
                    : "Pause AI subject framing"
                }
                title={
                  focusPaused
                    ? "Resume AI subject framing"
                    : "Pause AI subject framing"
                }
                onClick={() => setFocusPaused(!focusPaused)}
              >
                {focusPaused ? <Play size={16} /> : <Pause size={16} />}
              </button>
            )}
            <button
              disabled={locked}
              onClick={() => update({ autoFocus: false })}
            >
              Turn off
            </button>
          </div>
        )}
        {scanning && !locked && (
          <div className="progress">
            <div className="meter">
              <ToolStatus />
              <div className="meterLine">
                <strong>
                  {paused
                    ? "Paused"
                    : c.scanFaces
                      ? "Scanning"
                      : "Loading photos"}
                </strong>
                {!locked && (
                  <span>
                    {progress.done.toLocaleString()} of{" "}
                    {progress.total.toLocaleString()} photos
                    {progress.done >= 5 && !paused
                      ? " · " + progress.rate.toFixed(1) + "/s"
                      : ""}
                  </span>
                )}
              </div>
              {!locked && (
                <progress
                  aria-label="Photo import progress"
                  max={progress.total || 1}
                  value={progress.done}
                />
              )}
            </div>
            {!locked && (
              <button
                className="outline"
                onClick={() => {
                  task.paused = !paused;
                  pause(!paused);
                }}
              >
                {paused ? <Play /> : <Pause />}
                {paused ? "Resume" : "Pause"}
              </button>
            )}
            <button
              className="cancel"
              onClick={() => {
                task.stop = true;
                if (task.schedule) task.schedule.stopped = true;
                cancelScan();
              }}
            >
              Cancel
            </button>
          </div>
        )}
        {!photos.length ? (
          <div className="drop">
            <div className="photos" aria-hidden>
              <img src={sunset} />
              <img src={lake} />
              <img src={peaks} />
            </div>
            <h2>
              {device.touch
                ? "Choose photos to crop"
                : "Drop photos or folders here"}
            </h2>
            <p>
              {c.scanFaces
                ? "Automatically crop around faces in multiple sizes at once."
                : c.autoFocus
                  ? "Frame subjects automatically without scanning faces."
                  : "Start with centered crops and adjust them by hand."}
            </p>
            <div className="actions">{buttons}</div>
            <small>JPG, PNG, HEIC, TIFF, WebP, AVIF and more</small>
          </div>
        ) : (
          <fieldset disabled={locked}>
            <button
              className="mobileFilter"
              aria-expanded={filtersOpen}
              onClick={() => openFilters(!filtersOpen)}
            >
              <SlidersHorizontal size={15} />
              Filters & view
              <span>
                {filter} · {view}
              </span>
              <ChevronDown size={15} />
            </button>
            <div className="filters" data-open={filtersOpen}>
              <Select
                label="Filter"
                initial="All photos"
                value={filter}
                options={[
                  "All photos",
                  ...(c.scanFaces ? ["Faces found", "No face"] : []),
                  "Skipped",
                  "Issues",
                ]}
                onChange={(v) => {
                  filterBy(v);
                  scrollToStart();
                }}
              />
              <Select
                label="Orientation"
                initial="All shapes"
                value={orient}
                options={["All shapes", ...keys, "Square"]}
                onChange={(v) => {
                  orientBy(v);
                  scrollToStart();
                }}
              />
              <Select
                label="Preview sizes"
                initial="Both sizes"
                value={view}
                options={["Both sizes", ...keys]}
                onChange={changeView}
              />
              <div className="orderControls">
                <Select
                  label="Sort by"
                  value={order}
                  options={
                    c.scanFaces
                      ? sortFields
                      : sortFields.filter((field) => field !== "Face count")
                  }
                  onChange={(field) => {
                    sortBy(field);
                    scrollToStart();
                  }}
                />
                <button
                  aria-label={descending ? "Sort ascending" : "Sort descending"}
                  title={
                    descending
                      ? "Descending · Switch to ascending"
                      : "Ascending · Switch to descending"
                  }
                  onClick={() => {
                    reverse(!descending);
                    scrollToStart();
                  }}
                >
                  {descending ? (
                    <ArrowDownWideNarrow size={16} />
                  ) : (
                    <ArrowUpNarrowWide size={16} />
                  )}
                </button>
              </div>
              <div className="overlays">
                {c.scanFaces && (
                  <label>
                    <Toggle
                      name="Face boxes"
                      on={boxes}
                      change={() => box(!boxes)}
                    />
                    Face boxes
                  </label>
                )}
                <label>
                  <Toggle name="Shade" on={shade} change={() => dim(!shade)} />
                  Shade
                </label>
                {shade && (
                  <div className="shadeStyle">
                    {["Solid", "Zebra"].map((name) => (
                      <button
                        key={name}
                        aria-pressed={pattern === name}
                        onClick={() => patternTo(name)}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                title="Browse sample photos"
                disabled={scanning}
                onClick={() => show("samples")}
              >
                <Images size={15} />
                Samples
              </button>
              {c.scanFaces && (
                <button
                  disabled={scanning}
                  onClick={() => {
                    const missed = rows
                      .filter((r) => !r.count && !r.p.error)
                      .map((r) => r.p);
                    if (!missed.length) tell("No missed faces to rescan.");
                    void run(missed, c, true);
                  }}
                >
                  <RotateCcw size={14} /> Retry missed
                </button>
              )}
            </div>
            {picked.length > 0 && (
              <div
                className="selectionPanel"
                role="region"
                aria-label="Selected photos"
              >
                <PhotoEffects
                  hiddenCount={hiddenCount}
                  canExport={canExport}
                  onExport={() => show("exportSelected")}
                  clear={() => selection.bulk(false)}
                  visibleControl={
                    <>
                      <label>
                        <input
                          type="checkbox"
                          checked={allPicked}
                          disabled={!selectable.length}
                          ref={(el) => {
                            if (el)
                              el.indeterminate =
                                !allPicked &&
                                selectable.some((r) => r.p.picked);
                          }}
                          onChange={selection.toggleVisible}
                        />
                        Select visible
                      </label>
                      <small
                        aria-live="polite"
                        className={selection.hint ? "rangeHint" : ""}
                      >
                        {selection.hint ||
                          (device.touch
                            ? "Tap the corner of another photo to toggle it."
                            : "Shift for a range · " +
                              device.modifier +
                              "-click to toggle · Esc to clear")}
                      </small>
                    </>
                  }
                  c={c}
                  items={picked}
                  apply={(changes) => applyEffects(picked, changes)}
                />
              </div>
            )}
            <Gallery
              grid={grid}
              items={visible}
              stacked={(r) => view === "Both sizes" && r.crops.length > 1}
              render={(r) => (
                <article
                  {...selection.card(r.p)}
                  key={r.p.id}
                  onGotPointerCapture={() => setDraggingId(r.p.id)}
                  onLostPointerCapture={() => setDraggingId("")}
                >
                  <div className="row">
                    <div className="pick">
                      {!r.p.error && (
                        <label
                          className="pickCorner"
                          title={r.p.picked ? "Deselect photo" : "Select photo"}
                        >
                          <input
                            type="checkbox"
                            aria-label={"Select " + r.p.file.name}
                            checked={!!r.p.picked}
                            data-pick={selection.indexes.get(r.p.id)}
                            onKeyDown={(e) => selection.keyboard(r.p, e)}
                            onChange={(e) =>
                              selection.choose(
                                r.p,
                                e.nativeEvent as MouseEvent,
                                true,
                              )
                            }
                          />
                          <PhotoIcon size={16} aria-hidden="true" />
                        </label>
                      )}
                      <strong title={r.p.file.name}>{r.p.file.name}</strong>
                    </div>
                    {r.p.effects && (
                      <button
                        className="effectTag"
                        title="Edit photo effects"
                        onClick={() => show(r.p.id)}
                      >
                        {[
                          r.p.effects.engine,
                          r.p.effects.upscale,
                          r.p.effects.background,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </button>
                    )}
                    {!r.p.error && (
                      <button
                        title="Open preview"
                        aria-label="Quick edit"
                        onClick={() => show(r.p.id)}
                      >
                        <Expand />
                      </button>
                    )}
                    <button
                      className="danger"
                      title="Remove"
                      onClick={() => {
                        removed.current.add(r.p.id);
                        forgetPreviews(r.p.file);
                        URL.revokeObjectURL(r.p.src);
                        set((list) => list.filter((x) => x !== r.p));
                      }}
                    >
                      <X />
                    </button>
                  </div>
                  {r.p.error ? (
                    <>
                      <p>{r.p.error}</p>
                      <button disabled={scanning} onClick={() => run([r.p])}>
                        Retry
                      </button>
                    </>
                  ) : (
                    views(r)
                  )}
                </article>
              )}
            />
          </fieldset>
        )}
        {!!issueButton && <footer>{issueButton}</footer>}
      </main>
      <nav className="mobileNav" aria-label="Workspace">
        {(
          [
            ["Photos", Images],
            ["Sizes", CropIcon],
            ["Framing", ScanFace],
            ["Output", FileOutput],
          ] as const
        ).map(([name, Icon]) => (
          <button
            key={name}
            aria-pressed={panel === name}
            onClick={() => switchPanel(name)}
          >
            <Icon size={19} />
            {name}
          </button>
        ))}
      </nav>
      <fieldset ref={settingsPane} className="sidebar" disabled={locked}>
        <Settings
          importing={!!busy}
          dirty={
            !boxes ||
            !shade ||
            pattern !== "Zebra" ||
            order !== "Date added" ||
            descending ||
            filter !== "All photos" ||
            orient !== "All shapes" ||
            view !== "Both sizes" ||
            photos.some((p) => p.effects !== undefined || !!p.ignored?.length)
          }
          tasks={tasks}
          tab={tab}
          set={switchPanel}
          c={c}
          update={update}
          reset={() => {
            selection.forget();
            update(defaults);
            box(true);
            dim(true);
            patternTo("Zebra");
            sortBy("Date added");
            reverse(false);
            filterBy("All photos");
            orientBy("All shapes");
            changeView("Both sizes");
            set((list) =>
              list.map((p) => ({
                ...p,
                effects: undefined,
                ignored: undefined,
                picked: false,
              })),
            );
            tell("Settings restored");
          }}
          resetDrags={() => {
            set((list) =>
              list.map((p) => ({
                ...p,
                manual: {},
                ignored: undefined,
                edits: undefined,
              })),
            );
            tell("Manual crops reset");
          }}
        />
      </fieldset>
      {drag && <div className="overlay">Drop photos or folders here</div>}
      {modal === "samples" && (
        <Dialog large title="Sample library" close={close}>
          <Samples
            existing={photos.map((p) => p.file)}
            autoFocus={c.autoFocus}
            add={(files, autoFocus) => {
              update({ autoFocus });
              close();
              add(files);
            }}
          />
        </Dialog>
      )}
      {modal === "help" && (
        <Dialog title="Using SmartCrop" close={close}>
          <Guide
            samples={!photos.length && !scanning}
            open={(name) => {
              close();
              if (name === "samples") show("samples");
              else switchPanel(name);
            }}
          />
        </Dialog>
      )}
      {modal === "clear" && (
        <Dialog title="Clear all photos?" close={close}>
          <p>
            This removes all photos and manual adjustments. Original files stay
            untouched.
          </p>
          <div className="actions">
            <button onClick={close}>Cancel</button>
            <button
              className="primary danger"
              onClick={() => {
                forgetPreviews();
                photos.forEach((p) => URL.revokeObjectURL(p.src));
                selection.forget();
                set([]);
                report([]);
                close();
              }}
            >
              Clear photos
            </button>
          </div>
        </Dialog>
      )}
      {modal === "issues" && (
        <Dialog title="Import issues" close={close}>
          {issues.map((s, i) => (
            <p key={i}>{s}</p>
          ))}
          {problems.map(({ p }) => (
            <p key={p.id}>
              {p.file.name} · {p.error || p.warning}
            </p>
          ))}
          {!!problems.length && (
            <button
              className="outline"
              disabled={scanning}
              onClick={() => {
                close();
                void run(problems.map((r) => r.p));
              }}
            >
              Retry all
            </button>
          )}
          {!!issues.length && (
            <button
              onClick={() => {
                report([]);
                close();
              }}
            >
              Dismiss import notices
            </button>
          )}
        </Dialog>
      )}
      {exporting && (
        <Dialog
          pending
          title={
            stopping
              ? "Canceling export…"
              : exporting.mode === "Folder"
                ? "Saving to folder"
                : exporting.mode === "ZIP" || exporting.mode === "Disk"
                  ? "Creating ZIP"
                  : "Preparing downloads"
          }
          close={close}
        >
          <ExportMeter session={exporting} />
          <button
            className="outline"
            disabled={stopping}
            onClick={() => {
              exporting.controller.abort();
              stop(true);
            }}
          >
            Cancel export
          </button>
        </Dialog>
      )}
      {(modal === "export" || selectionOnly) && (
        <Dialog
          title={
            "Export " +
            exportItems.length +
            (exportItems.length === 1 ? " crop" : " crops")
          }
          close={close}
        >
          {largeExport && !recommended && (
            <p>
              For a large collection, export smaller selections if memory is
              limited. Each ZIP must be under 4 GB.
            </p>
          )}
          <div className="exportOptions">
            {picked.length > 0 && (
              <div
                className="exportScope"
                role="group"
                aria-label="Photos to export"
              >
                <button
                  aria-pressed={!selectionOnly}
                  onClick={() => show("export")}
                >
                  All photos ({photos.length})
                </button>
                <button
                  aria-pressed={selectionOnly}
                  onClick={() => show("exportSelected")}
                >
                  Selected ({picked.length})
                </button>
              </div>
            )}
            <p aria-live="polite">
              {paused ? "Includes completed photos only. " : ""}
              {selectionOnly
                ? "Only kept crops from selected photos."
                : "All kept crops across filters."}
              {selectionOnly && hiddenCount > 0
                ? " Includes " + hiddenCount + " selected outside this view."
                : ""}{" "}
              {c.format} format
            </p>
            {!exportItems.length && (
              <p role="status">
                No kept crops. Keep a crop or change the selection to export.
              </p>
            )}
            {!selectionOnly && exportItems.length > 0 && (
              <button className="reviewLink" onClick={() => show("review")}>
                Preview all
              </button>
            )}
            {problem && (
              <p role="alert" style={{ overflowWrap: "anywhere" }}>
                {problem}
              </p>
            )}
            <div className="exportSizes">
              {keys.map((k) => {
                const sizes = new Set<string>();
                for (const t of exportItems) {
                  if (t.key !== k) continue;
                  const { w, h } = dimensions(t, c);
                  sizes.add(w + " × " + h);
                }
                return (
                  sizes.size > 0 && (
                    <span key={k}>
                      {k} ·{" "}
                      {sizes.size <= 2
                        ? [...sizes].join(", ")
                        : sizes.size + " different resolutions"}
                    </span>
                  )
                );
              })}
            </div>
            {(
              [
                [
                  "ZIP",
                  "Download ZIP",
                  "One archive organized by size · 4 GB limit",
                  FileArchive,
                ],
                [
                  "Disk",
                  "Save ZIP to disk",
                  "Write as you go · Supports over 4 GB (ZIP64)",
                  FileArchive,
                ],
                [
                  "Resume",
                  "Resume folder export",
                  "Verify " +
                    recoverable +
                    " saved crops in the same folder, then continue",
                  RotateCcw,
                ],
                [
                  "Folder",
                  "Save to folder",
                  recoverable
                    ? "Start over with new files and replace the saved progress"
                    : "Write directly to subfolders by size",
                  FolderDown,
                ],
                [
                  "Files",
                  "Download individual files",
                  "Your browser may ask to allow multiple downloads.",
                  Files,
                ],
              ] as const
            )
              .slice()
              .sort(
                ([a], [b]) =>
                  Number(b === recommended) - Number(a === recommended),
              )
              .map(
                ([mode, label, detail, Icon]) =>
                  (mode !== "Resume" ||
                    (device.folder && !!crypto.subtle && recoverable > 0)) &&
                  (mode !== "Disk" || canSaveZip) &&
                  (mode !== "Folder" || device.folder) && (
                    <button
                      key={mode}
                      data-recommended={mode === recommended || undefined}
                      aria-description={
                        mode === recommended
                          ? "Recommended for large exports. Writes directly to disk."
                          : detail
                      }
                      disabled={
                        !!problem ||
                        !exportItems.length ||
                        (mode === "ZIP" && exportItems.length >= 65535)
                      }
                      aria-label={label}
                      onClick={() => output(mode, exportItems)}
                    >
                      <Icon />
                      <span>
                        {label}
                        {mode === recommended && (
                          <span className="recommend">Recommended</span>
                        )}
                        <small>
                          {mode === "ZIP" && exportItems.length >= 65535
                            ? "Select at most 65,534 crops for one ZIP."
                            : detail}
                        </small>
                      </span>
                      <ChevronRight />
                    </button>
                  ),
              )}
          </div>
        </Dialog>
      )}
      {modal === "review" && (
        <Dialog large title="Preview all" close={close}>
          <PreviewAll
            exportBatch={() => show("export")}
            c={c}
            tasks={tasks}
            open={(t) => {
              fromReview(true);
              choose(t.key);
              previewOutput(3);
              show(t.photo.id);
            }}
          />
        </Dialog>
      )}
      {selected && (
        <Dialog large title={selected.p.file.name} close={close}>
          <div className="quickLayout">
            <div className="quickCanvas">
              {!!selected.crops.length && (
                <PreviewModes
                  mode={preview}
                  change={previewOutput}
                  c={c}
                  p={selected.p}
                />
              )}
              {compact && selected.crops.length > 1 && (
                <div className="slotTabs">
                  {selected.crops.map((t) => (
                    <button
                      key={t.key}
                      aria-pressed={
                        t.key ===
                        (
                          selected.crops.find((a) => a.key === slot) ??
                          selected.crops[0]
                        ).key
                      }
                      onClick={() => choose(t.key)}
                    >
                      {t.key}
                    </button>
                  ))}
                </div>
              )}
              {views(selected, true)}
            </div>
            <QuickTools
              handles={handles}
              setHandles={setHandles}
              ratioLock={ratioLock}
              lockRatio={lockRatio}
              slot={slot}
              choose={choose}
              compact={compact}
              c={c}
              p={selected.p}
              crops={selected.crops}
              edit={(changes) => patch(selected.p, changes)}
              apply={(changes) => applyEffects([selected.p], changes)}
              change={previewOutput}
            />
          </div>
          <div className="row photoNav">
            {reviewing && (
              <button
                className="backReview"
                onClick={() => {
                  close();
                  show("review");
                }}
              >
                All previews
              </button>
            )}
            <button onClick={() => step(-1)}>
              <ChevronLeft />
              Previous
            </button>
            <span className="navCount">
              {navigation.indexOf(selected) + 1} / {navigation.length}
            </span>
            <button onClick={() => step(1)}>
              Next
              <ChevronRight />
            </button>
            <button
              disabled={!canExport || !selected.crops.some((t) => t.kept)}
              className="primary"
              onClick={() =>
                output(
                  "Files",
                  selected.crops.filter((t) => t.kept),
                )
              }
            >
              Download kept
            </button>
          </div>
        </Dialog>
      )}
      {message && (
        <div
          role={message.startsWith("Export failed") ? "alert" : "status"}
          className="toast"
        >
          {message.startsWith("Export failed") && <TriangleAlert />}
          {/^(Saved ZIP|Saved to folder|.*download requested|Downloads? requested)/.test(
            message,
          ) && <Check />}
          {message}
          <button aria-label="Dismiss notification" onClick={() => tell("")}>
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
