import { enhance } from "./enhance";
import type { Photo } from "./crop";
// Estimate the center of a salient foreground mask. Broad or nearly
// empty masks on scenery fall back to the strongest local contrasts.
export async function focalPoint(
  src: string,
): Promise<NonNullable<Photo["focus"]>> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const side = 96,
    canvas = document.createElement("canvas");
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, side, side);
  const pixels = ctx.getImageData(0, 0, side, side).data;
  const weighted = (weight: (i: number) => number) => {
    let x = 0,
      y = 0,
      sum = 0;
    for (let i = 0; i < side * side; i++) {
      const value = weight(i);
      sum += value;
      x += value * ((i % side) + 0.5);
      y += value * (Math.floor(i / side) + 0.5);
    }
    return {
      x: x / (sum * side),
      y: y / (sum * side),
      coverage: sum / (side * side),
    };
  };
  try {
    const mask = await enhance(
      await createImageBitmap(image),
      side,
      side,
      false,
      true,
      false,
      false,
    );
    ctx.clearRect(0, 0, side, side);
    ctx.drawImage(mask, 0, 0);
    mask.close();
    const data = ctx.getImageData(0, 0, side, side).data;
    const { x, y, coverage } = weighted((i) => (data[i * 4 + 3] / 255) ** 3);
    if (coverage > 0.002 && coverage < 0.75)
      return { x, y, label: "AI subject" };
  } catch {
    /* Uniform scenes can have no distinct foreground. */
  }
  const { x, y, coverage } = weighted((i) => {
    const j = i * 4;
    if (
      i % side < 2 ||
      i % side >= side - 2 ||
      i < side * 2 ||
      i >= side * (side - 2)
    )
      return 0;
    let score = 0;
    for (let c = j; c < j + 3; c++)
      score +=
        Math.abs(pixels[c + 8] - pixels[c - 8]) +
        Math.abs(pixels[c + side * 8] - pixels[c - side * 8]);
    return Math.max(0, score - 96) ** 2;
  });
  return coverage
    ? { x, y, label: "Scene detail" }
    : { x: 0.5, y: 0.5, label: "Centered" };
}
