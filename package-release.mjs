import { readFileSync, writeFileSync } from "node:fs";
const read = (file) => readFileSync(file, "utf8");
const notices = [
  "@zip.js/zip.js","exifr","react",
  "react-dom",
  "scheduler",
  "lucide-react",
  "fflate","pica","glur","webworkify","multimath",
  "@fontsource-variable/inter",
].map((dep) => dep + "\n" + read("node_modules/" + dep + "/LICENSE"));
notices.push(read("src/samples/credits.txt"),"object-assign\n"+read("node_modules/object-assign/license"),"MediaPipe Selfie Segmentation, Google, ONNX conversion by ONNX Community, Apache License 2.0",
  "ImageMagick Studio LLC and magick-wasm\n"+read("node_modules/@imagemagick/magick-wasm/NOTICE"),
  "U²-Net small by Xuebin Qin et al. (ONNX via rembg) and ONNX Model Zoo super-resolution-10, Apache License 2.0",
  "YuNet\n"+read("src/yunet-license.txt"),"ONNX Runtime\n"+read("src/ort-license.txt"), read("Apache-2.0.txt"),
);
// Vite inlines the runtime and models in the head. Let the browser paint
// the startup state before it receives the large module on a slow connection.
const built = read("dist/index.html");
const start = built.indexOf('<script type="module"');
const end = built.indexOf("</script>", start) + "</script>".length;
const body = built.lastIndexOf("</body>");
if (start < 0 || end <= start || body <= end) throw Error("Missing inline app module");
const ordered = built.slice(0, start) + built.slice(end, body) + built.slice(start, end) + built.slice(body);
const html = ordered.replace(
  "</body>",
  () =>
    '<template id="third-party-notices">' +
    notices.join("\n\n").replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
    "</template></body>",
);
writeFileSync("SmartCrop.html", html);
writeFileSync("dist/index.html", html);
