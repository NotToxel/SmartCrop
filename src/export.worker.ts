import { browserJpegs, type JpegJob } from "./browserJpeg";
import type { Config } from "./crop";

// Each worker lives for one export. The first request carries the style.
let style: Config | undefined;
self.onmessage = async ({
  data,
}: MessageEvent<JpegJob & { style?: Config }>) => {
  if (data.style) style = data.style;
  try {
    self.postMessage(await browserJpegs(data, style));
  } catch {
    self.postMessage(null);
  }
};
