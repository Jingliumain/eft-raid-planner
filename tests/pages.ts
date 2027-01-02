import { strict as assert } from "node:assert";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { preview } from "vite";
import { response } from "./fixtures";
import { bunkerImage } from "../src/bunker";
import { testHistory } from "./history";
import { testJourney } from "./journey";

const live = process.env.PAGES_URL;
const base = live || "http://127.0.0.1:4180/eft-raid-planner/";
const server = live
  ? undefined
  : await preview({
      mode: "pages",
      preview: { host: "127.0.0.1", port: 4180, strictPort: true },
    });
// An empty path creates an isolated, temporary profile. Regular Chrome
// suppresses PWA installation in Playwright's default incognito context.
const context = await chromium.launchPersistentContext("", {
  channel: process.env.TEST_CHROME === "1" ? "chrome" : undefined,
});
// Bundled Chromium can return void even when a player's Chrome returns a
// Promise. Exercise the latter on CI so returning scrollTo from a React
// effect fails as soon as the first navigation unmounts the home screen.
if (!live && process.env.TEST_CHROME !== "1")
  await context.addInitScript(() => {
    const scroll = window.scrollTo;
    window.scrollTo = (...args: unknown[]) =>
      Promise.resolve(Reflect.apply(scroll, window, args));
  });
mkdirSync(".cache", { recursive: true });
const errors: string[] = [];
context.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
if (!live)
  await context.route("https://**/*", (route) => {
    const u = new URL(route.request().url());
    const r = response(u.hostname + u.pathname);
    return route.fulfill({
      ...r,
      headers: { "access-control-allow-origin": "*" },
    });
  });
let page = await context.newPage();
const button = (name: string) =>
  page.getByRole("button", { name, exact: true });
const nav = async (name: string) => {
  const tab = page.locator("nav:visible button").filter({ hasText: name });
  if (!(await tab.count())) await button("その他").click();
  await tab.click();
};
const fit = async () =>
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "overflow on " + (await page.locator("h1").textContent()),
  );
try {
  await page.goto(base);
  await button("進捗を登録").waitFor({ timeout: live ? 110000 : 25000 });
  await page.waitForFunction(
    () => !!navigator.serviceWorker.controller,
    undefined,
    { timeout: 20000 },
  );
  const registration = await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready;
    const manifest = await (
      await fetch(
        document.querySelector<HTMLLinkElement>("link[rel=manifest]")!.href,
      )
    ).json();
    const icons = await Promise.all(
      manifest.icons.map(async (icon: { src: string }) => {
        const img = new Image();
        img.src = icon.src;
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      }),
    );
    return {
      scope: reg.scope,
      icons,
      start: new URL(manifest.start_url, location.href).href,
      display: manifest.display,
    };
  });
  assert.deepEqual(registration, {
    scope: base,
    icons: [
      [192, 192],
      [512, 512],
    ],
    start: base,
    display: "standalone",
  });
  const cdp = await context.newCDPSession(page);
  const { installabilityErrors } = await cdp.send(
    "Page.getInstallabilityErrors",
  );
  assert.deepEqual(installabilityErrors, []);
  await page.screenshot({ path: ".cache/pages-desktop.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: ".cache/pages-mobile.png" });
  await fit();
  await button("進捗を引き継ぐ").click();
  await page.getByText("オフライン起動の準備完了").waitFor();
  if (!live) {
    await button("アプリの更新を確認").click();
    await page.getByText("最新版を使用中です").waitFor();
  }
  await fit();
  await nav("次の出撃");
  await button("進捗を登録").click();
  if (!live) {
    await button("絞り込み").click();
    const locations = () => page.locator(".task-location").allInnerTexts();
    await button("場所で並べ替え").click();
    assert.deepEqual(await locations(), [
      "Ground Zero",
      "Ground Zero",
      "Ground Zero",
      "任意のマップ",
    ]);
    await button("場所の降順").click();
    assert.equal((await locations())[0], "任意のマップ");
    await fit();
    await button("標準の並び順に戻す").click();
    assert.deepEqual(await locations(), []);
  }
  await page.getByRole("searchbox").fill("Shooting Cans");
  await page
    .locator(".taskrow")
    .filter({ hasText: "Shooting Cans" })
    .first()
    .getByText("進行中に")
    .click();
  if (!live) {
    await page.getByRole("searchbox").fill("");
    const first = page.locator(".taskrow .taskname b").first();
    assert.equal(
      await button("進行中を先頭").getAttribute("aria-pressed"),
      "true",
    );
    await button("タスク名で並べ替え").click();
    assert.match(await first.innerText(), /Shooting Cans/);
    await button("進行中を先頭").click();
    assert.match(await first.innerText(), /Debut/);
    await button("タスク名の昇順").click();
    assert.match(await first.innerText(), /Shooting Cans/);
    await fit();
    await button("標準の並び順に戻す").click();
    assert.equal(
      await button("進行中を先頭").getAttribute("aria-pressed"),
      "true",
    );
  }
  await fit();
  await nav("次の出撃");
  await page.locator("img.leaflet-image-layer").waitFor();
  await fit();
  await button("地図を開く").first().click();
  await page.locator(".pin").first().waitFor();
  await fit();
  await page.screenshot({ path: ".cache/pages-map.png" });
  if (!live) {
    await page.locator('.pin[aria-label*="Shooting Cans"]').first().click();
    await page.getByRole("button", { name: "2F", pressed: true }).waitFor();
    await page.locator(".leaflet-popup-close-button").click({ timeout: 5000 });
    await button("全階").click();
    await page.locator(".pin-floor").first().waitFor();
  }
  // Copy a regular save into this season without disturbing the original.
  await nav("設定");
  const download = async (name: string) => {
    const event = page.waitForEvent("download");
    await button(name).click();
    return JSON.parse(readFileSync(await (await event).path(), "utf8"));
  };
  const original = await download("JSONで保存");
  await button("シーズン PvP のコピー画面へ").click();
  const copy = button("通常 PvP からコピー");
  await copy.waitFor({ timeout: live ? 110000 : 25000 });
  await fit();
  page.once("dialog", (d) => void d.dismiss());
  await copy.click();
  assert.equal(await copy.isEnabled(), true);
  page.once("dialog", (d) => void d.accept());
  await copy.click();
  await page.getByText(/コピーしました。.*1 件追加/).waitFor();
  assert(await copy.isDisabled());
  await fit();
  assert.deepEqual(await download("取り込み前のJSONを保存"), original);
  const saved = await download("JSONで保存");
  const seasonKey = Object.keys(saved.profiles).find((k) =>
    k.startsWith("pvp-season:"),
  );
  assert(seasonKey);
  assert.deepEqual(
    saved.profiles[seasonKey].status,
    original.profiles.regular.status,
  );
  assert.deepEqual(saved.profiles.regular, original.profiles.regular);
  await page.reload();
  await page.locator(".entry").filter({ hasText: "Shooting Cans" }).waitFor();
  assert.equal(await page.getByLabel("モード").inputValue(), "pvp-season");
  await page.getByLabel("モード").selectOption("regular");
  await page.locator(".entry").filter({ hasText: "Shooting Cans" }).waitFor();
  // A fresh window must work without a previous tab or HTTP cache.
  await page.close();
  if (!live) await context.unrouteAll();
  await context.setOffline(true);
  page = await context.newPage();
  const entry = await page.goto(base + "?offline=1");
  assert(entry?.fromServiceWorker());
  // EOTL is bundled with the app. A player who has never viewed it
  // should be able to open it without connectivity.
  const plan = await page.evaluate(async (url) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    return [img.naturalWidth, img.naturalHeight];
  }, new URL(bunkerImage, base).href);
  assert.deepEqual(plan, [9000, 5062]);
  await page.locator(".entry").filter({ hasText: "Shooting Cans" }).waitFor();
  await page.locator("img.leaflet-image-layer").waitFor();
  await page.getByText(/オフラインです/).waitFor();
  await button("地図を開く").first().click();
  if (!live) {
    const label = page.locator(".exit-pmc .exit-name");
    const scav = page.locator(".exit-pin.exit-scav");
    const pmc = page.locator(".exit-pin.exit-pmc");
    const shared = page.locator(".exit-pin.exit-shared");
    await scav.waitFor();
    assert(await shared.isVisible());
    assert.equal(
      await scav
        .locator("b")
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgb(99, 181, 255)",
    );
    const a = (await scav.boundingBox())!,
      b = (await pmc.boundingBox())!;
    assert(
      Math.abs(a.x - b.x) >= a.width || Math.abs(a.y - b.y) >= a.height,
      "Overlapping PMC/SCAV exits",
    );
    await label.waitFor();
    assert.equal(await label.innerText(), "Exit");
    await button("表示設定").click();
    await button("脱出地点名").click();
    await label.waitFor({ state: "hidden" });
    assert(await pmc.isVisible());
    await button("脱出地点名").click();
    await label.waitFor();
    await page.locator(".exit-list summary").click();
    await page.locator(".exit-list .exit-pmc").click();
    await page
      .locator(".leaflet-popup-content")
      .filter({ hasText: "Exit" })
      .waitFor();
    await page.locator(".leaflet-popup-close-button").click();
    await button("表示設定").click();
    await button("PMC脱出").click();
    assert(
      !(await pmc.count()) && (await shared.count()) && (await scav.count()),
    );
    await button("SCAV脱出").click();
    assert.equal(await page.locator(".exit-pin, .exit-list").count(), 0);
    assert(await button("脱出地点名").isDisabled());
    await button("PMC脱出").click();
    assert(
      !(await scav.count()) && (await shared.count()) && (await pmc.count()),
    );
    await button("SCAV脱出").click();
    await page.keyboard.press("Escape");
    await page.locator(".exit-list summary").click();
    await page.locator(".exit-list .exit-scav").click();
    await page
      .locator(".leaflet-popup-content")
      .filter({ hasText: "SCAV" })
      .waitFor();
    await page.locator(".leaflet-popup-close-button").click();
    await fit();
  }
  await button("階別図").click();
  await page.locator('.floor-maps image[href^="blob:"]').first().waitFor();
  await button("2Fの階別図").click();
  assert.equal(await button("2F").getAttribute("aria-pressed"), "true");
  await fit();
  await button("階別図").click();
  await button("使い方").click();
  await page
    .frameLocator("iframe.guide")
    .getByRole("heading", { name: "はじめての出撃プラン" })
    .waitFor();
  await button("閉じる").click();
  await nav("設定");
  assert(await button("アプリの更新を確認").isDisabled());
  const pending = page.waitForEvent("download");
  await button("JSONで保存").click();
  const backup = await (await pending).path();
  page.on("dialog", (d) => void d.accept());
  await button("このモードを初期化").click();
  await page.getByText(/の進捗を初期化しました/).waitFor();
  await page.locator(".local-history summary").click();
  const history = page.getByLabel("バックアップを選択");
  await history.waitFor();
  assert.equal(await history.inputValue(), "profiles:reset");
  assert.deepEqual(await download("履歴をJSONで保存"), saved);
  await fit();
  await button("復元内容を確認").click();
  await page.getByText("復元しました").waitFor();
  assert.deepEqual(await download("JSONで保存"), saved);
  await button("このモードを初期化").click();
  await page.getByText(/の進捗を初期化しました/).waitFor();
  await page.locator("input[type=file]").setInputFiles(backup);
  await page.getByText("復元しました").waitFor();
  await page.reload();
  await page.locator(".entry").filter({ hasText: "Shooting Cans" }).waitFor();
  if (!live) {
    await testJourney(page, nav, download);
    await testHistory(page, nav, download);
  }
  assert.deepEqual(errors, []);
  console.log(
    "PWA OK",
    base,
    "installable, offline startup, map, guide, season copy, profile round trip",
  );
} catch (e) {
  console.log(
    errors,
    (
      await page
        .locator("body")
        .innerText({ timeout: 2000 })
        .catch(() => "")
    ).slice(0, 390),
  );
  await page.screenshot({ path: ".cache/pages-error.png" }).catch(() => {});
  throw e;
} finally {
  await context.close();
  await server?.close();
}
