import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { unzipSync } from "fflate";
import exifr from "exifr";
const original = readFileSync("src/Lake.jpg");
const date = "2014:03:28 14:18:22";
// Big endian TIFF, one EXIF pointer, original time and camera serial.
const tiff = Buffer.from(
  "4d4d002a00000008000187690004000000010000001a000000000002900300020000001400000038a4310002000000044142430000000000" +
    Buffer.from(date + "\0").toString("hex"),
  "hex",
);
const jpeg = Buffer.concat([
  original.subarray(0, 2),
  Buffer.from([255, 225, 0, tiff.length + 8]),
  Buffer.from("Exif\0\0"),
  tiff,
  original.subarray(2),
]);
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ offline: true });
  p.setDefaultTimeout(5000);
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  await p.getByRole("switch", { name: "Portrait" }).click();
  await p
    .locator("input[type=file]")
    .first()
    .setInputFiles({ name: "Test.jpg", mimeType: "image/jpeg", buffer: jpeg });
  await p.getByRole("button", { name: "Output", exact: true }).click();
  for (const format of ["Original", "JPEG", "PNG", "WebP"]) {
    if (format === "JPEG")
      await p.getByRole("switch", { name: "Keep photo metadata" }).click();
    await p.getByLabel("File format", { exact: true }).selectOption(format);
    await p.locator(".export").click();
    const pending = p.waitForEvent("download");
    await p.getByText("Download ZIP", { exact: false }).first().click();
    const file = Object.values(
      unzipSync(readFileSync(await (await pending).path())),
    )[0];
    let payload = file;
    if (format === "WebP") {
      const bytes = Buffer.from(file);
      assert.equal(bytes.readUInt32LE(4), bytes.length - 8);
      assert.ok(bytes[20] & 8);
      const at = bytes.lastIndexOf("EXIF");
      assert.ok(at > 12);
      payload = file.slice(at + 8);
    }
    const tags = await exifr.parse(payload, { reviveValues: false });
    console.log(format, tags?.DateTimeOriginal);
    assert.equal(
      tags?.DateTimeOriginal,
      format === "Original" ? undefined : date,
    );
    assert.equal(tags?.SerialNumber, undefined);
    assert.equal(Buffer.from(file).includes(Buffer.from("ABC\0")), false);
    await p.evaluate(async (data) => {
      const img = await createImageBitmap(
        new Blob([Uint8Array.from(atob(data), (s) => s.charCodeAt(0))]),
      );
      if (img.width !== 1920) throw Error("dimensions");
    }, Buffer.from(file).toString("base64"));
  }
} finally {
  await browser.close();
}
