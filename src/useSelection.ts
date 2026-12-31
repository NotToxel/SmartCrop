import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
  type MouseEvent as ReactMouseEvent,
  type KeyboardEvent as ReactKeyEvent,
} from "react";
import type { Photo } from "./crop";

type Keys = Pick<MouseEvent, "shiftKey" | "metaKey" | "ctrlKey">;
type Anchor = { file: File; add: boolean; baseline: Set<string> };

// Order always follows the filtered list, including virtualized rows off screen.
export function useSelection(
  visible: Photo[],
  picked: Photo[],
  set: Dispatch<SetStateAction<Photo[]>>,
  inactive: boolean,
) {
  const anchor = useRef<Anchor | null>(null);
  const pointer = useRef<File | null>(null);
  const [target, hover] = useState<File | null>(null);
  const [shift, hold] = useState(false);
  const [additive, extend] = useState(false);
  const down = useRef<{ x: number; y: number } | null>(null);
  function commit(ids: Set<string>) {
    set((list) =>
      list.map((p) =>
        !!p.picked === ids.has(p.id) ? p : { ...p, picked: ids.has(p.id) },
      ),
    );
  }
  const current = () => new Set(picked.map((p) => p.id));
  function bulk(all: boolean) {
    anchor.current = null;
    const ids = all ? current() : new Set<string>();
    if (all) for (const p of visible) ids.add(p.id);
    commit(ids);
  }
  function toggleVisible() {
    anchor.current = null;
    const ids = current(),
      add = visible.some((p) => !p.picked);
    for (const p of visible)
      if (add) ids.add(p.id);
      else ids.delete(p.id);
    commit(ids);
  }
  function range(end: File, keep: boolean) {
    const a = anchor.current;
    if (!a) return;
    const i = visible.findIndex((p) => p.file === a.file),
      j = visible.findIndex((p) => p.file === end);
    if (i < 0 || j < 0) return;
    const ids = keep ? current() : new Set(a.baseline);
    for (let k = Math.min(i, j); k <= Math.max(i, j); k++) {
      const id = visible[k].id;
      if (a.add) ids.add(id);
      else ids.delete(id);
    }
    return ids;
  }
  function choose(p: Photo, e: Keys, toggle: boolean) {
    if (inactive || p.error) return;
    const keep = e.ctrlKey || e.metaKey;
    if (e.shiftKey) {
      const ids = range(p.file, keep);
      if (ids) {
        commit(ids);
        return;
      }
    }
    const ids = toggle || keep ? current() : new Set<string>();
    const add = !ids.has(p.id);
    if (add) ids.add(p.id);
    else ids.delete(p.id);
    anchor.current = { file: p.file, add, baseline: ids };
    commit(ids);
  }
  const preview =
    shift && target && !inactive ? range(target, additive) : undefined;
  useEffect(() => {
    if (inactive) {
      hold(false);
      hover(null);
      return;
    }
    const clear = () => {
      pointer.current = null;
      hold(false);
      extend(false);
      hover(null);
    };
    function key(e: KeyboardEvent) {
      if (e.type === "keyup") {
        hold(e.shiftKey);
        extend(e.ctrlKey || e.metaKey);
        return;
      }
      if (
        e.defaultPrevented ||
        document.querySelector("select:open, :popover-open") ||
        e.target instanceof HTMLOptionElement
      )
        return;
      const el = e.target;
      if (
        el instanceof HTMLElement &&
        (el.isContentEditable ||
          el.matches("input:not([type=checkbox]),textarea"))
      )
        return;
      hold(e.shiftKey);
      if (e.shiftKey) hover(pointer.current);
      extend(e.ctrlKey || e.metaKey);

      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "a" &&
        visible.length
      ) {
        e.preventDefault();
        bulk(true);
      }
      if (e.key === "Escape") {
        bulk(false);
        clear();
      }
    }
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", clear);
    };
  });
  const changes = preview
    ? visible.filter((p) => preview.has(p.id) !== !!p.picked)
    : [];
  const removed = changes.filter((p) => p.picked).length;
  const added = changes.length - removed;
  function card(p: Photo) {
    const changing = preview && preview.has(p.id) !== !!p.picked;
    return {
      className: [
        p.picked ? "picked" : "",
        changing ? (p.picked ? "rangeRemove" : "rangeAdd") : "",
      ]
        .join(" ")
        .trim(),
      onPointerEnter: (e: React.PointerEvent) => {
        pointer.current = p.file;
        if (e.shiftKey) {
          hover(p.file);
          hold(true);
          extend(e.ctrlKey || e.metaKey);
        }
      },
      onPointerLeave: () => {
        pointer.current = null;
        if (shift) hover(null);
      },
      onPointerDownCapture: (e: React.PointerEvent) => {
        down.current = { x: e.clientX, y: e.clientY };
      },
      onClick: (e: ReactMouseEvent) => {
        if ((e.target as HTMLElement).closest("button,label,input") || p.error)
          return;
        if (
          down.current &&
          Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) > 4
        )
          return;
        choose(p, e, false);
      },
    };
  }
  function keyboard(p: Photo, e: ReactKeyEvent<HTMLInputElement>) {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      choose(p, e, true);
      return;
    }
    const article = e.currentTarget.closest("article")!;
    const grid = article.closest(".grid")!;
    const cols = getComputedStyle(
      article.parentElement!,
    ).gridTemplateColumns.split(" ").length;
    const step: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -cols,
      ArrowDown: cols,
    };
    if (!Object.hasOwn(step, e.key)) return;
    e.preventDefault();
    const dest = visible[visible.indexOf(p) + step[e.key]];
    if (!dest) return;
    if (e.shiftKey && !anchor.current)
      anchor.current = { file: p.file, add: true, baseline: current() };
    if (e.shiftKey || !(e.ctrlKey || e.metaKey)) choose(dest, e, false);
    const focus = () => {
      const el = grid.querySelector<HTMLInputElement>(
        '[data-pick="' + visible.indexOf(dest) + '"]',
      );
      el?.focus();
      return !!el;
    };
    if (!focus()) {
      grid.scrollBy(0, Math.sign(step[e.key]) * (article.clientHeight + 16));
      requestAnimationFrame(() => requestAnimationFrame(focus));
    }
  }
  const indexes = new Map(visible.map((p, i) => [p.id, i]));
  return {
    card,
    choose,
    keyboard,
    indexes,
    bulk,
    toggleVisible,
    forget: () => {
      anchor.current = null;
      hover(null);
    },
    hint: preview
      ? [
          added ? "Select " + added : "",
          removed ? "Deselect " + removed : "",
          preview.size + " total",
        ]
          .filter(Boolean)
          .join(" · ")
      : "",
  };
}
