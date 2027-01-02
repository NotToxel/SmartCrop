import { test } from "node:test";
import assert from "node:assert/strict";
import { ZipBuffer } from "../src/zipBuffer.ts";
const data = new Uint8Array(1024 * 1024);
function start() {
  const b = new ZipBuffer();
  for (let i = 0; i < 32; i++) b.push(data);
  return b;
}
test("ZIP buffering handles unavailable storage, cleanup and a failed write", async (t) => {
  const storage = Object.getOwnPropertyDescriptor(navigator, "storage");
  t.after(() => {
    if (storage) Object.defineProperty(navigator, "storage", storage);
    else delete navigator.storage;
  });
  let removed = 0,
    aborted = 0,
    written = 0,
    blocked = true,
    fail = false;
  Object.defineProperty(navigator, "storage", {
    configurable: true,
    value: {
      async getDirectory() {
        if (blocked) throw Error("Unavailable");
        return {
          async getFileHandle() {
            return {
              createWritable: async () => ({
                write: async (blob) => {
                  if (fail) throw Error("Full");
                  written += blob.size;
                },
                abort: async () => {
                  aborted++;
                },
              }),
            };
          },
          async removeEntry(name) {
            assert.match(name, /^cropperoni-export-/);
            removed++;
          },
        };
      },
    },
  });
  const fallback = start();
  await fallback.flush();
  fallback.push(new Uint8Array([42]));
  const file = await fallback.finish();
  assert.equal(file.size, 32 * data.length + 1);
  assert.equal((await file.slice(-1).bytes())[0], 42);
  await fallback.dispose();
  blocked = false;
  const canceled = start();
  await canceled.flush();
  assert.equal(written, 32 * data.length);
  await canceled.dispose();
  assert.equal(aborted, 1);
  assert.equal(removed, 1);
  fail = true;
  const failed = start();
  await assert.rejects(failed.flush(), /Full/);
  await failed.dispose();
  assert.equal(aborted, 2);
  assert.equal(removed, 2);
});
