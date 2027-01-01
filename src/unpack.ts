import { gunzipSync } from "fflate";
// Decode directly into bytes where possible. Uint8Array.from(string, map)
// otherwise materializes a large intermediate array in every worker.
function decodeBase64(encoded: string | Uint8Array) {
  if (typeof encoded !== "string") return encoded;
  const typed = Uint8Array as typeof Uint8Array & {
    fromBase64?: (s: string) => Uint8Array;
  };
  if (typed.fromBase64) return typed.fromBase64(encoded);
  const raw = atob(encoded);
  const compressed = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) compressed[i] = raw.charCodeAt(i);
  return compressed;
}

export function unpack(encoded: string | Uint8Array) {
  return gunzipSync(decodeBase64(encoded));
}

// Large embedded models can inflate off the JS thread. Keep the synchronous
// decoder for browsers without the streams API or with incomplete gzip support.
export async function inflateModel(encoded: string | Uint8Array) {
  const compressed = decodeBase64(encoded);
  if (typeof DecompressionStream !== "undefined") {
    try {
      const stream = new Blob([compressed as Uint8Array<ArrayBuffer>])
        .stream()
        .pipeThrough(new DecompressionStream("gzip"));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch {
      /* Retry with the bundled decoder. */
    }
  }
  return gunzipSync(compressed);
}
