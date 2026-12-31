import Enhance from "./enhance.worker?worker&inline";
import parts from "virtual:vision";
let worker: Worker | undefined, idle: number;
let pending = Promise.resolve();
function dispose() {
  worker?.terminate();
  worker = undefined;
}
export function enhance(
  source: ImageBitmap,
  w: number,
  h: number,
  up: boolean,
  cut: boolean,
  boost: boolean,
  people: boolean,
  maskInput?: ImageBitmap,
) {
  const task = pending.then(
    () =>
      new Promise<ImageBitmap>((resolve, reject) => {
        clearTimeout(idle);
        const wasm = worker ? undefined : parts[0];
        const active = (worker ??= new Enhance());
        const fail = (message: string) => {
          clearTimeout(timer);
          dispose();
          reject(Error(message));
        };
        const timer = window.setTimeout(
          () => fail("AI processing timed out"),
          300000,
        );
        active.onerror = (e) => fail(e.message);
        active.onmessage = ({ data }) => {
          if (!data.bitmap) return fail(data.error);
          clearTimeout(timer);
          idle = window.setTimeout(dispose, 30000);
          resolve(data.bitmap);
        };
        active.postMessage(
          {
            source,
            maskInput,
            w,
            h,
            wasm,
            cut,
            boost,
            people,
            up,
            weights: wasm ? parts.slice(3, 6) : undefined,
          },
          maskInput ? [source, maskInput] : [source],
        );
      }),
  );
  pending = task.then(
    () => {},
    () => {},
  );
  return task;
}
