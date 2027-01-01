import { useState } from "react";
import { Check, ScanSearch } from "lucide-react";
import portrait from "./Portrait.jpg";
import lake from "./Lake.jpg";
import friends from "./Friends.jpg";
import peaks from "./Peaks.jpg";
import sunset from "./Sunset.jpg";
const more = import.meta.glob<string>("./samples/*.{jpg,png}", {
  eager: true,
  import: "default",
});
const library = [
  ...Object.entries({ portrait, lake, friends, peaks, sunset }).map(
    ([name, data]) => [name[0].toUpperCase() + name.slice(1) + ".jpg", data],
  ),
  ...Object.entries(more).map(([path, data]) => [path.split("/").pop()!, data]),
];
async function sampleFiles(indices: number[]) {
  return Promise.all(
    indices.map(async (i) => {
      const [name, data] = library[i];
      const response = await fetch(data, { cache: "force-cache" });
      if (!response.ok) throw Error(name);
      const blob = await response.blob();
      return new File([blob], name, { type: blob.type, lastModified: 1 });
    }),
  );
}
export function Samples({
  add,
  existing,
  autoFocus,
}: {
  autoFocus: boolean;
  add: (files: File[], ai: boolean) => void;
  existing: File[];
}) {
  const available = library
    .map((_, i) => i)
    .filter(
      (i) =>
        !existing.some((f) => f.name === library[i][0] && f.lastModified === 1),
    );
  const starter = available.filter((i) => i < 5);
  const examples = available.filter((i) =>
    /^(Kingfisher|Pug|Truck|Half_Dome|Elephant)\./.test(library[i][0]),
  );
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [chosen, select] = useState(() => starter);
  const [ai, setAI] = useState(autoFocus);
  return (
    <>
      <div className="sampleChoices">
        <button
          disabled={!starter.length}
          aria-pressed={!!chosen.length && chosen.join() === starter.join()}
          onClick={() => {
            select(starter);
            setAI(autoFocus);
          }}
        >
          Starter mix
        </button>
        <button
          disabled={!examples.length}
          aria-pressed={!!chosen.length && chosen.join() === examples.join()}
          onClick={() => {
            select(examples);
            setAI(true);
          }}
        >
          <ScanSearch size={16} />
          Off-centre subjects
        </button>
        <button
          onClick={() =>
            select(chosen.length === available.length ? [] : available)
          }
        >
          {chosen.length === available.length
            ? "Clear selection"
            : "Select all"}
        </button>
      </div>
      <div className="reviewGrid samples">
        {library.map(([name, url], i) => (
          <button
            key={name}
            disabled={!available.includes(i)}
            aria-pressed={chosen.includes(i)}
            onClick={() =>
              select(
                chosen.includes(i)
                  ? chosen.filter((n) => n !== i)
                  : [...chosen, i],
              )
            }
          >
            <img loading="lazy" src={url} alt="" />
            <span>
              {!available.includes(i)
                ? "Added · "
                : chosen.includes(i) && <Check size={15} />}
              {name.split(".")[0].replaceAll("_", " ")}
            </span>
          </button>
        ))}
      </div>
      {failed && (
        <p role="alert">
          Couldn’t load the samples. Retry or add your own photos.
        </p>
      )}
      <div className="sampleActions">
        <label>
          <input
            type="checkbox"
            checked={ai}
            onChange={(e) => setAI(e.target.checked)}
          />
          AI subject framing for all photos
        </label>
        <button
          className="primary"
          disabled={loading || !chosen.length}
          onClick={async () => {
            setLoading(true);
            setFailed(false);
            try {
              add(await sampleFiles(chosen), ai);
            } catch {
              setFailed(true);
            } finally {
              setLoading(false);
            }
          }}
        >
          {loading
            ? "Loading samples…"
            : "Add selected (" + chosen.length + ")"}
        </button>
      </div>
    </>
  );
}
