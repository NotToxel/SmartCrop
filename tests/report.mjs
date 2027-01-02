import { readFileSync, writeFileSync } from "node:fs";
const rows = JSON.parse(
  readFileSync(
    process.argv[2] || "node_modules/.cache/cropperoni/results.json",
    "utf8",
  ),
);
const mean = (arr, k) => arr.reduce((n, r) => n + r[k], 0) / arr.length;
const median = (arr, k) => {
  const v = arr.map((r) => r[k]).sort((a, b) => a - b);
  return (v[Math.floor(v.length / 2)] + v[Math.floor((v.length - 1) / 2)]) / 2;
};
const groups = Map.groupBy(rows, (r) => r.mode + " " + r.engine);
const summary = [];
for (const [group, a] of groups) {
  const stats = { test: group, n: a.length, ms: median(a, "ms").toFixed(1) };
  if (a[0].iou !== undefined)
    Object.assign(stats, {
      iou: mean(a, "iou").toFixed(2),
      edgeError: mean(a, "edgeError").toFixed(2),
      reuse:
        a[0].reuse === undefined ? undefined : median(a, "reuse").toFixed(2),
    });
  else
    Object.assign(stats, {
      psnr: mean(a, "psnr").toFixed(2),
      kB: (mean(a, "bytes") / 1000).toFixed(1),
    });
  summary.push(stats);
}
console.table(summary);
const fields = [
  "name",
  "mode",
  "engine",
  "ms",
  "bytes",
  "psnr",
  "iou",
  "edgeError",
  "reuse",
  "fp",
  "fn",
];
if (process.argv[3])
  writeFileSync(
    process.argv[3],
    [
      fields.join(","),
      ...rows.map((row) =>
        fields
          .map((k) =>
            typeof row[k] === "number" ? Number(row[k].toFixed(3)) : row[k],
          )
          .join(","),
      ),
    ].join("\n") + "\n",
  );
