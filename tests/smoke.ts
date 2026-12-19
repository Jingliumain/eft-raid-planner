import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import { basename, resolve } from "node:path";
const server = await createServer();
await server.listen();
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1330, height: 880 } });
mkdirSync(".cache", { recursive: true });
const errors: string[] = [];
page.on("pageerror", (e) => {
  console.error(e);
  errors.push(e.message);
});
page.setDefaultTimeout(20000);
if (process.env.FIXTURES)
  await page.route("**/remote/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    let name = basename(pathname);
    if (name === "maps.json")
      name = pathname.includes("szepiz") ? "story.json" : "geometry.json";
    if (!name.includes(".")) name += ".json";
    const path = resolve(".cache", name);
    if (existsSync(path)) await route.fulfill({ path });
    else if (name === "season.json")
      await route.fulfill({ json: { data: { id: "test-season" } } });
    else await route.abort();
  });
const nav = (title: string) =>
  page.locator("nav button").filter({ hasText: title }).click();
const button = (name: string) =>
  page.getByRole("button", { name, exact: true });
const search = page.getByRole("searchbox");
try {
  await page.goto("http://127.0.0.1:1420");
  await page.locator("header").waitFor({ timeout: 120000 });
  await page.screenshot({ path: ".cache/start.png" });
  await button("進捗を登録").click();
  for (const q of ["Shooting Cans", "Debut", "Saving the Mole"]) {
    await search.fill(q);
    await page
      .locator(".taskrow")
      .filter({ hasText: q })
      .first()
      .getByText("進行中に")
      .click();
  }
  await nav("ストーリー");
  await button("進行中に").first().click();
  await nav("次の出撃");
  await page.getByRole("heading", { name: "Ground Zero" }).waitFor();
  assert.equal(await page.locator(".entry").count(), 4);
  await page.locator("img.leaflet-image-layer").waitFor();
  await page.screenshot({ path: ".cache/home.png" });
  await page.getByLabel("ストーリー", { exact: true }).check({ force: true });
  await page.getByLabel("ストーリー", { exact: true }).uncheck();
  assert.equal(await page.locator(".entry").count(), 3);
  await button("地図を開く").click();
  await page.locator(".pin").first().waitFor();
  await page.getByLabel("階層").selectOption({ index: 1 });
  await page.locator("img.leaflet-image-layer").waitFor();
  await page.screenshot({ path: ".cache/map.png" });
  await nav("出撃プラン");
  await button("レイド結果を記録").click();
  await button("死亡").click();
  await page.locator("dialog input[type=checkbox]").first().check();
  await button("記録して次の出撃へ").click();
  await nav("弾薬");
  await page.locator("tbody input").first().check();
  await page.getByText("アーマー別の目安").waitFor();
  await nav("アイテム・鍵");
  await button("鍵").click();
  await page.locator(".line input").first().check();
  await nav("設定");
  const download = page.waitForEvent("download");
  await button("JSONで保存").click();
  await (await download).saveAs(".cache/backup.json");
  await page.getByLabel("モード").selectOption("pve");
  await page.locator(".welcome").waitFor({ timeout: 120000 });
  await page.getByLabel("モード").selectOption("pvp-season");
  await page.locator(".welcome").waitFor({ timeout: 120000 });
  await page.getByLabel("モード").selectOption("regular");
  await page.getByRole("heading", { name: "Ground Zero" }).waitFor();
  await nav("設定");
  page.on("dialog", (dialog) => void dialog.accept());
  await button("このモードを初期化").click();
  await page.locator("input[type=file]").setInputFiles(".cache/backup.json");
  await page.getByText("復元しました").waitFor();
  await page.route("**/remote/**", (route) => route.abort());
  await page.reload();
  await page.getByRole("heading", { name: "Ground Zero" }).waitFor();
  assert.equal(await page.locator(".entry").count(), 3);
  await button("データ更新").click();
  await page.getByText(/データ更新失敗/).waitFor();
  assert.equal(await page.locator(".entry").count(), 3);
  await page.setViewportSize({ width: 880, height: 660 });
  await page.screenshot({ path: ".cache/small.png" });
  assert.equal(
    await page.evaluate(() => document.body.scrollWidth <= window.innerWidth),
    true,
  );
  assert.deepEqual(errors, []);
  console.log("Smoke OK");
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(0, 400));
  await page.screenshot({ path: ".cache/error.png" });
  throw e;
} finally {
  await browser.close();
  await server.close();
}
