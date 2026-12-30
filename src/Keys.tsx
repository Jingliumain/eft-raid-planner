import { useState } from "react";
import { Check, KeyRound, CircleHelp } from "lucide-react";
import {
  type Objective,
  goalKeys,
  keyAccess,
  keyShopping,
  missingKeys,
  remaining,
} from "./model";
import { matchesQuery } from "./search";
import { useStore } from "./store";

const labels = {
  ready: "鍵OK",
  conditional: "場所次第",
  partial: "一部可",
  blocked: "鍵待ち",
};
export function AccessBadge({
  access,
}: {
  access: ReturnType<typeof keyAccess>;
}) {
  return (
    <span className={"access-badge access-" + access}>{labels[access]}</span>
  );
}

export function KeyCheck({
  id,
  chip = false,
  keepMap = false,
}: {
  id: string;
  chip?: boolean;
  keepMap?: boolean;
}) {
  const { p, c, set, plan } = useStore();
  const item = c.items[id],
    held = p.keys.includes(id);
  const toggle = () =>
    set({
      keys: held ? p.keys.filter((k) => k !== id) : [...p.keys, id],
      // A change in the ranking must not switch the map under the user.
      ...(keepMap ? { map: plan.map.id } : {}),
    });
  if (chip)
    return (
      <button
        type="button"
        className="key-chip"
        aria-pressed={held}
        aria-label={
          (item?.short || item?.name || id) +
          " · " +
          (held ? "所持" : "未所持") +
          "　" +
          (item?.en || id)
        }
        title={(item?.name || id) + " · クリックで所持を変更"}
        onClick={toggle}
      >
        {held ? <Check size={13} /> : <KeyRound size={13} />}
        {item?.short || item?.name || id} · {held ? "所持" : "未所持"}
      </button>
    );
  return (
    <label className="check">
      <input
        type="checkbox"
        aria-label={(item?.name || id) + " を所持"}
        checked={held}
        onChange={toggle}
      />
      所持
    </label>
  );
}

export function GoalKeys({ goal, map }: { goal: Objective; map?: string }) {
  const { c } = useStore();
  const hint = goal.keyHint;
  return (
    <>
      {goalKeys(goal, map).map(({ ids, kind }) => (
        <div className="key-options" key={kind + ids.join("/")}>
          <small
            className={kind === "場所次第" ? "access-conditional" : undefined}
          >
            {kind}
            {ids.length > 1 &&
              (kind === "納品" && goal.count > 1
                ? " · 候補から合計" + goal.count + "本"
                : " · いずれか1本")}
          </small>
          {ids.map((id) => (
            <KeyCheck chip keepMap={!!map} key={id} id={id} />
          ))}
          {kind === "場所次第" && (
            <>
              {!map && <small>{c.items[ids[0]]?.en}</small>}
              <small className="key-condition">{goal.keyCondition}</small>
            </>
          )}
        </div>
      ))}
      {hint && (
        <small className="key-hint">
          参考　{hint.ids.map((id) => c.items[id]?.short || id).join(" / ")} ·{" "}
          {hint.why}
        </small>
      )}
    </>
  );
}

type Missing = ReturnType<typeof missingKeys>;
function ShoppingRows({
  groups,
  keepMap = false,
}: {
  groups: Missing;
  keepMap?: boolean;
}) {
  const { c, p } = useStore();
  return (
    <div className="shopping-rows">
      {groups.map(({ ids, uses }) => (
        <div className="shopping-row" key={ids.join("+")}>
          <div>
            {ids.length > 1 && (
              <small className="gold">
                {uses.some((u) => u.kind === "納品" && u.goal.count > 1)
                  ? "この中から必要数"
                  : "このうち1本"}
              </small>
            )}
            {ids.map((id) => (
              <div className="row" key={id}>
                <KeyCheck id={id} keepMap={keepMap} />
                <div className="grow">
                  <b>{c.items[id]?.short || id}</b>
                  <small>{c.items[id]?.name}</small>
                </div>
              </div>
            ))}
          </div>
          <div>
            {uses.map(({ task, goal, kind }) => {
              const maps = c.maps.filter((m) => goal.maps.includes(m.id));
              const count = remaining(p, task, goal);
              return (
                <div key={task.id + kind}>
                  {task.name}
                  <small>
                    {kind === "場所次第"
                      ? (p.status[task.id] === "active"
                          ? "進行中"
                          : "今後の候補") + " · 場所次第"
                      : kind}
                    {(kind === "設置" || kind === "納品") &&
                      count > 1 &&
                      " × " + count}
                    {goal.fir && " · FIR"}
                    {maps.length > 0 &&
                      " · " + maps.map((m) => m.name).join(" / ")}
                  </small>
                  {goal.keyCondition && <small>{goal.keyCondition}</small>}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function KeyOverview() {
  const { plan, p, set, go } = useStore();
  const [explained, explain] = useState(false);
  const { ready, conditional, partial, candidates, map } = plan;
  const total = candidates.length,
    blocked = total - ready.length - conditional - partial;
  if (!total) return null;
  const groups = missingKeys(candidates, p, map.id);
  const bySpawn = missingKeys(candidates, p, map.id, "conditional");
  const filtered = p.rank === "所持鍵のみ";
  return (
    <section className="key-overview" aria-label="所持鍵で進められるタスク">
      <div className="between wrap">
        <div className="key-status" aria-live="polite">
          <div className="row wrap">
            <b>
              <KeyRound size={16} /> 所持鍵で進行可{" "}
              <strong>{ready.length}</strong> / {total} 件
            </b>
            {conditional > 0 && (
              <span className="access-conditional">場所次第 {conditional}</span>
            )}
            {!!partial && (
              <span className="access-partial">一部可 {partial}</span>
            )}
            {!!blocked && (
              <span className="access-blocked">鍵待ち {blocked}</span>
            )}
            <button
              className="link subtle explain-keys"
              aria-label="鍵の判定について"
              aria-expanded={explained}
              onClick={() => explain(!explained)}
            >
              <CircleHelp size={16} />
            </button>
          </div>
          <div className="access-bar" aria-hidden="true">
            <i className="access-ready" style={{ flex: ready.length }} />
            <i className="access-conditional" style={{ flex: conditional }} />
            <i className="access-partial" style={{ flex: partial }} />
            <i className="access-blocked" style={{ flex: blocked }} />
          </div>
        </div>
        <div className="row wrap key-actions">
          {!filtered && ready.length > 0 && ready.length < total && (
            <button
              onClick={() =>
                set(
                  { map: map.id, chosen: ready.map((e) => e.task.id) },
                  "鍵OKの" + ready.length + "件を選択しました",
                )
              }
            >
              鍵OKの{ready.length}件を選択
            </button>
          )}
          {(filtered || p.chosen) && (
            <button
              onClick={() =>
                set({
                  map: map.id,
                  chosen: null,
                  rank: filtered ? "同時進行" : p.rank,
                })
              }
            >
              全件を選択
            </button>
          )}
          <button onClick={() => go("アイテム・鍵", "鍵")}>鍵を管理</button>
        </div>
      </div>
      {explained && (
        <small>
          選択前の全件が対象です。進行可には鍵不要も含みます。一部可は、鍵が足りなくても別の目標を進められるタスクです。
          {conditional > 0 &&
            "「場所次第」は回収品が施錠された部屋に出た場合に鍵が必要です。"}
        </small>
      )}
      {groups.length > 0 && (
        <details className="missing-keys" key={map.id}>
          <summary>
            入手する鍵　{groups.length}件　
            <span>
              <KeyNames groups={groups} />
            </span>
          </summary>
          <ShoppingRows groups={groups} keepMap />
        </details>
      )}
      {bySpawn.length > 0 && (
        <details className="missing-keys" key={map.id + "-spawn"}>
          <summary>
            出現場所によって必要な鍵　{bySpawn.length}件
            <span>
              <KeyNames groups={bySpawn} />
            </span>
          </summary>
          <ShoppingRows groups={bySpawn} keepMap />
        </details>
      )}
    </section>
  );
}

function KeyNames({ groups }: { groups: Missing }) {
  const { c } = useStore();
  return (
    <>
      {groups
        .map((g) =>
          g.ids.map((id) => c.items[id]?.short || id).join(" または "),
        )
        .join("、")}
    </>
  );
}

export function KeyShopping({ query }: { query: string }) {
  const { c, p } = useStore();
  const filter = (list: Missing) =>
    list.filter(({ ids, uses }) => {
      const text = [
        ...ids.flatMap((id) => [
          c.items[id]?.name,
          c.items[id]?.short,
          c.items[id]?.en,
        ]),
        ...uses.flatMap(({ task, goal }) => [
          task.name,
          task.en,
          ...c.maps.filter((m) => goal.maps.includes(m.id)).map((m) => m.name),
        ]),
      ].join(" ");
      return matchesQuery(text, query);
    });
  const shopping = keyShopping(c, p),
    active = filter(shopping.active),
    conditional = filter(shopping.conditional),
    future = filter(shopping.future);
  return (
    <div className="key-shopping">
      <p className="hint">
        未所持の鍵を用途別に確認できます。所持を記録するとリストから消えます。納品用は出撃の判定から外しています。FIR・必要数と使用回数は別に確認してください。
      </p>
      <h2>進行中　{active.length}件</h2>
      {active.length ? (
        <ShoppingRows groups={active} />
      ) : (
        <p>該当する未所持の必須鍵はありません。</p>
      )}
      {conditional.length > 0 && (
        <>
          <h2>出現場所によって必要な鍵　{conditional.length}件</h2>
          <ShoppingRows groups={conditional} />
        </>
      )}
      <details>
        <summary>今後の候補　{future.length}件</summary>
        <p className="hint">
          未受注のタスクとストーリーの先の目標を含みます。進め方によって不要になる鍵もあります。
        </p>
        <ShoppingRows groups={future} />
      </details>
    </div>
  );
}
