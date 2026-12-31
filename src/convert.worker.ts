import {
  FilterType,
  MagickGeometry,
  ColorSpace,
  ImageMagick,
  MagickFormat,
  MagickReadSettings,
  ResourceLimits,
  initializeImageMagick,
} from "@imagemagick/magick-wasm";
import { gunzipSync } from "fflate";

self.onmessage = async ({
  data,
}: {
  data: {
    file: File;
    preview: boolean;
    resize?: [number, number];
    wasm?: string;
  };
}) => {
  try {
    if (data.wasm) {
      const compressed = Uint8Array.from(atob(data.wasm), (v) =>
        v.charCodeAt(0),
      );
      await initializeImageMagick(gunzipSync(compressed));
      ResourceLimits.memory = 768n * 1024n * 1024n;
      ResourceLimits.disk = 0n;
      ResourceLimits.width = 32768n;
      ResourceLimits.height = 32768n;
    }
    const bytes = new Uint8Array(await data.file.arrayBuffer());
    const settings = new MagickReadSettings({ frameCount: 1 });
    // Targa images often lack a recognizable magic number.
    if (/\.tga$/i.test(data.file.name)) settings.format = MagickFormat.Tga;
    const converted = ImageMagick.read(bytes, settings, (image) => {
      image.autoOrient();
      if (image.colorSpace === ColorSpace.CMYK)
        image.colorSpace = ColorSpace.sRGB;
      const w = image.width,
        h = image.height;
      if (data.preview || data.resize) {
        if (data.resize) {
          const geometry = new MagickGeometry(...data.resize);
          geometry.ignoreAspectRatio = true;
          image.resize(geometry, FilterType.Lanczos);
        } else if (Math.max(w, h) > 1152) image.scale(1152, 1152);
        const rgba = image.getPixels((p) =>
          p.toByteArray(0, 0, image.width, image.height, "RGBA"),
        );
        if (!rgba) throw Error("Unable to read pixels");
        return {
          w,
          h,
          pixels: new ImageData(
            new Uint8ClampedArray(rgba),
            image.width,
            image.height,
          ),
        };
      }
      image.strip();
      image.settings.setDefine(MagickFormat.Png, "compression-level", 1);
      return {
        w,
        h,
        blob: image.write(
          MagickFormat.Png32,
          (pixels) => new Blob([new Uint8Array(pixels)], { type: "image/png" }),
        ),
      };
    });
    if (converted.pixels) {
      const bitmap = await createImageBitmap(converted.pixels);
      (self as unknown as Worker).postMessage(
        { converted: { bitmap, w: converted.w, h: converted.h } },
        [bitmap],
      );
    } else self.postMessage({ converted });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
