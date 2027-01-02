import { mkdirSync, existsSync, writeFileSync } from "node:fs";
const files =
  "banana1.bmp banana2.bmp banana3.bmp book.bmp bool.jpg bush.jpg ceramic.bmp cross.jpg doll.bmp elefant.bmp flower.jpg fullmoon.bmp grave.jpg llama.bmp memorial.jpg music.JPG person1.jpg person2.bmp person3.jpg person4.jpg person5.jpg person6.jpg person7.jpg person8.bmp scissors.JPG sheep.jpg stone1.JPG stone2.JPG teddy.jpg tennis.jpg".split(
    " ",
  );
export const fixtures = "node_modules/.cache/cropperoni/";
mkdirSync(fixtures, { recursive: true });
const queue = files.flatMap((f) => [
  "data_GT/" + f,
  "seg_GT/" + f.split(".")[0] + ".bmp",
]);
async function download() {
  while (queue.length) {
    const file = queue.shift(),
      path = fixtures + file.replace("/", "-");
    if (existsSync(path)) continue;
    const res = await fetch(
      "https://raw.githubusercontent.com/qq456cvb/GrabCut/ee196cbc43cd6439cfcf03ec8d98fc96f3babda5/GrabCut/" +
        file,
    );
    if (!res.ok) throw Error(file + res.status);
    writeFileSync(path, new Uint8Array(await res.arrayBuffer()));
  }
}
await Promise.all(Array.from({ length: 4 }, download));
export default files;
