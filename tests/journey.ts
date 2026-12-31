import { strict as assert } from "node:assert";
import type { Page } from "playwright";
import type { Archive } from "../src/backup";

// The PWA is offline with one active side quest and a separate season save.
// Follow a player into the map and back, then change a hand-picked loadout.
export async function testJourney(
  page: Page,
  nav: (name: string) => Promise<void>,
  download: (name: string) => Promise<Archive>,
) {
  page.setDefaultTimeout(10000);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const row = (name: string) =>
    page.locator(".taskrow").filter({ hasText: name });
  const search = page.getByRole("searchbox");
  const pick = (name: string) =>
    page.getByLabel(name + " を出撃対象にする", { exact: true }).first();
  const undo = async () => {
    const rect = await button("元に戻す").boundingBox();
    const { width, height } = page.viewportSize()!;
    assert(
      rect &&
        rect.x >= 0 &&
        rect.x + rect.width <= width &&
        rect.y >= 0 &&
        rect.y + rect.height <= height,
      "Undo is off screen",
    );
    await button("元に戻す").click();
    // The notice closes after the complete restored profile commits.
    await button("元に戻す").waitFor({ state: "detached" });
  };
  // From mid-list the expanded filters must not disappear above the screen.
  await page.setViewportSize({ width: 320, height: 560 });
  await nav("タスク");
  const first = page.locator(".catalog-row").first();
  await first.locator("input").check();
  await page.locator(".bulk").waitFor();
  for (const toggle of [".filter-toggle", ".state-toggle"]) {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    assert((await page.evaluate(() => scrollY)) > 0);
    await page.locator(toggle).click();
    const top = await page.locator(".tasks-controls").boundingBox();
    assert(top && top.y >= 0 && top.y + top.height < 560);
    await page.locator(toggle).click();
  }
  await first.evaluate((el) => el.scrollIntoView({ block: "start" }));
  const selected = await page.locator(".bulk").boundingBox();
  const rowStart = await first.boundingBox();
  assert(
    selected && rowStart && rowStart.y >= selected.y + selected.height,
    "The selected row is hidden under the bulk actions",
  );
  await button("解除").click();
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.keyboard.press("/");
  assert(await search.evaluate((el) => el === document.activeElement));
  const query = "ＣＡＮＳ　shooting";
  await search.fill(query);
  assert.equal(await page.locator(".taskrow").count(), 1);
  await row("Shooting Cans").locator(".change-state").click();
  await row("Shooting Cans").locator(".pill.complete").waitFor();
  await undo();
  await row("Shooting Cans").locator(".task-jump").click();
  await page
    .locator(".leaflet-popup-content")
    .filter({ hasText: "Shooting Cans" })
    .waitFor();
  assert.equal(await button("2F").getAttribute("aria-pressed"), "true");
  await page.locator(".leaflet-popup-close-button").click();
  await page.locator(".leaflet-popup").waitFor({ state: "detached" });
  const image = page.locator(".mapcanvas img.leaflet-image-layer");
  const previous = (await image.boundingBox())!;
  await page.locator(".leaflet-control-zoom-in").click();
  await page.waitForFunction(
    (width) =>
      !document.querySelector(".leaflet-zoom-anim") &&
      document.querySelector(".leaflet-image-layer")!.getBoundingClientRect()
        .width > width,
    previous.width,
  );
  const expected = (await image.boundingBox())!;
  assert.equal(
    await page.evaluate(() => scrollY),
    0,
    "offline status must not push map controls off screen",
  );
  await nav("タスク");
  assert.equal(await search.inputValue(), query);
  await nav("マップ");
  await image.waitFor();
  assert.equal(await button("2F").getAttribute("aria-pressed"), "true");
  const actual = (await image.boundingBox())!;

  for (const key of ["width", "height", "x", "y"] as const)
    assert(
      Math.abs(expected[key] - actual[key]) <= 1,
      "Lost map view on return: " + key,
    );

  await nav("出撃プラン");
  await button("選択解除").click();
  await button("追加").click();
  assert.equal(await search.inputValue(), "");
  assert.equal(
    await page.getByLabel("マップ", { exact: true }).inputValue(),
    "sandbox",
  );
  await row("Debut").locator(".change-state").click();
  await page
    .locator(".adding-tasks button")
    .filter({ hasText: "1件" })
    .waitFor();
  await undo();
  for (const name of ["Debut", "Saving the Mole"])
    await page.getByLabel(name + " を選択", { exact: true }).check();
  await page.locator(".bulk").getByText("進行中に", { exact: true }).click();
  await page
    .locator(".adding-tasks button")
    .filter({ hasText: "2件" })
    .waitFor();
  await undo();
  assert.equal(await page.locator(".catalog-row .pill.active").count(), 1);
  for (const name of ["Debut", "Saving the Mole"])
    await page.getByLabel(name + " を選択", { exact: true }).check();
  await page.locator(".bulk").getByText("進行中に", { exact: true }).click();
  await page.locator(".adding-tasks button").click();
  assert.equal(await pick("Shooting Cans").isChecked(), false);
  assert(await pick("Debut").isChecked());
  assert(await pick("Saving the Mole").isChecked());
  await page.locator("#bring .goal input").first().check();
  await page.locator("#collect .goal input").first().check();
  await nav("タスク");
  assert.equal(
    await search.inputValue(),
    query,
    "plan-specific search overwrote catalogue filters",
  );
  await nav("設定");
  const saved = await download("JSONで保存");
  assert.equal(saved.profiles.regular.packed.length, 2);
  assert.deepEqual(saved.profiles.regular.chosen, ["sample1", "sample2"]);
  await nav("次の出撃");
  await button("レイド結果を記録").click();
  const complete = button("Saving the Mole をタスク完了にする");
  await complete.click();
  await page.keyboard.press("Escape");
  assert(await pick("Saving the Mole").isChecked());
  await button("レイド結果を記録").click();
  assert.equal(await complete.getAttribute("aria-pressed"), "false");
  await button("必須を選択").click();
  assert.equal(await page.locator(".report-task input:checked").count(), 2);
  await button("死亡").click();
  assert.equal(await page.locator(".report-task input:checked").count(), 1);
  await page.locator(".report-footer").getByText("1 目標を更新").waitFor();
  await complete.click();
  assert.equal(await complete.getAttribute("aria-pressed"), "true");
  // The pointer stays over the button after a click. Its selected state
  // must keep the light fill even when the generic hover style applies.
  await complete.hover();
  await page.waitForFunction(
    () => {
      const selected = document.querySelector(
        ".report-complete[aria-pressed=true]",
      );
      return (
        selected &&
        getComputedStyle(selected).backgroundColor === "rgb(114, 221, 188)"
      );
    },
    undefined,
    { timeout: 2500 },
  );
  await complete.click();
  assert.equal(await complete.getAttribute("aria-pressed"), "false");
  await complete.click();
  await page
    .locator(".report-footer")
    .getByText(/1 目標を更新 · 1 件完了/)
    .waitFor();
  await button("記録して次の出撃へ").click();
  await page.locator(".entry").filter({ hasText: "Debut" }).waitFor();
  assert.equal(await pick("Saving the Mole").count(), 0);
  await nav("設定");
  const after = await download("JSONで保存");
  assert.equal(after.profiles.regular.status.sample2, "complete");
  assert(after.profiles.regular.completedAt.sample2 > 0);
  assert.equal(after.profiles.regular.status.sample1, "active");
  await nav("次の出撃");
  await undo();
  assert(await pick("Saving the Mole").isChecked());
  assert(!(await pick("Shooting Cans").isChecked()));
  await page.reload();
  await page.locator(".entry").first().waitFor();
  await nav("設定");
  assert.deepEqual(
    await download("JSONで保存"),
    saved,
    "undo must restore the whole profile including packed items, objectives and selection",
  );

  await page.setViewportSize({ width: 390, height: 700 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  // A headless browser may deny a real wake lock. Exercise the opt-in and
  // release paths with a controlled device, without changing OS settings.
  const wake = await page.evaluateHandle(() => {
    const stats = { requests: 0, releases: 0 };
    Object.defineProperty(navigator, "wakeLock", {
      configurable: true,
      value: {
        async request(type: string) {
          if (type !== "screen") throw new TypeError(type);
          stats.requests++;
          const events = new EventTarget();
          return Object.assign(events, {
            released: false,
            async release() {
              this.released = true;
              stats.releases++;
              events.dispatchEvent(new Event("release"));
            },
          });
        },
      },
    });
    return stats;
  });
  await nav("次の出撃");
  await button("レイド表示").click();
  await page.locator(".brief-goals").waitFor();
  assert.equal(await page.locator("nav:visible, header:visible").count(), 0);
  assert.deepEqual(await wake.jsonValue(), { requests: 0, releases: 0 });
  await button("画面を維持 · 画面のスリープを防ぐ").click();
  await button("画面維持中 · 画面のスリープを防ぐ").waitFor();
  await button("自動送りを開始").waitFor();
  await button("次の目標ページ").click();
  await page.waitForFunction(
    () => document.querySelector(".brief-pages")!.scrollLeft > 0,
  );
  const second = await page.locator(".brief-title b").innerText();
  const view = await image.boundingBox();
  assert(view);
  await button("自動送りを開始").click();
  await page.waitForFunction(
    (previous) =>
      document.querySelector<HTMLElement>(".brief-title b")?.innerText !==
      previous,
    second,
    { timeout: 16000 },
  );
  await button("10秒ごとの自動送りを停止").click();
  assert.deepEqual(
    await image.boundingBox(),
    view,
    "Paging should never move the map",
  );
  await button("レイド結果を記録").click();
  await page.keyboard.press("Escape");
  await page.locator(".report").waitFor({ state: "detached" });
  await page.locator(".brief-header").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("header").waitFor();
  assert.deepEqual(await wake.jsonValue(), { requests: 1, releases: 1 });
  await wake.dispose();
  await page.evaluate(() => Reflect.deleteProperty(navigator, "wakeLock"));
  await nav("タスク");
  await button("すべての状態を表示").click();
  await page.getByRole("button", { name: /^要確認 \d+$/ }).click();
  assert(
    await page.locator("#task-states button[aria-pressed=true]").isVisible(),
  );
  for (const [width, height] of [
    [320, 690],
    [768, 1024],
    [1920, 1080],
    [2560, 1440],
    [3840, 2160],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    for (const title of [
      "次の出撃",
      "出撃プラン",
      "マップ",
      "タスク",
      "アイテム",
      "鍵",
      "弾薬",
      "ストーリー",
      "設定",
    ]) {
      await nav(title);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        title + " overflow at " + width,
      );
    }
  }
  console.log(
    "PWA journey OK: search, map, add, bulk, packed, report, undo, briefing, nine pages at six widths",
  );
}
