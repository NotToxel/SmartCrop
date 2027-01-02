import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({
    offline: true,
    viewport: { width: 1360, height: 850 },
  });
  p.setDefaultTimeout(7000);
  await p.addInitScript(() => {
    window.writes = [];
    window.folders = [];
    window.showDirectoryPicker = async () => ({
      getDirectoryHandle: async (folder) => {
        window.folders.push(folder);
        return {
          getFileHandle: async (name, opts) => {
            if (!opts?.create && name !== "Lake_landscape.jpg")
              throw new DOMException("missing", "NotFoundError");
            return {
              createWritable: async () => ({
                abort: async () => {
                  window.aborted = true;
                },
                write: async (blob) => {
                  if (window.failAt === window.writes.length)
                    throw new DOMException("disk full", "QuotaExceededError");
                  if (!blob.size) throw Error("empty");
                },
                close: async () => {
                  await new Promise((r) => setTimeout(r, 90));
                  window.writes.push(folder + "/" + name);
                },
              }),
            };
          },
        };
      },
    });
  });
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const btn = (name) =>
    p.getByRole("button", { name, exact: typeof name === "string" });
  const click = async (name) => btn(name).click();
  await click(/Try sample/);
  await p.getByRole("button", { name: /Add selected/ }).click();
  await p.locator("article").first().waitFor();
  await p.locator(".progress").waitFor({ state: "hidden" });
  await p.getByRole("switch", { name: "Landscape" }).click();
  await p
    .getByLabel("Orientation routing", { exact: true })
    .selectOption("Smart match");
  assert.equal(await p.locator(".skipReason").count(), 4);
  await click("Output");
  await btn("Edit sizes").first().click();
  await p.getByRole("switch", { name: "Landscape" }).click();
  await p
    .getByLabel("Orientation routing", { exact: true })
    .selectOption("Crop both");
  await click(/^Export/);
  await click("Save to folder");
  await p.getByRole("progressbar", { name: "Export progress" }).waitFor();
  await p.keyboard.press("Escape");
  await p.getByText(/Saved to folder/).waitFor();
  const writes = await p.evaluate(() => window.writes);
  assert.equal(writes.length, 9);
  assert.ok(writes.includes("landscape/Lake_landscape (2).jpg"));
  assert.deepEqual(await p.evaluate(() => window.folders.sort()), [
    "landscape",
    "portrait",
  ]);
  await p.evaluate(() => {
    window.failAt = window.writes.length + 1;
  });
  await click(/^Export/);
  await click("Save to folder");
  const failure = p
    .getByRole("alert")
    .filter({ hasText: /1 of 9 files saved.*Free up storage/ });
  await failure.waitFor();
  assert.equal(await p.evaluate(() => window.aborted), true);
  await failure.getByLabel("Dismiss notification").click();
  await p.setViewportSize({ width: 375, height: 780 });
  await click(/^Export/);
  await p.waitForTimeout(250);
  await p.screenshot({ path: "dist/export.png" });
  let downloads = 0;
  p.on("download", () => downloads++);
  await click("Download ZIP");
  await click("Cancel export");
  await p.getByText(/No ZIP downloaded/).waitFor();
  assert.equal(downloads, 0);
  console.log("Routing, progress, folder save and ZIP cancellation passed");
} finally {
  await browser.close();
}
