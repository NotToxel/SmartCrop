import { usePanel } from "./Settings";
import { Check, X, ScanFace, Focus, ScanSearch, Pencil } from "lucide-react";
import type { Crop } from "./crop";
function Fit({ t }: { t: Crop }) {
  const panel = usePanel();
  const cut = t.faces.length - t.fullyInside - t.outside;
  const reason =
    t.photo.keep[t.key] !== undefined
      ? "You chose to " + (t.kept ? "keep" : "skip") + " this crop."
      : t.photo.manual[t.key]
        ? "Moving the crop keeps it even below the minimum."
        : t.kept
          ? "Meets the minimum fit."
          : "Below the minimum fit.";
  const counts =
    t.fullyInside +
    " fully inside · " +
    cut +
    " cut · " +
    t.outside +
    " outside";
  return (
    <>
      <button
        {...panel.button}
        className="fitInfo"
        title={counts}
        aria-label={t.key + " face fit details, " + t.fit + "% fit, " + counts}
      >
        <ScanFace />
        {t.faces.length > 1 && t.fullyInside !== t.faces.length
          ? t.fullyInside + "/" + t.faces.length + " · "
          : ""}
        {t.fit}% fit
      </button>
      <div
        {...panel.body}
        className="floatingPanel fitPanel"
        role="group"
        aria-label="Face fit details"
      >
        <div className="row">
          <strong>
            {t.key} · {t.fit}% fit
          </strong>
          <button onClick={panel.close}>Done</button>
        </div>
        <p>{counts}</p>
        <p>
          {t.strict
            ? "Every face uses the least visible face. One outside the crop makes the score 0%."
            : "Balanced measures the percentage of total face area inside the frame. Small background faces count less."}
        </p>
        <p>
          Minimum {t.threshold}% · {reason}
        </p>
        {t.detected.length > 1 && (
          <p>Use Faces to include in Quick Edit to exclude background faces.</p>
        )}
      </div>
    </>
  );
}
export function CropDetails({ t, toggle }: { t: Crop; toggle: () => void }) {
  const manual = !!t.photo.manual[t.key];
  const edited = manual || !!t.photo.edits?.[t.key];
  const subject = !manual && t.focus && t.focus.label !== "Centered";
  const Icon = subject ? ScanSearch : manual ? Pencil : Focus;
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
        {t.faces.length ? (
          <Fit t={t} />
        ) : (
          <span className={subject ? "subjectLabel" : ""}>
            <Icon />
            {manual ? "Manual" : (t.focus?.label ?? "Centered")}
          </span>
        )}
        {edited && <span className="edited">Edited</span>}
      </small>
    </div>
  );
}
