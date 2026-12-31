import { gunzipSync } from "fflate";
// Decode directly into bytes where possible. Uint8Array.from(string, map)
// otherwise materializes a large intermediate array in every worker.
export function unpack(encoded: string) {
  const typed = Uint8Array as typeof Uint8Array & {
    fromBase64?: (s: string) => Uint8Array;
  };
  if (typed.fromBase64) return gunzipSync(typed.fromBase64(encoded));
  const raw = atob(encoded);
  const compressed = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) compressed[i] = raw.charCodeAt(i);
  return gunzipSync(compressed);
}
