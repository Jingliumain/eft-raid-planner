import { useMemo, useState } from "react";
import {
  CircleOff,
  KeyRound,
  Box,
  X,
  ChevronDown,
  ArrowUpDown,
  ArrowDown,
  ArrowUp,
} from "lucide-react";
import { visibleGoals, goalKeys, haveKey, remaining } from "./model";
import { external } from "./data";
import { KeyShopping, KeyCheck } from "./Keys";
import { useStore } from "./store";
import { num, SearchBox, toolbarSize } from "./ui";
import { matchesQuery as contains } from "./search";

const armor = [1, 2, 3, 4, 5, 6];
function EmptyResults({ reset }: { reset: () => void }) {
  return (
    <div className="empty">
      <CircleOff size={26} />
      <p>条件に合う項目がありません。</p>
      <button onClick={reset}>検索と絞り込みを解除</button>
    </div>
  );
}

export function Ammo() {
  const { c, p, weapon, setWeapon, inspect, openTask } = useStore();
  const [caliber, filter] = useState(""),
    [q, setQ] = useState(""),
    [buy, only] = useState(false),
    [compare, select] = useState<string[]>([]),
    [sort, order] = useState<"damage" | "penetrationPower" | "initialSpeed">(
      "penetrationPower",
    );
  const [descending, reverse] = useState(true);
  const ammo = useMemo(() => Object.values(c.items).filter((x) => x.ammo), [c]);
  const weapons = useMemo(
    () =>
      Object.values(c.items)
        .filter((i) => i.allowed?.length)
        .sort((a, b) => a.short.localeCompare(b.short)),
    [c],
  );
  const reset = () => {
    only(false);
    setWeapon("");
    filter("");
    setQ("");
  };

  const rows = ammo
    .filter(
      (i) =>
        (!weapon || c.items[weapon]?.allowed?.includes(i.id)) &&
        (!caliber || i.ammo!.caliber === caliber) &&
        contains(i.name + " " + i.en + " " + i.short, q) &&
        (!buy ||
          i.offers.some(
            (o) =>
              (p.ll[o.trader] || 0) >= o.minTraderLevel &&
              (!o.taskUnlock || p.status[o.taskUnlock] === "complete"),
          )),
    )
    .sort((a, b) => (b.ammo![sort] - a.ammo![sort]) * (descending ? 1 : -1));
  return (
    <div className="panel ammo-panel">
      <div className="row wrap ammo-controls">
        <SearchBox q={q} setQ={setQ} placeholder="弾薬名で検索" />
        <select
          aria-label="口径"
          value={caliber}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">全口径</option>
          {[...new Set(ammo.map((i) => i.ammo!.caliber))].sort().map((k) => (
            <option key={k} value={k}>
              {k?.replace("Caliber", "")}
            </option>
          ))}
        </select>
        <select
          aria-label="対応武器"
          value={weapon}
          onChange={(e) => setWeapon(e.target.value)}
        >
          <option value="">全武器</option>
          {weapons.map((i) => (
            <option key={i.id} value={i.id}>
              {i.short}
            </option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={buy} onChange={() => only(!buy)} />{" "}
          購入条件を満たす
        </label>
        {(caliber || q || buy || weapon) && (
          <button
            className="clear-query"
            onClick={reset}
            aria-label="検索と絞り込みをリセット"
          >
            <X size={17} />
          </button>
        )}
      </div>
      <p className="hint">
        最大4種類を比較できます。列名で並べ替え。購入可否は設定のLLと完了タスクから推定します。
      </p>
      {!!compare.length && (
        <div className="comparison">
          <div className="between">
            <h2>
              アーマー別の目安 <small>{compare.length} / 4</small>
            </h2>
            <button onClick={() => select([])}>比較解除</button>
          </div>
          <div className="armor-grid armor-heading">
            <span>弾薬</span>
            <span>貫通</span>
            <span>威力</span>
            {armor.map((n) => (
              <span key={n}>C{n}</span>
            ))}
          </div>
          {compare.map((id) => {
            const i = c.items[id],
              a = i.ammo!;
            return (
              <div className="armor-grid" key={id}>
                <button
                  className="link"
                  title={i.name}
                  onClick={() => inspect(i.id)}
                >
                  {i.short}
                </button>
                <b>{a.penetrationPower}</b>
                <b>
                  {a.damage}
                  {a.projectileCount > 1 && "×" + a.projectileCount}
                </b>
                {armor.map((n) => (
                  <span
                    key={n}
                    className={
                      "pill " +
                      (a.penetrationPower >= n * 10
                        ? "available"
                        : a.penetrationPower >= n * 10 - 5
                          ? "check"
                          : "locked")
                    }
                  >
                    {a.penetrationPower >= n * 10
                      ? "○"
                      : a.penetrationPower >= n * 10 - 5
                        ? "△"
                        : "–"}
                  </span>
                ))}
                <button
                  className="remove-compare"
                  onClick={() => select(compare.filter((x) => x !== id))}
                  aria-label={i.short + " を比較から外す"}
                >
                  <X size={15} />
                </button>
              </div>
            );
          })}
          <p className="hint">
            ○ 貫通値がクラス×10以上　△ 不足が5以内　–
            それ未満。実際の貫通確率とは異なります。
          </p>
        </div>
      )}
      {!rows.length ? (
        <EmptyResults reset={reset} />
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>弾薬 ({rows.length})</th>
                {(
                  [
                    ["penetrationPower", "貫通"],
                    ["damage", "威力"],
                    ["initialSpeed", "初速"],
                  ] as const
                ).map(([key, title]) => (
                  <th
                    key={key}
                    aria-sort={
                      key === sort
                        ? descending
                          ? "descending"
                          : "ascending"
                        : "none"
                    }
                  >
                    <button
                      className="link"
                      onClick={() => {
                        reverse(key === sort ? !descending : true);
                        order(key);
                      }}
                    >
                      {title}
                      {key !== sort ? (
                        <ArrowUpDown size={14} />
                      ) : descending ? (
                        <ArrowDown size={14} />
                      ) : (
                        <ArrowUp size={14} />
                      )}
                    </button>
                  </th>
                ))}
                <th>反動</th>
                <th>フリマ平均</th>
                <th>購入条件</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => {
                const a = i.ammo!;
                return (
                  <tr
                    key={i.id}
                    className={compare.includes(i.id) ? "compared" : ""}
                  >
                    <td>
                      <label>
                        <input
                          type="checkbox"
                          disabled={
                            compare.length >= 4 && !compare.includes(i.id)
                          }
                          aria-label={i.short + " を比較"}
                          checked={compare.includes(i.id)}
                          onChange={() =>
                            select(
                              compare.includes(i.id)
                                ? compare.filter((x) => x !== i.id)
                                : [...compare, i.id],
                            )
                          }
                        />
                      </label>{" "}
                      <button className="link" onClick={() => inspect(i.id)}>
                        {i.short}
                      </button>
                      <small>{a.caliber?.replace("Caliber", "")}</small>
                    </td>
                    <td className="gold">
                      <b>{a.penetrationPower}</b>
                      <progress
                        value={a.penetrationPower}
                        max={100}
                        aria-label={i.short + " の貫通"}
                      />
                    </td>
                    <td>
                      {a.damage}
                      {a.projectileCount > 1 && " × " + a.projectileCount}
                      <progress
                        value={a.damage}
                        max={Math.max(a.damage, 160)}
                        aria-label={i.short + " の威力"}
                      />
                    </td>
                    <td>{a.initialSpeed} m/s</td>
                    <td>{a.recoilModifier}</td>
                    <td>{i.price ? num(i.price) + " ₽" : "—"}</td>
                    <td>
                      {!i.offers.length && "—"}
                      {i.offers.map((o, j) => (
                        <div key={j}>
                          {c.traders[o.trader]} LL{o.minTraderLevel} · {o.price}{" "}
                          {o.currency}{" "}
                          {o.taskUnlock && (
                            <button
                              className="link"
                              onClick={() => openTask(o.taskUnlock!)}
                            >
                              {c.tasks.find((t) => t.id === o.taskUnlock)
                                ?.name || "解放条件"}
                            </button>
                          )}
                        </div>
                      ))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
export function Items({ keysOnly }: { keysOnly: boolean }) {
  const { c, p, inspect } = useStore();
  const [q, setQ] = useState(""),
    [filter, change] = useState(keysOnly ? "すべての鍵" : "必要品"),
    [limit, more] = useState(80);
  const needs = useMemo(() => {
    const needs = new Map<string, string[]>();
    for (const t of c.tasks.filter((t) => p.status[t.id] === "active")) {
      const note = (id: string, txt: string) =>
        needs.set(id, [...new Set([...(needs.get(id) || []), txt])]);
      for (const o of visibleGoals(t, p)) {
        if (o.optional) continue;
        if (keysOnly)
          for (const { ids, kind } of goalKeys(o)) {
            for (const id of ids)
              if (!haveKey(p, ids) || p.keys.includes(id))
                note(
                  id,
                  t.name +
                    " · " +
                    kind +
                    (ids.length > 1
                      ? kind === "納品" && o.count > 1
                        ? "（候補）"
                        : "（いずれか1本）"
                      : "") +
                    (kind === "納品" ? " × " + remaining(p, t, o) : "") +
                    (o.fir ? " · FIR" : ""),
                );
          }
        if (!keysOnly)
          for (const id of o.items.filter((id) => !c.items[id]?.key))
            note(
              id,
              t.name +
                (o.fir ? " · FIR" : "") +
                " × " +
                remaining(p, t, o) +
                (o.items.length > 1 ? "（候補）" : ""),
            );
      }
    }
    return needs;
  }, [c, p, keysOnly]);
  const rows =
    filter === "入手リスト"
      ? []
      : Object.values(c.items).filter(
          (i) =>
            !!i.key === keysOnly &&
            (filter === "すべて" ||
              filter === "すべての鍵" ||
              (filter === "必要品" && needs.has(i.id)) ||
              (filter === "所持鍵" && p.keys.includes(i.id))) &&
            contains(
              [i.en, i.short, i.name, ...(needs.get(i.id) || [])].join(" "),
              q,
            ),
        );
  return (
    <div className="panel item-panel">
      <div className="item-controls" ref={toolbarSize}>
        <SearchBox
          q={q}
          setQ={setQ}
          placeholder={
            filter === "入手リスト"
              ? "鍵・マップ・タスク名…"
              : keysOnly
                ? "鍵の名前・番号・タスク名…"
                : "アイテム名・タスク名…"
          }
        />
        <div className="tabs">
          {(keysOnly
            ? ["すべての鍵", "所持鍵", "入手リスト"]
            : ["必要品", "すべて"]
          ).map((k) => (
            <button
              aria-pressed={filter === k}
              onClick={() => {
                change(k);
                more(80);
                window.scrollTo(0, 0);
              }}
              key={k}
            >
              {k}
            </button>
          ))}
        </div>
      </div>
      {filter === "入手リスト" ? (
        <KeyShopping query={q} />
      ) : (
        <>
          <div className="item-count row wrap">
            <b>{rows.length} 件</b>
            {keysOnly ? (
              <>
                <span>
                  <KeyRound size={15} />
                  所持鍵 {p.keys.length} 種類
                </span>
                <small>
                  所持の変更は出撃候補に反映されます。不足する鍵は入手リストで確認できます。
                </small>
              </>
            ) : (
              <small>
                {filter === "必要品"
                  ? "進行中のタスクで必要なアイテムです。"
                  : "名前を押すと価格や関連タスクを確認できます。"}
              </small>
            )}
          </div>
          {!rows.length &&
            (!q && filter === "必要品" ? (
              <div className="empty">
                <Box size={26} />
                <p>進行中の目標に必要なアイテムはありません。</p>
                <button onClick={() => change("すべて")}>
                  すべてのアイテムを見る
                </button>
              </div>
            ) : (
              <EmptyResults
                reset={() => {
                  setQ("");
                  change(keysOnly ? "すべての鍵" : "すべて");
                }}
              />
            ))}
          <div className="item-grid">
            {rows.slice(0, limit).map((i) => (
              <div className="line between" key={i.id}>
                <div className="item-kind">
                  {i.key ? <KeyRound size={18} /> : <Box size={18} />}
                </div>
                <div className="grow">
                  <button className="link" onClick={() => inspect(i.id)}>
                    {i.name}
                  </button>
                  {i.en !== i.name && <small>{i.en}</small>}
                  {needs.get(i.id)?.map((txt) => (
                    <small key={txt} className="required-by">
                      {txt}
                    </small>
                  ))}
                </div>
                {i.key && <KeyCheck id={i.id} />}
              </div>
            ))}
          </div>
          {limit < rows.length && (
            <button className="load-more" onClick={() => more(limit + 80)}>
              さらに表示 <ChevronDown size={16} />
            </button>
          )}
        </>
      )}
    </div>
  );
}
export function ItemPanel({ id }: { id: string }) {
  const { c, go, inspect, openTask, setWeapon } = useStore();
  const item = c.items[id],
    related = c.tasks.filter(
      (t) =>
        !t.story &&
        t.objectives.some(
          (o) =>
            o.items.includes(id) ||
            o.weapons.includes(id) ||
            goalKeys(o).some((g) => g.ids.includes(id)),
        ),
    );
  return (
    <>
      <p>
        {item.en}　{item.price ? num(item.price) + " ₽（24h平均）" : ""}
      </p>
      <div className="row wrap">
        {item.key && <KeyCheck id={id} />}
        {item.wiki && (
          <button onClick={() => external(item.wiki)}>英語 Wiki</button>
        )}
        {item.allowed && (
          <button
            onClick={() => {
              inspect("");
              setWeapon(id);
              go("弾薬");
            }}
          >
            対応弾薬
          </button>
        )}
      </div>
      {item.ammo && (
        <>
          <div className="ammo-facts">
            <span>
              貫通 <b>{item.ammo.penetrationPower}</b>
            </span>
            <span>
              威力{" "}
              <b>
                {item.ammo.damage}
                {item.ammo.projectileCount > 1 &&
                  " × " + item.ammo.projectileCount}
              </b>
            </span>
            <span>
              初速 <b>{item.ammo.initialSpeed} m/s</b>
            </span>
            <span>
              反動 <b>{item.ammo.recoilModifier}</b>
            </span>
          </div>
          {!!item.offers.length && (
            <>
              <h3>購入条件</h3>
              {item.offers.map((o, j) => (
                <p key={j}>
                  {c.traders[o.trader]} LL{o.minTraderLevel} · {o.price}{" "}
                  {o.currency}{" "}
                  {o.taskUnlock && (
                    <button
                      className="link"
                      onClick={() => {
                        inspect("");
                        openTask(o.taskUnlock!);
                      }}
                    >
                      {c.tasks.find((t) => t.id === o.taskUnlock)?.name ||
                        "解放条件"}
                    </button>
                  )}
                </p>
              ))}
            </>
          )}
          <h3>対応武器</h3>
          <p>
            {Object.values(c.items)
              .filter((i) => i.allowed?.includes(id))
              .map((i) => i.short)
              .join(" / ") || "データなし"}
          </p>
        </>
      )}
      {!!related.length && <h3>関連タスク</h3>}
      {related.map((t) => (
        <div className="line" key={t.id}>
          <button
            className="link"
            onClick={() => {
              inspect("");
              openTask(t.id);
            }}
          >
            {t.name}
          </button>
          {t.objectives
            .filter((o) => o.items.includes(id))
            .map((o) => (
              <small key={o.id}>
                {o.text} × {o.count} {o.fir ? "FIR" : ""}
              </small>
            ))}
        </div>
      ))}
    </>
  );
}
