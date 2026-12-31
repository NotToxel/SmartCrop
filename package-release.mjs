import { readFileSync, writeFileSync } from "node:fs";
const read = (file) => readFileSync(file, "utf8");
const notices = [
  "exifr","react",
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
const html = read("dist/index.html").replace(
  "</body>",
  () =>
    '<template id="third-party-notices">' +
    notices.join("\n\n").replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
    "</template></body>",
);
writeFileSync("SmartCrop.html", html);
writeFileSync("dist/index.html", html);
