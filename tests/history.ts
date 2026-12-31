import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import type { Page } from "playwright";
import type { Archive } from "../src/backup";

// Starts offline in Settings, after a reset, a restore and some raid edits.
export async function testHistory(
  page: Page,
  nav: (name: string) => Promise<void>,
  download: (name: string) => Promise<Archive>,
) {
  const stale = await page.context().newPage();
  const level = (p: Page) => p.getByLabel("レベル", { exact: true });
  const change = async (p: Page, value: number) => {
    await level(p).fill(String(value));
    await level(p).blur();
  };
  const list = page.getByLabel("バックアップを選択");
  const summary = page.locator(".local-history summary");
  const open = async () => {
    await summary.click();
    await list.waitFor();
  };
  try {
    await stale.goto(page.url());
    await level(stale).waitFor();
    await page.bringToFront();
    const original = await download("JSONで保存");
    const previous = await download("取り込み前のJSONを保存");
    await open();
    const reset = await download("履歴をJSONで保存");
    // Simulate eight distinct editing days and two edits on the last day.
    for (let day = 1; day <= 8; day++) {
      await page.clock.setFixedTime(new Date(2099, 0, day, 12));
      await change(page, 30 + day);
      const key = "profiles:daily:2099-01-0" + day;
      await list.selectOption(key, { timeout: 3000 });
      if (day === 1)
        assert.deepEqual(await download("履歴をJSONで保存"), original);
    }
    await change(page, 48);
    const keys = await list
      .locator("option")
      .evaluateAll((options) =>
        options.map((option) => (option as HTMLOptionElement).value),
      );
    assert.deepEqual(keys, [
      "profiles:reset",
      ...[8, 7, 6, 5, 4, 3, 2].map((d) => "profiles:daily:2099-01-0" + d),
    ]);
    assert.equal(
      (await download("履歴をJSONで保存")).profiles.regular.level,
      37,
    );
    await list.selectOption("profiles:reset");
    assert.deepEqual(await download("履歴をJSONで保存"), reset);
    assert.deepEqual(await download("取り込み前のJSONを保存"), previous);
    await stale.bringToFront();
    await change(stale, 73);
    await stale
      .getByRole("alert")
      .filter({ hasText: "上書きを止めました" })
      .waitFor({ timeout: 4000 });
    await stale.reload();
    await level(stale).waitFor();
    assert.equal(await level(stale).inputValue(), "48");
    console.log(
      "History OK: seven days, same-day edits, reset, prior import and stale tab protection",
    );
  } finally {
    await stale.close();
  }

  // Synthetic export from the last Windows release. Do not regenerate with
  // fresh() from the current version: this file pins the migration format.
  const legacy = "tests/windows-v0.1.2.json";
  await page.bringToFront();
  await page.locator("input[type=file]").setInputFiles(legacy);
  await page.getByText("復元しました").waitFor();
  await page.reload();
  await level(page).waitFor();
  assert.equal(await level(page).inputValue(), "21");
  await nav("設定");
  assert.deepEqual(
    await download("JSONで保存"),
    JSON.parse(readFileSync(legacy, "utf8")),
  );
  console.log(
    "Legacy progress OK: v0.1.2 JSON imported and re-exported offline",
  );
}
