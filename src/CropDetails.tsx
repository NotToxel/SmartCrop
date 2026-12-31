import { Check, X, ScanFace, Focus, ScanSearch, Pencil } from "lucide-react";
import type { Crop } from "./crop";
export function CropDetails({ t, toggle }: { t: Crop; toggle: () => void }) {
  const manual = !!t.photo.manual[t.key];
  const edited = manual || !!t.photo.edits?.[t.key];
  const subject = !manual && t.focus && t.focus.label !== "Centered";
  const Icon = t.faces.length
    ? ScanFace
    : subject
      ? ScanSearch
      : manual
        ? Pencil
        : Focus;
  return (
    <div className="cropDetails">
      <strong>{t.key}</strong>
      <button
        className={t.kept ? "keep" : "skip"}
        title={t.kept ? "Skip crop" : "Keep crop"}
        onClick={toggle}
      >
        {t.kept ? <Check /> : <X />}
        {t.kept ? "Kept" : "Skipped"}
      </button>
      <small>
        <span
          className={subject ? "subjectLabel" : ""}
          title={
            t.faces.length
              ? "Smallest percentage of a detected face inside the crop"
              : undefined
          }
        >
          <Icon />
          {t.faces.length
            ? t.fit + "% fit"
            : manual
              ? "Manual"
              : (t.focus?.label ?? "Centered")}
        </span>
        {edited && <span className="edited">Edited</span>}
      </small>
    </div>
  );
}
