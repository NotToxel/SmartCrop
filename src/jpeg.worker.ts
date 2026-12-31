export {};
self.onmessage = async (
  event: MessageEvent<{ image: ImageBitmap; quality: number }>,
) => {
  const { image, quality } = event.data;
  const port = event.ports[0];
  let surface: OffscreenCanvas | undefined;
  try {
    surface = new OffscreenCanvas(image.width, image.height);
    surface.getContext("bitmaprenderer")!.transferFromImageBitmap(image);
    port.postMessage(
      await surface.convertToBlob({ type: "image/jpeg", quality }),
    );
  } catch {
    port.postMessage(null);
  } finally {
    image.close();
    if (surface) surface.width = 1;
    port.close();
  }
};
