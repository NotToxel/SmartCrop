// Benchmark-only engines. This module is injected into the test build, never the app.
import * as ort from "onnxruntime-web/wasm";
import parts from "virtual:vision";
import { gunzipSync } from "fflate";
const sessions = new Map();
let resizer;
window.alternative = async (file, w, h, engine) => {
  const source = await createImageBitmap(file);
  const surface = (width, height) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    return ctx;
  };
  const ctx = surface(w, h);
  if (engine === "Pica") {
    const src = surface(source.width, source.height);
    src.drawImage(source, 0, 0);
    resizer ??= window.pica();
    await resizer.resize(src.canvas, ctx.canvas, {
      filter: "mks2013",
      alpha: true,
    });
  } else {
    const pp = engine === "PP-HumanSeg",
      side = pp ? 192 : 256,
      n = side * side;
    const input = surface(side, side);
    input.drawImage(source, 0, 0, side, side);
    const frame = input.getImageData(0, 0, side, side);
    const x = new Float32Array(3 * n);
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++)
        x[k * n + i] =
          (frame.data[4 * i + k] / 255) * (pp ? 2 : 1) - (pp ? 1 : 0);
    if (!sessions.size) {
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmBinary = gunzipSync(
        Uint8Array.from(atob(parts[0]), (c) => c.charCodeAt(0)),
      );
    }
    if (!sessions.has(engine))
      sessions.set(
        engine,
        await ort.InferenceSession.create(
          Uint8Array.from(atob(window.models[engine]), (c) => c.charCodeAt(0)),
          { executionProviders: ["wasm"] },
        ),
      );
    const model = sessions.get(engine);
    const result = await model.run({
      [model.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, side, side]),
    });
    const scores = result[model.outputNames[0]].data;
    if (scores.length !== n * (pp ? 2 : 1))
      throw Error("Unexpected mask shape");
    for (let i = 0; i < n; i++)
      frame.data[4 * i + 3] = 255 * scores[(pp ? n : 0) + i];
    input.putImageData(frame, 0, 0);
    ctx.drawImage(source, 0, 0, w, h);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(input.canvas, 0, 0, w, h);
  }
  source.close();
  return new Promise((resolve) => ctx.canvas.toBlob(resolve));
};
