// The memory hint is approximate and sometimes unavailable. Budget room for
// a decoded RGBA source, output surface and scratch buffers per in-flight job.
export function exportLimit(
  cores: number,
  memory: number,
  touch: boolean,
  pixels: number,
) {
  if (memory < 4 || cores < 4) return 1;
  const budgetMB = memory >= 16 ? 1024 : memory >= 8 ? 416 : 160;
  const footprintMB = 64 + (4 * pixels) / 1e6;
  return Math.max(
    1,
    Math.min(
      touch ? 2 : 6,
      Math.floor(cores / 2),
      Math.floor(budgetMB / footprintMB),
    ),
  );
}

// Back off on repeated main-thread stalls and restore workers gradually.
// A failed worker stays disabled for this export.
export function exportCapacity(limit: number) {
  let target = Math.min(limit, 4),
    delayed = 0,
    healthy = 0;
  return {
    get target() {
      return target;
    },
    failure() {
      limit = Math.max(1, limit - 1);
      target = Math.min(target, limit);
      healthy = 0;
    },
    tick(elapsed: number) {
      if (elapsed > 180) {
        healthy = 0;
        if (++delayed >= 2) {
          target = Math.max(1, target - 1);
          delayed = 0;
        }
      } else {
        delayed = 0;
        if (++healthy >= 15) {
          target = Math.min(limit, target + 1);
          healthy = 0;
        }
      }
    },
  };
}
