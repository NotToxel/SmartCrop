import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Hold the first and last decodes. A later photo completing first must
// not consume the first progress update and leave the gallery blank.
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage({ offline: true });
  await p.addInitScript(() => {
    localStorage.setItem("cropperoni-v2", JSON.stringify({ scanFaces: false }));
    const decode = window.createImageBitmap.bind(window);
    const post = Worker.prototype.postMessage;
    const gate = new Promise((resolve) => (window.release = resolve));
    const last = new Promise((resolve) => (window.finish = resolve));

    const names = new WeakMap();
    window.createImageBitmap = async (file, ...options) => {
      const img = await decode(file, ...options);
      names.set(img, file.name);
      if (file.name === "1.jpg") await gate;
      if (file.name === "3.jpg") await last;
      return img;
    };
    Worker.prototype.postMessage = function (message, ...args) {
      const name = names.get(message.bitmap);
      if (name === "2.jpg")
        this.addEventListener(
          "message",
          () => {
            setTimeout(() => window.release(), 5);
          },
          { once: true },
        );
      return post.call(this, message, ...args);
    };
  });
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const buffer = readFileSync("src/Lake.jpg");
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles(
      [1, 2, 3].map((i) => ({
        name: i + ".jpg",
        mimeType: "image/jpeg",
        buffer,
      })),
    );
  await p.locator("article").nth(1).waitFor({ timeout: 6000 });
  assert.deepEqual(await p.locator("article strong[title]").allTextContents(), [
    "1.jpg",
    "2.jpg",
  ]);
  assert.equal(
    await p
      .getByRole("progressbar", { name: "Photo import progress" })
      .getAttribute("value"),
    "2",
  );
  await p.evaluate(() => window.finish());
  await p.locator("article").nth(2).waitFor();
  console.log(
    "First publishable photos appear in order while a later decode is pending",
  );
} finally {
  await browser.close();
}
