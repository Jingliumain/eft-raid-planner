import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { response } from "./fixtures";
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
const offline = !process.env.LIVE_API;
if (offline)
  await page.route("**/remote/**", (route) =>
    route.fulfill(response(new URL(route.request().url()).pathname)),
  );
const nav = (title: string) =>
  page.locator("nav button").filter({ hasText: title }).click();
const button = (name: string) =>
  page.getByRole("button", { name, exact: true });
const search = page.getByRole("searchbox");
try {
  await page.goto("http://127.0.0.1:1420");
  await page.locator("header").waitFor({ timeout: 120000 });
  await button("使い方").click();
  const guide = page.frameLocator("iframe.guide");
  await guide.getByRole("link", { name: "地図と鍵", exact: true }).click();
  await guide.locator("#map:target").waitFor();
  assert.equal(await guide.locator("section").count(), 8);
  await button("閉じる").click();
  await page.screenshot({ path: ".cache/start.png" });
  await button("進捗を登録").click();
  if (offline) {
    await page.getByRole("button", { name: /^受注可能 \d+$/ }).click();
    await search.fill("saving the mole");
    const row = page.locator(".taskrow").filter({ hasText: "Saving the Mole" });
    assert.equal(await row.count(), 0);
    await page.getByText(/Saving the Mole（要確認）/).waitFor();
    await button("絞り込みを解除").click();
    assert.equal(await search.inputValue(), "saving the mole");
    await row.getByText("要確認").waitFor();
    await page.getByRole("button", { name: /^会話を確認 \d+$/ }).click();
    await search.fill("");
    assert.equal(await page.locator(".taskrow").count(), 1);
    await row.getByText("要確認").waitFor();
    await page.getByRole("button", { name: /^すべて \d+$/ }).click();
  } else {
    await search.fill("EOTL");
    const series = page.locator(".catalog-row");
    assert.equal(await series.count(), 10);
    await button("解放タスクを表示").click();
    assert.equal(await series.count(), 7);
    const trails = series.filter({ hasText: "Trails" });
    await trails.locator(".taskname").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("進捗", { exact: true }).selectOption("active");
    const maps = dialog.getByLabel("このタスクの出撃先").locator("option");
    assert.deepEqual((await maps.allTextContents()).sort(), [
      "Customs",
      "Lighthouse",
      "Woods",
    ]);
    await dialog.getByLabel("進捗", { exact: true }).selectOption("");
    await dialog.getByLabel("閉じる").click();
  }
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
  await page.locator(".map-drawer").waitFor();
  await button("タスク一覧を閉じる").click();
  const image = page.locator("img.leaflet-image-layer");
  if (offline) {
    await page.setViewportSize({ width: 880, height: 660 });
    await button("表示設定").click();
    await button("鍵の場所").click();
    await page.keyboard.press("Escape");
    const canvas = page.locator(".mapcanvas");
    const tip = page.locator(".leaflet-tooltip.pin-info");
    const popup = page.locator(".leaflet-popup-content");
    for (const label of ["Shooting Cans", "施錠扉", "脱出候補"]) {
      const point = page
        .locator(".pin")
        .and(page.getByRole("button", { name: new RegExp(label) }))
        .first();
      await point.hover();
      await tip.waitFor();
      const box = (await tip.boundingBox())!,
        frame = (await canvas.boundingBox())!;
      assert(
        box.width >= 165 &&
          box.x >= frame.x &&
          box.x + box.width <= frame.x + frame.width,
      );
      assert(box.y >= frame.y && box.y + box.height <= frame.y + frame.height);
      if (label === "Shooting Cans") {
        assert(box.width >= 320 && box.height < 150);
        assert.match(await tip.innerText(), /高さ 7.6/);
      }
      const labelText = await tip.innerText();
      await point.click();
      await popup.waitFor();
      await tip.waitFor({ state: "hidden" });
      assert.equal(await popup.innerText(), labelText);
      assert((await popup.boundingBox())!.width >= 165);
      await page.locator(".leaflet-popup-close-button").click();
      await popup.waitFor({ state: "detached" });
    }
    assert.equal(await button("2F").getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator('.pin[aria-label*="Debut"]').count(), 0);
    await button("1F").click();
    await page.locator('.pin[aria-label*="Debut"]').waitFor();
    assert.equal(
      await page.locator('.pin[aria-label*="Shooting Cans"]').count(),
      0,
    );
    await page.locator('.pin[aria-label*="施錠扉"]').waitFor();
    await button("全階").click();
    await page.locator('.pin[aria-label*="Shooting Cans"]').waitFor();
    await button("表示設定").click();
    await button("鍵の場所").click();
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 1330, height: 880 });
    await page.waitForFunction(
      () => document.querySelector(".mapcanvas")!.clientWidth > 900,
    );
    await page.waitForTimeout(250);
  }
  const before = await image.boundingBox();
  await page.locator(".leaflet-control-zoom-in").click();
  await page.waitForFunction(
    (width) =>
      document.querySelector(".leaflet-image-layer")!.getBoundingClientRect()
        .width > width && !document.querySelector(".leaflet-zoom-anim"),
    before!.width,
  );
  const surface = await page.locator(".mapcanvas").boundingBox();
  const x = surface!.x + surface!.width / 2,
    y = surface!.y + surface!.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 65, y + 36, { steps: 8 });
  await page.waitForTimeout(100);
  await page.mouse.up();
  const zoomed = await image.boundingBox();
  assert(zoomed!.width > before!.width);
  await button("2F").click();
  await button("表示設定").click();
  for (const label of ["鍵の場所", "巡回順", "PMC脱出", "SCAV脱出"])
    await button(label).click();
  await image.waitFor();
  const after = await image.boundingBox();
  for (const k of ["x", "y", "width", "height"] as const)
    assert(Math.abs(after![k] - zoomed![k]) <= 1, "Map view changed: " + k);
  await page.locator("img.leaflet-image-layer").waitFor();
  await page.keyboard.press("Escape");
  await page.screenshot({ path: ".cache/map.png" });
  if (offline) {
    await page
      .locator(".map-quest")
      .filter({ hasText: "Debut" })
      .locator(".goal-link")
      .click();
    await page
      .locator(".leaflet-popup-content")
      .filter({ hasText: "Debut" })
      .waitFor();
    assert.equal(await button("1F").getAttribute("aria-pressed"), "true");
    await page.locator(".leaflet-popup-close-button").click();
    await page.locator(".leaflet-popup-content").waitFor({ state: "detached" });
    await button("全階").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await button("全体表示").click();
    const total = await page.locator(".goal-link").count();
    assert.equal(total, 6);
    const group = page.locator(".goal-group");
    await group.waitFor();
    assert.match(await group.innerText(), /×3/);
    assert.equal(await page.locator(".goal-pin").count(), total - 2);
    await group.click();
    const popup = page
      .locator(".leaflet-popup-content")
      .filter({ hasText: "Saving the Mole" });
    await popup.locator(".pin-title").waitFor();
    assert.equal(await button("2F").getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator(".goal-group").count(), 0);
    assert.equal(await page.locator(".goal-pin").count(), total - 1);
    assert.equal(await popup.locator(".pin-wiki").count(), 1);
    await popup.locator(".pin-title").click();
    await page.getByRole("dialog", { name: "Saving the Mole" }).waitFor();
    await button("閉じる").click();
    await page.setViewportSize({ width: 1330, height: 880 });
    await button("全階").click();
    await button("全体表示").click();
    await group.waitFor();
    await button("表示設定").click();
    await button("近い候補をまとめる").click();
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".goal-pin").count(), total);
    for (let i = 0; i < 4; i++) {
      await page.locator(".leaflet-control-zoom-out").click();
      await page.waitForFunction(
        () => !document.querySelector(".leaflet-zoom-anim"),
      );
      assert.equal(await page.locator(".goal-pin").count(), total);
    }
    await button("階別図").click();
    await page.locator(".floor-maps").waitFor();
    await button("2Fの階別図").click();
    assert.equal(await button("2F").getAttribute("aria-pressed"), "true");
    await page.locator('.pin[aria-label*="Shooting Cans"]').waitFor();
    assert.equal(await page.locator('.pin[aria-label*="Debut"]').count(), 0);
    await button("進行中 3件").click();
    const drawer = page.locator(".map-drawer");
    await drawer.waitFor();
    assert.equal(await drawer.locator(".drawer-task label").count(), 3);
    const deb = drawer.getByLabel("Debut を出撃対象にする");
    const drawerChecks = drawer.locator(".drawer-task label input");
    const order = () =>
      drawerChecks.evaluateAll((nodes) =>
        nodes.map((n) => n.getAttribute("aria-label")),
      );
    const before = await order();
    await deb.uncheck();
    assert.deepEqual(await order(), [before[0], before[2], before[1]]);
    assert.equal(await drawerChecks.last().isChecked(), false);
    await deb.check();
    assert.deepEqual(await order(), before);
    await button("タスク一覧を閉じる").click();
    await nav("タスク");
    await search.fill("Operation Aquarius");
    await page.locator(".taskrow").getByText("進行中に").click();
  }
  await nav("出撃プラン");
  if (offline) {
    const ready = page.locator(".key-status strong");
    assert.equal(await ready.innerText(), "3");
    const water = page.getByLabel("Operation Aquarius を出撃対象にする");
    assert(!(await water.isChecked()));
    await button("全件を選択").click();
    assert(await water.isChecked());
    await button("鍵OKの3件に戻す").click();
    assert(!(await water.isChecked()));
    await page.locator(".missing-keys summary").click();
    await page
      .locator(".shopping-row")
      .getByLabel("Dorm room 206 key を所持")
      .click();
    assert.equal(await ready.innerText(), "4");
    assert(await water.isChecked());
    await page.locator(".missing-keys").waitFor({ state: "detached" });
    const task = page.getByRole("checkbox", { name: "Debut を出撃対象にする" });
    const beacon = page.getByRole("checkbox", { name: /beacon/ }),
      key = page.getByRole("checkbox", { name: /Dorm 206/ });
    const bring = page.getByRole("region", { name: "持っていくアイテム" });
    const collect = page.getByRole("region", {
      name: "現地で回収するアイテム",
    });
    const journal = collect.getByRole("checkbox", { name: /journal/ });
    assert.doesNotMatch(await bring.innerText(), /journal/);
    assert.doesNotMatch(await collect.innerText(), /beacon|Dorm 206/);
    assert.equal(await collect.locator(".list-count").innerText(), "0 / 1");
    await journal.check();
    assert.equal(await collect.locator(".list-count").innerText(), "1 / 1");
    await key.check();
    await beacon.check();
    await task.uncheck();
    assert((await key.isChecked()) && (await beacon.isChecked()));
    await task.check();
    assert((await key.isChecked()) && !(await beacon.isChecked()));
    await page.setViewportSize({ width: 390, height: 844 });
    await bring.getByRole("button", { name: /チェックをリセット/ }).click();
    assert(!(await key.isChecked()) && (await journal.isChecked()));
    await key.check();
    await collect.getByRole("button", { name: /チェックをリセット/ }).click();
    assert((await key.isChecked()) && !(await journal.isChecked()));
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.setViewportSize({ width: 1330, height: 880 });
    await nav("タスク");
    await search.fill("Operation Aquarius");
    await page
      .locator(".taskrow")
      .getByRole("button", { name: "完了", exact: true })
      .click();
    await nav("出撃プラン");
  }
  await button("レイド結果を記録").click();
  await page.getByRole("dialog", { name: /レイド結果/ }).waitFor();
  await button("死亡").click();
  await page.locator("dialog input[type=checkbox]").first().check();
  await button("記録して次の出撃へ").click();
  await nav("弾薬");
  await page
    .getByRole("checkbox", { name: /を比較/ })
    .first()
    .check();
  await page.getByText("アーマー別の目安").waitFor();
  await nav("アイテム");
  await button("すべて").click();
  assert.equal(await page.locator(".item-grid input").count(), 0);
  await nav("鍵");
  await button("すべての鍵").waitFor();
  await page.locator(".line input").first().check();
  await nav("設定");
  const download = page.waitForEvent("download");
  await button("JSONで保存").click();
  await (await download).saveAs(".cache/backup.json");
  await page.getByLabel("モード").selectOption("pve");
  await page.locator(".welcome").waitFor({ timeout: 120000 });
  await page.getByLabel("モード").selectOption("pvp-season");
  await page.locator(".welcome").waitFor({ timeout: 120000 });
  if (offline) {
    await nav("設定");
    await page.getByText("シーズン PvP　Example Season").waitFor();
    // The next season must start separately, without overwriting the first.
    const level = page.getByLabel("レベル", { exact: true });
    await level.fill("23");
    await level.blur();
    await page.route("**/pvp-season/season", (route) =>
      route.fulfill({ json: { data: { id: "next", name: "next name" } } }),
    );
    await page.route("**/pvp-season/season_en", (route) =>
      route.fulfill({ json: { data: { "next name": "Next Season" } } }),
    );
    await page.locator(".sync button").last().click();
    await page.getByText("シーズン PvP　Next Season").waitFor();
    assert.equal(await level.inputValue(), "1");
    await page.unroute("**/pvp-season/season");
    await page.unroute("**/pvp-season/season_en");
    await page.locator(".sync button").last().click();
    await page.getByText("シーズン PvP　Example Season").waitFor();
    assert.equal(await level.inputValue(), "23");
  }
  await page.getByLabel("モード").selectOption("regular");
  await page.getByRole("heading", { name: "Ground Zero" }).waitFor();
  await nav("設定");
  const prompts: string[] = [];
  page.on("dialog", (dialog) => {
    prompts.push(dialog.message());
    void dialog.accept();
  });
  if (offline) {
    const input = page.locator("input[type=file]");
    const chooser = page.waitForEvent("filechooser");
    await button("読み込む").focus();
    await page.keyboard.press("Enter");
    await (
      await chooser
    ).setFiles({
      name: "invalid.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"version":1,"profiles":{"regular":{}}}'),
    });
    await page.getByText(/必須項目/).waitFor();
    assert.equal(prompts.length, 0);
    for (const data of [
      {
        version: 1,
        profiles: {
          regular: {
            ...JSON.parse(readFileSync(".cache/backup.json", "utf8")).profiles
              .regular,
            level: 73,
          },
        },
      },
      { pvp: { taskCompletions: { sample1: true } } },
    ]) {
      await page.evaluate(() => {
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (
          this: IDBObjectStore,
          value: unknown,
          key?: IDBValidKey,
        ) {
          const req = put.call(this, value, key);
          if (key === "profiles") this.transaction.abort();
          return req;
        };
      });
      await input.setInputFiles({
        name: "restore.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(data)),
      });
      await page.getByText(/保存できなかった/).waitFor();
      assert.equal(await page.getByLabel("レベル").inputValue(), "1");
      assert.equal(
        await page.getByText(/復元しました|タスク状態を取り込みました/).count(),
        0,
      );
      await page.reload();
      await page.getByRole("heading", { name: "Ground Zero" }).waitFor();
      assert.equal(await page.locator(".entry").count(), 3);
      await nav("設定");
    }
    assert.equal(prompts.length, 2);
    assert.match(prompts[0], /進行中.*完了/);
  }
  await button("このモードを初期化").click();
  await page.locator("input[type=file]").setInputFiles(".cache/backup.json");
  await page.getByText("復元しました").waitFor();
  if (offline) {
    const recovery = page.waitForEvent("download");
    await button("取り込み前のJSONを保存").click();
    const archived = JSON.parse(
      readFileSync(await (await recovery).path(), "utf8"),
    );
    assert.deepEqual(archived.profiles.regular.status, {});
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((ok) => {
        const r = indexedDB.open("raid-planner");
        r.onsuccess = () => ok(r.result);
      });
      const tx = db.transaction("kv", "readwrite");
      tx.objectStore("kv").put("{bad json", "catalog-v1:regular");
      await new Promise((ok) => (tx.oncomplete = ok));
      db.close();
    });
    await page.route("**/remote/**", (route) => route.abort());
    await page.reload();
    await page.getByText(/再取得には接続が必要/).waitFor();
    await page.unroute("**/remote/**");
    await page.route("**/remote/**", (route) =>
      route.fulfill(response(new URL(route.request().url()).pathname)),
    );
    await button("再試行").click();
    await page.getByRole("heading", { name: "Ground Zero" }).waitFor();
    assert.equal(await page.locator(".entry").count(), 3);
  }
  await page.route("**/remote/**", (route) => route.abort());
  await page.reload();
  await page.getByRole("heading", { name: "Ground Zero" }).waitFor();
  assert.equal(await page.locator(".entry").count(), 3);
  await button("データ更新").click();
  await page.getByText(/データ更新失敗/).waitFor();
  assert.equal(await page.locator(".entry").count(), 3);
  await page.setViewportSize({ width: 880, height: 660 });
  const cta = await button("出撃プランへ").boundingBox();
  assert(
    cta && cta.y >= 0 && cta.y + cta.height <= 660,
    "Plan button is outside the small window",
  );
  await page.screenshot({ path: ".cache/small.png" });
  assert.equal(
    await page.evaluate(() => document.body.scrollWidth <= window.innerWidth),
    true,
  );
  if (!offline) {
    await page.setViewportSize({ width: 1330, height: 880 });
    await nav("マップ");
    const destination = page.getByLabel("出撃先", { exact: true });
    await destination.selectOption("5b0fc42d86f7744a585f9105");
    const loaded = (layer: string) =>
      page
        .locator(`.mapcanvas .leaflet-tile-loaded[src*="/labs_v4/${layer}/"]`)
        .first()
        .waitFor();
    await loaded("1st");
    await button("地下").click();
    await loaded("technical");
    await button("2F").click();
    await loaded("2nd");
    await destination.selectOption("6abfb97d7cf98258c40ebf11");
    await page.locator(".bunker-rail button").nth(7).click();
    await page.waitForFunction(
      () =>
        document.querySelector<HTMLImageElement>(
          ".mapcanvas .leaflet-image-layer",
        )?.naturalWidth === 9000,
    );
    assert.equal(await page.locator(".bunker-rail button").count(), 8);
    assert.equal(await page.locator(".mapmsg").count(), 0);
  }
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
