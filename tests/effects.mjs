import { chromium } from "playwright";
import assert from "node:assert/strict";
import { unzipSync } from "fflate";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage({
    offline: true,
    viewport: { width: 1360, height: 900 },
  });
  p.setDefaultTimeout(8000);
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const role = (r, name) => p.getByRole(r, { name, exact: true });
  const click = (name) => role("button", name).click();
  const combo = (name) => role("combobox", name);
  const select = (name, v) => combo(name).selectOption(v);
  await role("switch", "Landscape").click();
  for (const name of ["Width", "Height"]) {
    const field = role("spinbutton", name);
    await field.fill("384");
    await field.press("Enter");
  }
  await click("Output");
  await select("File format", "PNG");
  const photos = await p.evaluate(
    async (src) => {
      const img = new Image();
      img.src = "data:image/jpeg;base64," + src;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 176;
      canvas.height = 220;
      canvas.getContext("2d").drawImage(img, 0, 0, 176, 220);
      return canvas.toDataURL().split(",")[1];
    },
    readFileSync("src/Portrait.jpg", "base64"),
  );
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles(
      ["A", "B", "C"].map((n) => ({
        name: n + ".png",
        mimeType: "image/png",
        buffer: Buffer.from(photos, "base64"),
      })),
    );
  await p.locator("article").nth(2).waitFor();
  await role("checkbox", "Select A.png").check();
  await role("checkbox", "Select B.png").check();
  await select("Photo resize", "AI upscale");
  await select("Photo background", "Remove · People");
  assert.equal(await p.locator(".effectTag").count(), 2);
  await combo("Photo background").click();
  await p.screenshot({ path: "dist/effects.png" });
  await p.keyboard.press("Escape");
  assert.equal(await p.locator("article.picked").count(), 2);
  await click("Deselect all");
  await p.locator('[title="Open preview"]').first().click();
  await click("Preview output");
  await p.locator(".finished").waitFor();
  assert.match(await p.locator(".stats").innerText(), /AI upscale/);
  await p
    .locator("dialog")
    .getByRole("button", { name: "Pica", exact: true })
    .click();
  await p.locator(".stats").filter({ hasText: "Pica" }).waitFor();
  await p.screenshot({ path: "dist/single.png" });
  await p.keyboard.press("Escape");
  await p.keyboard.press("Control+a");
  assert.equal(await combo("Photo resize").inputValue(), "Mixed");
  await click("Deselect all");
  await p.locator("button.export").click();
  const download = p.waitForEvent("download");
  await click("Download ZIP");
  const files = unzipSync(readFileSync(await (await download).path()));
  assert.equal(Object.keys(files).length, 3);
  for (const [name, bytes] of Object.entries(files)) {
    const clear = await p.evaluate(async (base) => {
      const img = await createImageBitmap(
        new Blob([Uint8Array.from(atob(base), (c) => c.charCodeAt(0))]),
      );
      const canvas = new OffscreenCanvas(384, 384);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, 384, 384).data;
      let clear = 0;
      for (let i = 3; i < data.length; i += 4) clear += +(data[i] < 20);
      return clear;
    }, Buffer.from(bytes).toString("base64"));
    console.log(name, clear);
    if (name.includes("/C_")) assert.equal(clear, 0);
    else assert.ok(clear > 10000 && clear < 140000);
  }
  await p.keyboard.press("Control+a");
  await click("Reset effects");
  assert.equal(await p.locator(".effectTag").count(), 0);
  await click("Reset all");
  assert.equal(await combo("File format").inputValue(), "Original");
  console.log("Photo overrides passed");
} finally {
  await browser.close();
}
