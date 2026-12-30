import { Backpack, PackageOpen, ListChecks, RotateCcw } from "lucide-react";
import { splitSupplies, type pack, type SupplySection } from "./model";
import { useStore } from "./store";

type Goods = ReturnType<typeof pack>["goods"];
const lists = {
  bring: {
    title: "持っていくアイテム",
    icon: Backpack,
    hint: "タスク指定品のみ。「/」はいずれか1つ、「+」は同時に装備します。",
    empty: "持ち込み品の指定はありません。",
  },
  collect: {
    title: "現地で回収するアイテム",
    icon: PackageOpen,
    hint: "チェックはレイド中のメモです。進捗は「レイド結果を記録」で反映します。",
    empty: "現地で回収する指定品はありません。",
  },
  conditions: {
    title: "時間・装備の制限",
    icon: ListChecks,
    hint: "",
    empty: "",
  },
};

export function RaidSupplies({
  goods,
  guns,
}: {
  goods: Goods;
  guns?: string[];
}) {
  const { c } = useStore();
  const { bring, collect, conditions } = splitSupplies(goods);
  const byShortName = new Map<string, string | null>();
  for (const [, supply] of goods) {
    for (const id of supply.ids) {
      const short = c.items[id]?.short;
      if (!short) continue;
      const other = byShortName.get(short);
      byShortName.set(short, other === undefined || other === id ? id : null);
    }
  }
  const name = (id: string) => {
    const item = c.items[id];
    if (!item) return id;
    return byShortName.get(item.short) === null
      ? item.name
      : item.short || item.name;
  };
  return (
    <div className="raid-supplies">
      <Checklist section="bring" goods={bring} name={name} guns={guns} />
      <div className="field-supplies">
        <Checklist section="collect" goods={collect} name={name} />
        {conditions.length > 0 && (
          <Checklist section="conditions" goods={conditions} name={name} />
        )}
      </div>
    </div>
  );
}

function Checklist({
  section,
  goods,
  name,
  guns,
}: {
  section: SupplySection;
  goods: Goods;
  name: (id: string) => string;
  guns?: string[];
}) {
  const { p, c, plan, set, go, setWeapon } = useStore();
  const { title, icon: Icon, hint, empty } = lists[section];
  const keys = new Set(goods.map(([key]) => plan.map.id + key));
  const done = p.packed.filter((k) => keys.has(k)).length;
  return (
    <section
      id={section}
      className={"panel raid-list " + section}
      aria-label={title}
    >
      <div className="between list-heading">
        <h2>
          <Icon aria-hidden="true" />
          {title}
        </h2>
        {goods.length > 0 && (
          <div className="row">
            <output
              className="list-count"
              aria-label={goods.length + "項目中" + done + "項目をチェック済み"}
            >
              {done} / {goods.length}
            </output>
            <button
              type="button"
              title={title + "のチェックをリセット"}
              aria-label={title + "のチェックをリセット"}
              disabled={!done}
              onClick={() =>
                set(
                  { packed: p.packed.filter((k) => !keys.has(k)) },
                  title + "のチェックを解除しました",
                )
              }
            >
              <RotateCcw size={14} />
              <span>リセット</span>
            </button>
          </div>
        )}
      </div>
      {!goods.length ? (
        <p className="hint">{empty}</p>
      ) : (
        hint && <p className="hint">{hint}</p>
      )}
      {goods.map(([key, v]) => {
        const isKey =
          v.kind === "鍵" ||
          (v.kind === "持込" &&
            v.ids.length > 0 &&
            v.ids.every((id) => c.items[id]?.key));
        const held = isKey ? v.ids.filter((id) => p.keys.includes(id)) : [];
        const display =
          v.kind === "着用"
            ? v.text
                ?.split("|")
                .map((a) => a.split("+").map(name).join(" + "))
                .join(" / ")
            : v.text || (held.length ? held : v.ids).map(name).join(" / ");
        const k = plan.map.id + key;
        const checked = p.packed.includes(k);
        return (
          <div className="goal" key={k}>
            <label className="row">
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
                  set({
                    packed: checked
                      ? p.packed.filter((a) => a !== k)
                      : [...p.packed, k],
                  })
                }
              />
              <span className="grow">
                <small>
                  {v.kind === "現地 FIR" ? (
                    <b className="fir">FIR</b>
                  ) : (
                    v.kind !== "現地回収" && v.kind + "　"
                  )}
                  {v.source.join(" · ")}
                  {isKey && (held.length ? " · 所持" : " · 未所持")}
                </small>
                <span
                  className={
                    (display || "").length > 85 ? "clamp" : "supply-name"
                  }
                >
                  {display}
                </span>
              </span>
              {v.n > 1 && <b>× {v.n}</b>}
            </label>
            {(display || "").length > 85 && (
              <details>
                <summary>条件を全て表示</summary>
                <p>{display}</p>
              </details>
            )}
            {v.kind === "武器" && (
              <select
                aria-label="武器別の弾薬"
                value=""
                onChange={(e) => {
                  setWeapon(e.target.value);
                  go("弾薬");
                }}
              >
                <option value="">対応する弾を見る…</option>
                {v.ids.map((id) => (
                  <option value={id} key={id}>
                    {name(id)}
                  </option>
                ))}
              </select>
            )}
          </div>
        );
      })}
      {guns && guns.length > 0 && (
        <p className="hint">共通武器候補　{guns.map(name).join(" / ")}</p>
      )}
    </section>
  );
}
