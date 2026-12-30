// Run on a host with Noto Sans CJK JP and Playwright Chromium installed.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
mkdirSync(".cache/guide", { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 794, height: 1123 },
  });
  await page.emulateMedia({ media: "print" });
  await page.goto(pathToFileURL("public/guide.html").href);
  await page.evaluate(() => document.fonts.ready);
  const pages = await page.evaluate(() =>
    Array.from(document.querySelectorAll("section"), (s) => {
      const footer = s.querySelector("footer");
      return [
        s.id,
        Math.floor(
          footer.getBoundingClientRect().top -
            footer.previousElementSibling.getBoundingClientRect().bottom,
        ),
      ];
    }),
  );
  console.log("Space above footers (px)", Object.fromEntries(pages));
  assert(
    pages.every(([, gap]) => gap >= 10),
    "Guide content overlaps a footer",
  );
  const pdf = await page.pdf({
    path: ".cache/guide/EFT-Raid-Planner-Guide-ja.pdf",
    printBackground: true,
    preferCSSPageSize: true,
    tagged: true,
    outline: true,
  });
  // Chromium can fall back to Letter and split each section across two
  // sheets, even when all eight in-page footers are correctly positioned.
  const sheets = Array.from(
    pdf.toString("latin1").matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g),
  );
  assert.equal(sheets.length, 8, "Expected 8 sheets in the Chromium PDF");
  assert(
    sheets.every(
      ([, w, h]) => Math.abs(+w - 595) < 1 && Math.abs(+h - 842) < 1,
    ),
    "Expected A4 sheets",
  );
  await page.emulateMedia({ media: "screen" });
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 740 });
    await page.locator('.quick a[href="#map"]').click();
    const [overflow, gap] = await page.evaluate(() => [
      document.documentElement.scrollWidth - innerWidth,
      document.querySelector("#map header").getBoundingClientRect().top -
        document.querySelector(".quick").getBoundingClientRect().bottom,
    ]);
    assert.equal(overflow, 0, `Overflow at ${width}px`);
    assert(gap >= 0, `Guide navigation obscures heading at ${width}px`);
  }
  console.log("Guide OK · 8 A4 sheets + mobile links");
} finally {
  await browser.close();
}
