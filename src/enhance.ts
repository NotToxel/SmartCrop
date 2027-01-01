import Enhance from "./enhance.worker?worker&inline";
import { model } from "./models";
const loaded = new Set<number>();
let worker: Worker | undefined, idle: number;
let pending = Promise.resolve();
function dispose() {
  worker?.terminate();
  worker = undefined;
  loaded.clear();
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
  signal?: AbortSignal,
) {
  const task = pending.then(async () => {
    signal?.throwIfAborted();
    const required = [0];
    if (up) required.push(4);
    if (cut) required.push(people ? 5 : 3);
    const data = await Promise.all(required.map(model));
    signal?.throwIfAborted();
    const weights: Record<number, string | Uint8Array> = {};
    for (const [j, i] of required.entries())
      if (i && !loaded.has(i)) weights[i - 3] = data[j];
    return new Promise<ImageBitmap>((resolve, reject) => {
      signal?.throwIfAborted();
      clearTimeout(idle);
      const wasm = worker ? undefined : data[0];
      const active = (worker ??= new Enhance());
      const clear = () => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
        active.onerror = active.onmessageerror = active.onmessage = null;
      };
      const fail = (message: string) => {
        clear();
        dispose();
        reject(signal?.aborted ? signal.reason : Error(message));
      };
      const abort = () => fail("Export canceled");
      const timer = window.setTimeout(
        () => fail("AI processing timed out"),
        300000,
      );
      signal?.addEventListener("abort", abort, { once: true });
      active.onerror = (e) => {
        e.preventDefault();
        fail(e.message);
      };
      active.onmessageerror = () => fail("Could not read the AI result");
      active.onmessage = ({ data }) => {
        if (!data.bitmap) return fail(data.error);
        clear();
        idle = window.setTimeout(dispose, 30000);
        required.forEach((i) => loaded.add(i));
        resolve(data.bitmap);
      };
      try {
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
            weights,
          },
          maskInput ? [source, maskInput] : [source],
        );
      } catch (e) {
        fail((e as Error).message);
      }
    });
  });
  pending = task.then(
    () => {},
    () => {},
  );
  return task.catch((error) => {
    // A transfer can fail before the worker takes ownership.
    source.close();
    maskInput?.close();
    throw error;
  });
}
