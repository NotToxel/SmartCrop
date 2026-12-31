// A decoded 24 MP image alone can occupy 96 MB. Reserve the extra lanes
// for long JPEG runs on desktops reporting ample memory and CPU capacity.
export function scanLanes(
  photos: readonly { file: Pick<File, "type" | "size"> }[],
  cores: number,
  memory: number | undefined,
  touch: boolean,
) {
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
    extra ? 8 : 4,
    Math.max(1, Math.floor(cores / 2)),
  );
}
