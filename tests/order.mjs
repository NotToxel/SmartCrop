import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await browser.newPage({
    offline: true,
    viewport: { width: 1440, height: 980 },
  });
  p.setDefaultTimeout(6000);
  await p.goto(new URL("../Cropperoni.html", import.meta.url).href);
  const files = ["Portrait", "Lake", "Friends"].map((key, i) => ({
    name: ["Photo 10.jpg", "Photo 2.jpg", "Photo 1.jpg"][i],
    mimeType: "image/jpeg",
    buffer: readFileSync("src/" + key + ".jpg"),
  }));
  await p.locator("input[type=file]").first().setInputFiles(files);
  await p.locator("article").nth(2).waitFor();
  const order = p.getByLabel("Sort by", { exact: true });
  const names = p.locator("article .pick strong");
  const verify = async (...indexes) =>
    assert.deepEqual(
      await names.allTextContents(),
      indexes.map((i) => files[i].name),
    );
  await verify(0, 1, 2);
  await order.selectOption("Name");
  await verify(2, 1, 0);
  await names.first().click();
  await names.nth(1).click({ modifiers: ["Shift"] });
  await p.getByRole("button", { name: "Sort descending" }).click();
  await verify(0, 1, 2);
  assert.deepEqual(
    await p.locator("article.picked .pick strong").allTextContents(),
    [files[1].name, files[2].name],
  );
  await order.selectOption("File size");
  await verify(
    ...[0, 1, 2].sort(
      (a, b) => files[b].buffer.length - files[a].buffer.length,
    ),
  );
  await order.selectOption("Date added");
  await verify(2, 1, 0);
  await p.getByRole("button", { name: "Sort ascending" }).click();
  await verify(0, 1, 2);
  await order.selectOption("Height");
  await verify(1, 2, 0);
  await p.getByRole("button", { name: "Reset all" }).click();
  await verify(0, 1, 2);
  console.log("Gallery ordering passed");
} finally {
  await browser.close();
}
