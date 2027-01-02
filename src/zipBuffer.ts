// Keep small downloads in memory. Once a ZIP grows large, stage the
// remaining archive in browser-private storage with bounded write batches.
const prefix = "cropperoni-export-";
const MiB = 1024 * 1024;

type Scratch = {
  file: FileSystemFileHandle;
  stream: FileSystemWritableFileStream;
  remove: () => Promise<void>;
};

async function scratch(): Promise<Scratch | undefined> {
  try {
    const root = await navigator.storage.getDirectory();
    // Clean up interrupted downloads on the next large export. Only remove
    // our own expired scratch files, never a recently created file in another tab.
    const directory = root as FileSystemDirectoryHandle & {
      keys(): AsyncIterable<string>;
    };
    if (directory.keys) {
      for await (const name of directory.keys()) {
        const match =
          /^(?:cropperoni|smartcrop)-export-(\d{13})-[a-f0-9-]{36}\.tmp$/.exec(
            name,
          );
        if (match && Date.now() - Number(match[1]) > 86400000)
          await root.removeEntry(name).catch(() => {});
      }
    }
    const name = prefix + Date.now() + "-" + crypto.randomUUID() + ".tmp";
    const file = await root.getFileHandle(name, { create: true });
    const remove = () => root.removeEntry(name).catch(() => {});
    try {
      return { file, stream: await file.createWritable(), remove };
    } catch {
      await remove();
    }
  } catch {
    /* Older browsers and restrictive storage policies use Blobs. */
  }
}
export class ZipBuffer {
  private chunks: Blob[] = [];
  private pending = 0;
  private attempted = false;
  private temp?: Scratch;
  push(data: Uint8Array) {
    const bytes =
      data.buffer instanceof ArrayBuffer
        ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
        : new Uint8Array(data);
    this.chunks.push(new Blob([bytes]));
    this.pending += bytes.byteLength;
  }
  async flush(final = false) {
    if (!this.attempted && this.pending >= 32 * MiB) {
      this.attempted = true;
      this.temp = await scratch();
    }
    if (this.temp && (final || this.pending >= 4 * MiB)) {
      await this.temp.stream.write(new Blob(this.chunks));
      this.chunks = [];
      this.pending = 0;
    }
  }
  async finish() {
    await this.flush(true);
    if (!this.temp) return new Blob(this.chunks, { type: "application/zip" });
    await this.temp.stream.close();
    const file = await this.temp.file.getFile();
    return file.slice(0, file.size, "application/zip");
  }
  downloaded() {
    if (this.temp) {
      // Allow the download manager to consume the file before releasing it.
      window.setTimeout(this.temp.remove, 60000);
      this.temp = undefined;
    }
  }
  async dispose() {
    if (this.temp) {
      await this.temp.stream.abort().catch(() => {});
      await this.temp.remove();
    }
    this.chunks = [];
  }
}
