import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ offline: true });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.route("http://localhost/test", (r) =>
    r.fulfill({ path: "Cropperoni.html", contentType: "text/html" }),
  );
  await page.addInitScript(() => {
    localStorage.setItem(
      "cropperoni-v2",
      JSON.stringify({
        scanFaces: false,
        rename: true,
        pattern: "Event",
        Portrait: { w: 320, h: 400 },
        Landscape: { w: 640, h: 360 },
      }),
    );
    window.showDirectoryPicker = async () => {
      const root = await navigator.storage.getDirectory();
      return {
        getDirectoryHandle: async (...args) => {
          const folder = await root.getDirectoryHandle(...args);
          return {
            getFileHandle: async (name, options) => {
              if (options?.create && window.fail && window.writes === 3)
                throw new DOMException("Full", "QuotaExceededError");
              if (options?.create) window.writes++;
              return folder.getFileHandle(name, options);
            },
          };
        },
      };
    };
    window.writes = 0;
  });
  const load = async () => {
    await page.goto("http://localhost/test");
    const buffer = readFileSync("src/Lake.jpg");
    await page
      .locator("input[type=file]")
      .first()
      .setInputFiles(
        Array.from({ length: 12 }, (_, i) => ({
          name: "Photo" + i + ".jpg",
          mimeType: "image/jpeg",
          buffer,
        })),
      );
    await page.locator("h1 span").filter({ hasText: "12" }).waitFor();
  };
  const save = async (name) => {
    await page.locator("button.export").click();
    await page.getByRole("button", { name, exact: true }).click();
  };
  await load();
  await page.evaluate(() => (window.fail = true));
  await save("Save to folder");

  await page
    .getByRole("alert")
    .filter({ hasText: /3 of 24/ })
    .waitFor();
  await load();
  await page.evaluate(async () => {
    const dir = await (
      await navigator.storage.getDirectory()
    ).getDirectoryHandle("portrait");
    window.handle = await dir.getFileHandle("Event.jpg");
    window.old = await (await window.handle.getFile()).arrayBuffer();
    const w = await window.handle.createWritable();
    await w.write("changed");
    await w.close();
  });
  await save("Resume folder export");
  await page
    .getByRole("alert")
    .filter({ hasText: /missing or changed/ })
    .waitFor();
  assert.equal(await page.evaluate(() => window.writes), 0);
  await page.evaluate(async () => {
    const w = await window.handle.createWritable();
    await w.write(window.old);
    await w.close();
  });
  await save("Resume folder export");
  await page.getByText(/Saved to folder/).waitFor();
  assert.equal(await page.evaluate(() => window.writes), 21);
  assert.equal(
    await page.evaluate(() => localStorage.getItem("cropperoni-folder-v1")),
    null,
  );
  console.log(
    "Resume after reload verified 3 existing files, rejected altered output and wrote 21 remaining crops",
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
