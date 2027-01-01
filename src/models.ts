import parts from "virtual:vision";
type Part = string | Uint8Array;
const cache = new Map<number, Promise<Part>>();
export class ComponentError extends Error {
  constructor() {
    super(
      "Couldn’t load a local processing tool. Check the connection and retry, or use the standalone HTML file.",
    );
  }
}
const listeners = new Set<() => void>();
let loading = 0;
function update(delta: number) {
  loading += delta;
  listeners.forEach((fn) => fn());
}
export const modelStatus = {
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
  read: () => loading,
};
// Hold off automatic retries while a large collection is being processed.
// A new user action or reconnection can immediately retry failed requests.
const retry = new Map<string, number>();
export function retryModels() {
  for (const url of retry.keys()) retry.set(url, 0);
}
window.addEventListener("online", retryModels);
async function download(url: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  update(1);
  try {
    const response = await fetch(url, {
      mode: "same-origin",
      cache: retry.has(url) ? "reload" : "force-cache",
      credentials: "omit",
      signal: controller.signal,
    });
    if (!response.ok) throw new ComponentError();
    const data = await response.arrayBuffer();
    const digest = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", data)),
      (n) => n.toString(16).padStart(2, "0"),
    ).join("");
    if (url !== "./model-" + digest + ".bin") throw new ComponentError();
    retry.delete(url);
    return new Uint8Array(data);
  } catch {
    retry.set(url, Date.now() + 30000);
    throw new ComponentError();
  } finally {
    clearTimeout(timer);
    update(-1);
  }
}
export function model(i: number): Promise<Part> {
  const part = parts[i];
  if (!part.startsWith("./model-")) return Promise.resolve(part);
  if ((retry.get(part) ?? 0) > Date.now())
    return Promise.reject(new ComponentError());
  let pending = cache.get(i);
  if (!pending) {
    pending = download(part).catch((error) => {
      cache.delete(i);
      throw error;
    });
    cache.set(i, pending);
  }
  return pending;
}
