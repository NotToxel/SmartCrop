import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";
import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
export default defineConfig({
  // ORT receives compressed wasmBinary directly. Avoid emitting two unused WASM URLs.
  worker: {
    plugins: () => [
      {
        name: "embedded-ort-runtime",
        enforce: "pre",
        transform(code, id) {
          if (id.endsWith("ort.wasm.bundle.min.mjs"))
            return code.replaceAll(
              'new URL("ort-wasm-simd-threaded.wasm",import.meta.url).href',
              '"ort-wasm-simd-threaded.wasm"',
            );
        },
      },
    ],
  },
  plugins: [
    react(),
    viteSingleFile(),
    {
      name: "local-vision",
      resolveId(id) {
        if (id === "virtual:vision") return "\0vision";
      },
      load(id) {
        if (id !== "\0vision") return;
        return (
          "export default " +
          JSON.stringify(
            [
              "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm",
              "src/yunet.onnx",
              "node_modules/@imagemagick/magick-wasm/dist/x86/magick.wasm",
            ].map((f) => gzipSync(readFileSync(f)).toString("base64")),
          )
        );
      },
    },
  ],
  build: { reportCompressedSize: false },
});
