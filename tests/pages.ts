import { strict as assert } from "node:assert";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { preview } from "vite";
import { response } from "./fixtures";

const live = process.env.PAGES_URL;
const base = live || "http://127.0.0.1:4180/eft-raid-planner/";
const server = live
  ? undefined
  : await preview({
      mode: "pages",
      preview: { host: "127.0.0.1", port: 4180, strictPort: true },
    });
const browser = await chromium.launch();
const context = await browser.newContext();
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
const nav = (name: string) =>
  page.locator("nav button").filter({ hasText: name }).click();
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
  await fit();
  await nav("次の出撃");
  await button("進捗を登録").click();
  if (!live) {
    const locations = () => page.locator(".task-location").allInnerTexts();
    await button("場所で並べ替え").click();
    assert.deepEqual(await locations(), [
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
  // A fresh window must work without a previous tab or HTTP cache.
  await page.close();
  if (!live) await context.unrouteAll();
  await context.setOffline(true);
  page = await context.newPage();
  const entry = await page.goto(base + "?offline=1");
  assert(entry?.fromServiceWorker());
  await page.locator(".entry").filter({ hasText: "Shooting Cans" }).waitFor();
  await page.locator("img.leaflet-image-layer").waitFor();
  await page.getByText(/オフラインです/).waitFor();
  await button("地図を開く").first().click();
  if (!live) {
    const label = page.locator(".exit-name");
    await label.waitFor();
    assert.equal(await label.innerText(), "Exit");
    await button("脱出地点名").click();
    await label.waitFor({ state: "hidden" });
    assert(await page.locator(".exit-pin").isVisible());
    await button("脱出地点名").click();
    await label.waitFor();
    await page.locator(".exit-list summary").click();
    await button("Exit").click();
    await page
      .locator(".leaflet-popup-content")
      .filter({ hasText: "Exit" })
      .waitFor();
    await page.locator(".leaflet-popup-close-button").click();
    await button("脱出候補").click();
    assert.equal(await page.locator(".exit-pin, .exit-list").count(), 0);
    assert(await button("脱出地点名").isDisabled());
    await button("脱出候補").click();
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
  const pending = page.waitForEvent("download");
  await button("JSONで保存").click();
  const backup = await (await pending).path();
  page.on("dialog", (d) => void d.accept());
  await button("このモードを初期化").click();
  await page.locator("input[type=file]").setInputFiles(backup);
  await page.getByText("復元しました").waitFor();
  await page.reload();
  await page.locator(".entry").filter({ hasText: "Shooting Cans" }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PWA OK",
    base,
    "installable, offline startup, map, guide, profile round trip",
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
  await browser.close();
  await server?.close();
}
