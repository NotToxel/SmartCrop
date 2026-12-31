import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { unpack, inflateModel } from "../src/unpack.ts";
test("embedded bytes survive both base64 decoders", () => {
  const bytes = Buffer.from(Array.from({ length: 4096 }, (_, i) => i % 256));
  const input = gzipSync(bytes).toString("base64");
  const original = Object.getOwnPropertyDescriptor(Uint8Array, "fromBase64");
  try {
    for (const value of [
      undefined,
      (v) => new Uint8Array(Buffer.from(v, "base64")),
    ]) {
      Object.defineProperty(Uint8Array, "fromBase64", {
        configurable: true,
        value,
      });
      assert.deepEqual(Buffer.from(unpack(input)), bytes);
    }
  } finally {
    if (original) Object.defineProperty(Uint8Array, "fromBase64", original);
    else delete Uint8Array.fromBase64;
  }
});

test("model inflation works with native streams, missing streams and broken streams", async () => {
  const bytes = Buffer.from("model bytes".repeat(100000));
  const input = gzipSync(bytes).toString("base64");
  const original = globalThis.DecompressionStream;
  try {
    for (const impl of [
      original,
      undefined,
      class {
        constructor() {
          throw new Error("unsupported");
        }
      },
    ]) {
      globalThis.DecompressionStream = impl;
      assert.deepEqual(Buffer.from(await inflateModel(input)), bytes);
    }
    await assert.rejects(inflateModel("AA=="));
  } finally {
    globalThis.DecompressionStream = original;
  }
});
