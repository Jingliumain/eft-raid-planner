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
  await page.pdf({
    path: ".cache/guide/EFT-Raid-Planner-Guide-ja.pdf",
    printBackground: true,
    preferCSSPageSize: true,
    tagged: true,
    outline: true,
  });
} finally {
  await browser.close();
}
