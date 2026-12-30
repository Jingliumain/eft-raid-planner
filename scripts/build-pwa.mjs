import { createHash } from "node:crypto";
import {
  copyFileSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const out = "dist-pages";
const index = join(out, "index.html");
const markup = readFileSync(index, "utf8").replace(
  "</head>",
  `  <link rel="manifest" href="./manifest.webmanifest" />
    <link rel="apple-touch-icon" href="./180x180.png" />
    <meta name="theme-color" content="#12181c" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-title" content="Raid Planner" />
    <meta name="description" content="Escape from Tarkov のタスク・地図・鍵・弾薬を確認し、次のレイドを計画する無料の日本語ツール。" />
  </head>`,
);
writeFileSync(index, markup);
copyFileSync("pwa/manifest.webmanifest", join(out, "manifest.webmanifest"));
execFileSync(process.execPath, [
  "node_modules/@tauri-apps/cli/tauri.js",
  "icon",
  "public/mark.svg",
  "-p",
  "180",
  "-p",
  "192",
  "-p",
  "512",
  "-o",
  out,
]);

const worker = readFileSync("pwa/sw.js", "utf8");
const files = readdirSync(out, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) =>
    join(entry.parentPath, entry.name)
      .replaceAll("\\", "/")
      .slice(out.length + 1),
  )
  .sort();
const hash = createHash("sha256").update(worker);
for (const file of files)
  hash.update(file).update(readFileSync(join(out, file)));
writeFileSync(
  join(out, "sw.js"),
  worker
    .replace("__VERSION__", JSON.stringify(hash.digest("hex").slice(0, 20)))
    .replace("__FILES__", JSON.stringify(files)),
);
