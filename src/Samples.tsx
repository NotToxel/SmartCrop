import { useState } from "react";
import { Check } from "lucide-react";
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
export async function sampleFiles(indices = [0, 1, 2, 3, 4]) {
  return Promise.all(
    indices.map(async (i) => {
      const [name, data] = library[i];
      const blob = await (await fetch(data)).blob();
      return new File([blob], name, { type: blob.type, lastModified: 1 });
    }),
  );
}
export function Samples({
  add,
  existing,
}: {
  add: (files: File[]) => void;
  existing: File[];
}) {
  const [chosen, select] = useState<number[]>([]);
  const available = library
    .map((_, i) => i)
    .filter(
      (i) =>
        !existing.some((f) => f.name === library[i][0] && f.lastModified === 1),
    );
  return (
    <>
      <div className="row">
        <button
          onClick={() =>
            select(chosen.length === available.length ? [] : available)
          }
        >
          {chosen.length === available.length
            ? "Clear selection"
            : "Select all"}
        </button>
        <button
          className="primary"
          disabled={!chosen.length}
          onClick={async () => add(await sampleFiles(chosen))}
        >
          Add selected ({chosen.length})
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
            <img src={url} alt="" />
            <span>
              {chosen.includes(i) && <Check size={15} />}
              {name.split(".")[0].replaceAll("_", " ")}
            </span>
          </button>
        ))}
      </div>
    </>
  );
}
