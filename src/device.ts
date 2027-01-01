// Use capabilities for interaction and browser identification only for display.
const ua = navigator.userAgent;
const data = (
  navigator as Navigator & {
    userAgentData?: { platform: string; brands: { brand: string }[] };
  }
).userAgentData;
const platform = data?.platform || navigator.platform;
const ios =
  /iPad|iPhone|iPod/.test(ua) ||
  (/mac/i.test(platform) && navigator.maxTouchPoints > 1);
const apple = ios || /mac/i.test(platform);
const browser =
  data?.brands?.find(({ brand }) =>
    ["Microsoft Edge", "Google Chrome", "Opera"].includes(brand),
  )?.brand ??
  (/Edg(iOS|A)?\//.test(ua)
    ? "Edge"
    : /Firefox|FxiOS/.test(ua)
      ? "Firefox"
      : /OPR\//.test(ua)
        ? "Opera"
        : /Chrome|CriOS/.test(ua)
          ? "Chrome"
          : /Safari/.test(ua)
            ? "Safari"
            : "Browser");
const os = ios
  ? "iOS / iPadOS"
  : apple
    ? "macOS"
    : /Android/.test(ua)
      ? "Android"
      : /Win/.test(platform)
        ? "Windows"
        : /CrOS/.test(ua)
          ? "ChromeOS"
          : /Linux/.test(platform)
            ? "Linux"
            : platform;
const memory = (navigator as Navigator & { deviceMemory?: number })
  .deviceMemory;
export const device = {
  limited:
    (navigator.hardwareConcurrency || 2) <= 2 ||
    (memory ? memory <= 4 : matchMedia("(pointer: coarse)").matches),
  browser,
  os,
  modifier: apple ? "⌘" : "Ctrl",
  touch: matchMedia("(hover: none) and (pointer: coarse)").matches,
  richMenus: CSS.supports("appearance", "base-select"),
  folder: "showDirectoryPicker" in window,
};
