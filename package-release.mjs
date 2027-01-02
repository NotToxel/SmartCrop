import { gzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const read = (file) => readFileSync(file, "utf8");
const notices = [
  "@zip.js/zip.js",
  "exifr",
  "react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "fflate",
  "pica",
  "glur",
  "webworkify",
  "multimath",
  "@fontsource-variable/inter",
].map((dep) => dep + "\n" + read("node_modules/" + dep + "/LICENSE"));
notices.push(
  read("src/samples/credits.txt"),
  "object-assign\n" + read("node_modules/object-assign/license"),
  "MediaPipe Selfie Segmentation, Google, ONNX conversion by ONNX Community, Apache License 2.0",
  "ImageMagick Studio LLC and magick-wasm\n" +
    read("node_modules/@imagemagick/magick-wasm/NOTICE"),
  "U²-Net small by Xuebin Qin et al. (ONNX via rembg) and ONNX Model Zoo super-resolution-10, Apache License 2.0",
  "YuNet\n" + read("src/yunet-license.txt"),
  "ONNX Runtime\n" + read("src/ort-license.txt"),
  read("Apache-2.0.txt"),
);
// Vite inlines the runtime and models in the head. Let the browser paint
// the startup state before it receives the large module on a slow connection.
const built = read("dist/index.html");
const start = built.indexOf('<script type="module"');
const end = built.indexOf("</script>", start) + "</script>".length;
const body = built.lastIndexOf("</body>");
if (start < 0 || end <= start || body <= end)
  throw Error("Missing inline app module");
const ordered =
  built.slice(0, start) +
  built.slice(end, body) +
  built.slice(start, end) +
  built.slice(body);
const html = ordered.replace(
  "</body>",
  () =>
    '<template id="third-party-notices">' +
    notices.join("\n\n").replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
    "</template></body>",
);
writeFileSync("Cropperoni.html", html);
// The hosted editor shares the standalone code, but downloads the exact
// compressed bytes for each capability on demand from the same site.
let site = html;
for (const path of JSON.parse(read("model-files.json"))) {
  const bytes = gzipSync(readFileSync(path));
  const digest = createHash("sha256").update(bytes).digest("hex");
  const url = "./model-" + digest + ".bin";
  const payload = bytes.toString("base64");
  if (!site.includes(payload)) throw Error("Missing embedded runtime: " + path);
  site = site.replaceAll(payload, url);
  writeFileSync("dist/" + url, bytes);
}
// Keep the starter mix embedded. Additional examples are only needed
// when opening the sample picker.
for (const name of readdirSync("src/samples")) {
  if (!/\.(png|jpg)$/.test(name)) continue;
  const bytes = readFileSync("src/samples/" + name);
  const type = name.endsWith(".png") ? "png" : "jpeg";
  const payload = "data:image/" + type + ";base64," + bytes.toString("base64");
  if (!site.includes(payload)) throw Error("Missing sample: " + name);
  site = site.replaceAll(payload, "./sample-" + name);
  writeFileSync("dist/sample-" + name, bytes);
}
writeFileSync("dist/index.html", site);
writeFileSync("dist/favicon.ico", readFileSync("src/brand/favicon.ico"));
