import { browserJpegs, type JpegJob } from "./browserJpeg";
self.onmessage = async ({ data }: MessageEvent<JpegJob>) => {
  try {
    self.postMessage(await browserJpegs(data));
  } catch {
    self.postMessage(null);
  }
};
