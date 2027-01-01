// A decoded 24 MP image alone can occupy 96 MB. Reserve the extra lanes
// for long JPEG runs on desktops reporting ample memory and CPU capacity.
export function scanLanes(
  photos: readonly { file: Pick<File, "type" | "size"> }[],
  cores: number,
  memory: number | undefined,
  touch: boolean,
) {
  if (memory !== undefined && memory <= 2) return Math.min(photos.length, 1);
  const limited = (memory !== undefined && memory <= 4) || (touch && !memory);
  const extra =
    photos.length >= 64 &&
    !touch &&
    (memory ?? 0) >= 16 &&
    cores >= 12 &&
    photos.every(
      ({ file }) => file.type === "image/jpeg" && file.size <= 16 * 1024 * 1024,
    );
  return Math.min(
    photos.length,
    extra ? 8 : limited ? 2 : 4,
    Math.max(1, Math.floor(cores / 2)),
  );
}

// Large JPEGs spend most of the scan decoding. Let the next files decode
// while a smaller pool handles inference. Smaller images can instead use
// more detectors, because inference dominates at lower resolutions.
export function scanQueue(lanes: number, memory = 0) {
  const initial = Math.min(lanes, 4);
  const available = Array.from({ length: initial }, (_, i) => i);
  const waiting: ((index: number) => void)[] = [];
  let workers = initial;
  return {
    initial,
    count: lanes === 8 && memory >= 32 ? 12 : lanes > 4 ? lanes + 2 : lanes,
    acquire(pixels: number): Promise<number> {
      const index = available.shift();
      if (index !== undefined) return Promise.resolve(index);
      if (pixels < 8_000_000 && workers < lanes)
        return Promise.resolve(workers++);
      return new Promise((resolve) => waiting.push(resolve));
    },
    release(index: number) {
      const next = waiting.shift();
      if (next) next(index);
      else available.unshift(index);
    },
  };
}
