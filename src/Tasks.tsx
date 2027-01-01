import { useMemo, useState, useRef, useLayoutEffect } from "react";
import {
  ChevronRight,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  ExternalLink,
  Pin,
  X,
  SlidersHorizontal,
  MapPin,
  Map as MapIcon,
  Backpack,
  Check,
  Plus,
  ListChecks,
  BookOpen,
} from "lucide-react";
import {
  labels,
  gate,
  dialogueReason,
  needsDialogue,
  orderTasks,
  ancestors,
  mark,
  remaining,
  taskSortLabels,
  defaultTaskOrder,
  visibleGoals,
  uid,
  taskLocation,
  type Task,
  type State,
  type TaskOrder,
} from "./model";
import { external } from "./data";
import { GoalKeys } from "./Keys";
import { ref as refId, unlocksRef } from "./ref";
import { winterNews } from "./season";
import { useStore, noFilters, type TaskFilters, type Plan } from "./store";
import { bulkSize, num, SearchBox, toolbarSize } from "./ui";
import { guidingStage, guidingKeywords } from "./guidingHand";
import { jaeger } from "./failedRetreat";
import { matchesQuery } from "./search";

const statusOptions = Object.keys(labels) as (keyof typeof labels)[];

// Use the same level, mode, story and key filters as the planner. Choosing
// an excluded task explicitly adds just that task back to a manual selection.
function TaskRoute({ t, compact = false }: { t: Task; compact?: boolean }) {
  const { p, ranked, plan, set, go, entries } = useStore();
  const choices = ranked.filter((r) =>
    r.entries.some((e) => e.task.id === t.id),
  );
  const [area, pick] = useState("");
  const match = (r: Plan) => r === plan;
  const chosen =
    choices.find((r) => r.map.id === area) || choices.find(match) || choices[0];
  if (!chosen) return null;
  const entry = chosen.entries.find((e) => e.task.id === t.id)!;
  const point = entry.goals.find((o) =>
    o.points.some(
      (a) =>
        a.map === chosen.map.id && Number.isFinite(a.x) && Number.isFinite(a.z),
    ),
  );
  const included = chosen === plan && entries.some((e) => e.task.id === t.id);
  const jump = (map: boolean) => {
    if (!included) {
      set(
        {
          map: chosen.map.id,
          chosen:
            chosen === plan && p.chosen
              ? [...p.chosen, t.id]
              : entry.access === "ready"
                ? null
                : [...chosen.ready.map((e) => e.task.id), t.id],
        },
        chosen === plan
          ? t.name + " を出撃対象に追加しました"
          : chosen.map.name + " に出撃先を変更しました",
      );
    }
    if (map) go("マップ", { taskId: t.id, goalId: point?.id });
    else go("出撃プラン");
  };
  const label =
    (included
      ? ""
      : chosen === plan
        ? "出撃対象に加えて"
        : "出撃先を変更して") +
    chosen.map.name +
    (point ? " の地点を見る" : " のプランを見る");
  if (compact)
    return (
      <button
        className="task-jump"
        onClick={() => jump(!!point)}
        aria-label={t.name + " · " + label}
        title={label}
      >
        {point ? <MapPin size={17} /> : <Backpack size={17} />}
      </button>
    );
  return (
    <div className="detail-trip row wrap">
      {choices.length > 1 ? (
        <select
          aria-label="このタスクの出撃先"
          value={chosen.map.id}
          onChange={(e) => pick(e.target.value)}
        >
          {choices.map((r) => (
            <option value={r.map.id} key={r.map.id}>
              {r.map.name}
            </option>
          ))}
        </select>
      ) : (
        <b>{chosen.map.name}</b>
      )}
      <button onClick={() => jump(false)}>
        <Backpack size={16} />
        出撃プラン
      </button>
      {point && (
        <button className="primary" onClick={() => jump(true)}>
          <MapIcon size={16} />
          地点を見る
        </button>
      )}
      {!included && (
        <small>
          {chosen === plan
            ? "開くとこのタスクを出撃対象に追加します。"
            : "開くと出撃先を変更し、出撃対象と持ち物チェックをリセットします。"}
        </small>
      )}
    </div>
  );
}

export function TaskRow({
  t,
  check,
  location,
  activate,
}: {
  activate?: (ids: string[]) => void;
  t: Task;
  check?: React.ReactNode;
  location?: string;
}) {
  const { p, c, openTask, set } = useStore();
  const { state, reasons } = gate(t, p, c);
  const maps = [...new Set(t.objectives.flatMap((o) => o.maps))]
    .map((id) => c.maps.find((m) => m.id === id)?.name)
    .filter(Boolean);
  const trader = c.traders[t.trader] || "ストーリー";
  const place =
    location ||
    maps.slice(0, 3).join(" / ") + (maps.length > 3 ? " …" : "") ||
    taskLocation(t, c.maps);
  const stage = guidingStage(t);
  const loyalty =
    !t.min &&
    t.traderReq.find(
      (r) =>
        r.trader === t.trader &&
        r.requirementType === "level" &&
        r.compareMethod === ">=",
    );
  const goals = t.objectives.filter((o) => !o.optional);
  const done = goals.filter((o) => !remaining(p, t, o)).length;
  const next = goals.find((o) => remaining(p, t, o));
  const action = state === "active" ? "complete" : "active";
  return (
    <div
      className={"taskrow" + (check ? " catalog-row" : "")}
      data-status={state}
    >
      {check}
      <button
        className="taskname"
        title={t.name + " の詳細"}
        onClick={() => openTask(t.id)}
      >
        <span className="task-title">
          <b>{t.name}</b>
          {unlocksRef(t) && <small className="tag">Ref解放</small>}
          {(stage || t.announced) && (
            <small className="tag">
              {[stage, t.announced && "先行登録"].filter(Boolean).join(" · ")}
            </small>
          )}
          {t.kappa && <small className="tag">Kappa</small>}
          {state === "check" && reasons.includes(dialogueReason) && (
            <small className="tag">会話を確認</small>
          )}
        </span>
        <span className="task-meta">
          {trader}
          <small>
            {loyalty ? "LL" + loyalty.value : "Lv." + (t.min || "—")}
          </small>
        </span>
        <span
          className={"place" + (location ? " task-location" : "")}
          title={maps.join(" / ")}
        >
          {place}
        </span>
        {check && (
          <span className="task-progress">
            {state === "active" && !!goals.length ? (
              <span title={next?.text || "必須目標を達成"}>
                <progress
                  value={done}
                  max={goals.length}
                  aria-label="必須目標"
                />
                {done}/{goals.length}
              </span>
            ) : state === "complete" ? (
              <Check size={16} />
            ) : t.xp ? (
              num(t.xp) + " XP"
            ) : (
              "—"
            )}
          </span>
        )}
      </button>
      <span className={"pill " + state} title={reasons.join(" / ")}>
        {labels[state]}
      </span>
      {check && state === "active" && <TaskRoute t={t} compact />}
      {state !== "complete" && (
        <button
          className="change-state"
          onClick={() =>
            action === "active" && activate
              ? activate([t.id])
              : set(
                  mark(p, t.id, action),
                  t.name + " を" + labels[action] + "にしました",
                )
          }
        >
          {state === "active" ? (
            <>
              <Check size={15} />
              完了
            </>
          ) : (
            <>
              <Plus size={15} />
              進行中に
            </>
          )}
        </button>
      )}
      <button
        className="row-detail"
        aria-label={t.name + " の詳細"}
        onClick={() => openTask(t.id)}
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

export function Tasks({
  filters,
  setFilters,
  order,
  onOrder,
  forPlan,
}: {
  forPlan: boolean;
  filters: TaskFilters;
  setFilters: (next: TaskFilters) => void;
  order: TaskOrder;
  onOrder: (value: TaskOrder) => void;
}) {
  const { p, c, set, openTask, plan, entries, go } = useStore();
  const { q, trader, map, kappa, state: filter } = filters;
  const [expanded, expand] = useState(false);
  const [showStates, showAllStates] = useState(false);
  const tabs = useRef<HTMLDivElement>(null);
  // Keep the current filter visible on return from the map or a home shortcut.
  useLayoutEffect(() => {
    const box = tabs.current;
    const tab = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!box || !tab || showStates) return;
    const show = () => {
      const parent = box.getBoundingClientRect(),
        active = tab.getBoundingClientRect();
      if (active.left < parent.left || active.right > parent.right)
        box.scrollLeft +=
          active.left - parent.left - (parent.width - active.width) / 2;
    };
    show();
    const observer = new ResizeObserver(show);
    observer.observe(box);
    return () => observer.disconnect();
  }, [filter, showStates]);
  const [checked, pick] = useState<string[]>([]);
  const [limit, more] = useState(60);
  const unlock = c.tasks.find(unlocksRef);
  const unlockTasks = useMemo(
    () => c.tasks.filter((t) => guidingStage(t) === "新マップ解放"),
    [c],
  );
  const matches = useMemo(
    () =>
      c.tasks.filter(
        (t) =>
          !t.story &&
          matchesQuery(
            [
              t.name,
              t.en,
              c.traders[t.trader],
              guidingKeywords(t),
              t === unlock ? "Ref解放 Ref開放 レフ解放" : "",
              t.seasonal ? "シーズン" : "",
              t.id.startsWith("untar-") ? "UNTAR Control" : "",
              t.id === "untar-elements" ? "WINTER DROPS 2027" : "",
            ].join(" "),
            q,
          ),
      ),
    [q, c, unlock],
  );
  const { rows, counts, filtered } = useMemo(() => {
    const counts: Record<string, number> = {};
    const filtered = matches.filter((t) => {
      if (
        (kappa && !t.kappa) ||
        (trader && t.trader !== trader) ||
        (map && !t.objectives.some((o) => o.maps.includes(map)))
      )
        return false;
      const options = ["", gate(t, p, c).state];
      if (t.seasonal) options.push("seasonal");
      if (needsDialogue(t, p, c)) options.push("dialogue");
      for (const option of options) counts[option] = (counts[option] || 0) + 1;
      return options.includes(filter);
    });
    return { rows: orderTasks(filtered, c, p, order), counts, filtered };
  }, [matches, trader, map, kappa, filter, c, p, order]);
  const hidden = matches.length - filtered.length;
  const extra = Number(!!trader) + Number(!!map) + Number(kappa);
  const update = (next: Partial<TaskFilters>) => {
    setFilters({ ...filters, ...next });
    more(60);
    window.scrollTo(0, 0);
  };
  // The expanded controls unstick to leave room for results on small screens.
  function toggleTools(panel: "filters" | "states") {
    expand(panel === "filters" && !expanded);
    showAllStates(panel === "states" && !showStates);
    window.scrollTo(0, 0);
  }
  const clearFilters = () => update({ ...noFilters, q });
  const pre = ancestors(c.tasks, p, checked);
  const addToPlan = forPlan && map === plan.map.id;
  function activate(ids: string[]) {
    // reconcile() keeps only valid objectives on this map, including key-only mode.
    const next = ids.reduce((profile, id) => mark(profile, id, "active"), p);
    set(
      {
        ...next,
        map: plan.map.id,
        chosen: p.chosen ? [...new Set([...p.chosen, ...ids])] : null,
      },
      ids.length + "件を進行中にしました",
    );
  }
  function bulk(state: State, include: boolean) {
    if (addToPlan && state === "active") {
      activate(checked);
      pick([]);
      return;
    }
    let next = p;
    if (include) for (const id of pre) next = mark(next, id, "complete", 0);
    for (const id of checked) next = mark(next, id, state, 0);
    set(
      next,
      checked.length +
        (include ? pre.length : 0) +
        "件を" +
        labels[state] +
        "にしました",
    );
    pick([]);
  }
  const outside = checked.filter(
    (id) => !filtered.some((t) => t.id === id),
  ).length;
  const options: [string, string][] = [
    ["", "すべて"],
    ...statusOptions.map((s): [string, string] => [s, labels[s]]),
    ["dialogue", "会話を確認"],
  ];
  if (c.tasks.some((t) => t.seasonal))
    options.push(["seasonal", "シーズン限定"]);
  return (
    <div className="panel tasks-panel">
      {forPlan && (
        <div className="adding-tasks between wrap">
          <span>
            {addToPlan ? (
              <>
                <b>{plan.map.name}</b>{" "}
                {p.chosen === null
                  ? "のタスクを「進行中に」すると、鍵OKのものを今回の出撃にも追加します。"
                  : "で進められるタスクは「進行中に」で今回の出撃にも追加します。"}
              </>
            ) : (
              "別のマップでの登録は今回の出撃対象を変更しません。"
            )}
          </span>
          <button onClick={() => go("出撃プラン")}>
            <Backpack size={15} />
            プランに戻る · {entries.length}件
          </button>
        </div>
      )}
      <div className="tasks-controls" ref={toolbarSize}>
        <div className="filter-bar">
          <SearchBox
            q={q}
            setQ={(q) => update({ q })}
            placeholder="タスク名で検索"
          />
          <button
            className={"filter-toggle" + (extra ? " on" : "")}
            aria-expanded={expanded}
            onClick={() => toggleTools("filters")}
          >
            <SlidersHorizontal size={16} />
            絞り込み{extra ? " " + extra : ""}
          </button>
          <div className={"filter-options" + (expanded ? " expanded" : "")}>
            <select
              aria-label="トレーダー"
              value={trader}
              onChange={(e) => update({ trader: e.target.value })}
            >
              <option value="">全トレーダー</option>
              {Object.entries(c.traders).map(([id, name]) => (
                <option value={id} key={id}>
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label="マップ"
              value={map}
              onChange={(e) => update({ map: e.target.value })}
            >
              <option value="">全マップ</option>
              {c.maps.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
            <label className="check">
              <input
                type="checkbox"
                checked={kappa}
                onChange={() => update({ kappa: !kappa })}
              />
              Kappa
            </label>
            {!!entries.length && (
              <button
                className="focus-map"
                aria-pressed={map === plan.map.id}
                onClick={() =>
                  update({ map: map === plan.map.id ? "" : plan.map.id })
                }
              >
                <MapPin size={15} />
                {plan.map.name}
              </button>
            )}
          </div>
          {!!(extra || filter || q) && (
            <button
              className="clear-query"
              aria-label="検索と絞り込みをリセット"
              title="検索と絞り込みをリセット"
              onClick={() => update(noFilters)}
            >
              <X size={17} />
            </button>
          )}
        </div>
        <div className={"state-picker" + (showStates ? " expanded" : "")}>
          <div
            className="tabs"
            ref={tabs}
            id="task-states"
            role="group"
            aria-label="状態"
          >
            {options.map(([id, title]) => (
              <button
                key={id}
                aria-pressed={filter === id}
                onClick={() => {
                  showAllStates(false);
                  update({ state: id });
                }}
              >
                {title} <b>{counts[id] || 0}</b>
              </button>
            ))}
          </div>
          <button
            className="state-toggle"
            aria-expanded={showStates}
            aria-controls="task-states"
            aria-label={
              showStates ? "状態の一覧を閉じる" : "すべての状態を表示"
            }
            onClick={() => toggleTools("states")}
          >
            {showStates ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
          </button>
        </div>
      </div>
      <div
        className={"row wrap task-sort" + (expanded ? " expanded" : "")}
        role="group"
        aria-label="並べ替え"
      >
        <small>{filtered.length} 件</small>
        <button
          className={order.activeFirst ? "on" : ""}
          aria-pressed={order.activeFirst}
          onClick={() => onOrder({ ...order, activeFirst: !order.activeFirst })}
        >
          <Pin size={14} />
          進行中を先頭
        </button>
        {(Object.keys(taskSortLabels) as (keyof typeof taskSortLabels)[]).map(
          (by) => {
            const label = taskSortLabels[by];
            const selected = order.by === by;
            const desc = selected
              ? order.direction === "asc"
              : by === "location";
            return (
              <button
                key={by}
                className={selected ? "on" : ""}
                aria-pressed={selected}
                aria-label={
                  !selected
                    ? label + "で並べ替え"
                    : label + (order.direction === "desc" ? "の降順" : "の昇順")
                }
                title={label + (desc ? "の降順に変更" : "の昇順に変更")}
                onClick={() =>
                  onOrder({ ...order, by, direction: desc ? "desc" : "asc" })
                }
              >
                {label}
                {!selected ? (
                  <ArrowUpDown size={14} />
                ) : order.direction === "desc" ? (
                  <ChevronDown size={14} />
                ) : (
                  <ChevronUp size={14} />
                )}
              </button>
            );
          },
        )}
        {(order.by || !order.activeFirst) && (
          <button
            aria-label="標準の並び順に戻す"
            title="標準の並び順に戻す"
            onClick={() => onOrder(defaultTaskOrder)}
          >
            <X size={15} />
          </button>
        )}
      </div>
      {!!unlockTasks.length &&
        ((trader === jaeger && !q.trim()) ||
          (matches.length > 0 && matches.every(guidingStage))) && (
          <div className="hidden-matches row wrap">
            <span>
              <b>End of the Line</b>　解放タスク{" "}
              {unlockTasks.filter((t) => p.status[t.id] === "complete").length}{" "}
              / {unlockTasks.length} 完了
            </span>
            {filtered.length === unlockTasks.length &&
            filtered.every((t) => unlockTasks.includes(t)) ? (
              <span>Invitation 報告後は Tunnel map で直接出撃</span>
            ) : (
              <button
                onClick={() => update({ ...noFilters, q: "新マップ解放" })}
              >
                解放タスクを表示 <ChevronRight size={15} />
              </button>
            )}
          </div>
        )}
      {trader === refId && unlock && (
        <div className="hidden-matches row wrap">
          <span>Ref解放　Skierに完了報告して報酬を受け取ります。</span>
          <button onClick={() => openTask(unlock.id)}>
            {unlock.name} · {labels[gate(unlock, p, c).state]}
          </button>
        </div>
      )}
      {filter === "seasonal" && (
        <>
          <p className="hint">
            「先行登録」は配信前の暫定情報です。詳細で目標と出撃プランへの対応状況を確認できます。
          </p>
          <details>
            <summary>WINTER DROPS 2027 の解放条件</summary>
            <WinterInfo />
          </details>
        </>
      )}
      {hidden > 0 && (q.trim() || !filtered.length) ? (
        <div className="hidden-matches row wrap" role="status">
          <span>
            {matches.length === 1
              ? `${matches[0].name}（${labels[gate(matches[0], p, c).state]}）は現在の絞り込みで非表示です。`
              : `${q.trim() ? "検索に一致する" : ""}${hidden}件が絞り込みで非表示です。`}
          </span>
          <button onClick={clearFilters}>絞り込みを解除</button>
        </div>
      ) : (
        !matches.length && (
          <p className="hint" role="status">
            このモードに検索語と一致するタスクはありません。
          </p>
        )
      )}

      <div className="task-tip between wrap">
        <span className="mobile-tip">
          {filtered.length}件　チェックで一括登録
        </span>
        <small>
          チェックで一括登録。受注条件は推定です。ゲーム内の状態を優先してください。
        </small>
        {!!(map || trader || kappa) && (
          <button className="link clear-extra" onClick={clearFilters}>
            {[
              c.traders[trader],
              c.maps.find((m) => m.id === map)?.name,
              kappa ? "Kappa" : "",
            ]
              .filter(Boolean)
              .join(" · ")}{" "}
            <X size={14} />
          </button>
        )}
        <button
          className="mobile-sort"
          aria-expanded={expanded}
          onClick={() => toggleTools("filters")}
        >
          <ArrowUpDown size={14} />
          {order.by ? taskSortLabels[order.by] : "並べ替え"}
        </button>
      </div>
      {!!checked.length && (
        <div className="bulk row wrap" ref={bulkSize}>
          <b>
            {checked.length} 件選択
            {outside > 0 && "（表示対象外 " + outside + " 件）"}
          </b>
          <button onClick={() => bulk("active", false)}>進行中に</button>
          <button onClick={() => bulk("complete", false)}>完了に</button>
          {!!pre.length && (
            <button
              onClick={() => {
                if (
                  confirm(
                    "次の前提も完了にしますか？\n" +
                      pre
                        .map((id) => c.tasks.find((t) => t.id === id)?.name)
                        .join("\n"),
                  )
                )
                  bulk("complete", true);
              }}
            >
              前提 {pre.length} 件も完了
            </button>
          )}
          <button onClick={() => pick([])}>解除</button>
        </div>
      )}
      <div className="catalog-header">
        <span>タスク名</span>
        <span>トレーダー / Lv.</span>
        <span>場所</span>
        <span>必須目標 / XP</span>
        <span>状態</span>
      </div>
      {rows.slice(0, limit).map(({ task: t, location }) => (
        <TaskRow
          location={location}
          activate={addToPlan ? activate : undefined}
          key={t.id}
          t={t}
          check={
            <label className="pick-row">
              <input
                type="checkbox"
                aria-label={t.name + " を選択"}
                checked={checked.includes(t.id)}
                onChange={() =>
                  pick(
                    checked.includes(t.id)
                      ? checked.filter((id) => id !== t.id)
                      : [...checked, t.id],
                  )
                }
              />
            </label>
          }
        />
      ))}
      {limit < filtered.length && (
        <button className="load-more" onClick={() => more(limit + 60)}>
          さらに表示 <ChevronDown size={15} />
        </button>
      )}
    </div>
  );
}
export function Story() {
  const { p, c, openTask, set } = useStore();
  const chapters = c.tasks.filter((t) => t.story);
  return (
    <>
      <div className="story-summary between wrap">
        <div>
          <h2>
            <BookOpen />
            チャプター進捗
          </h2>
          <p>
            進行中の章から次の主要目標を出撃に反映します。分岐や会話はゲーム内で確認してください。
          </p>
        </div>
        <div className="row">
          <b>
            {chapters.filter((t) => p.status[t.id] === "active").length} 進行中
          </b>
          <b>
            {chapters.filter((t) => p.status[t.id] === "complete").length} /{" "}
            {chapters.length} 完了
          </b>
        </div>
      </div>
      <div className="chapters">
        {chapters.map((t, i) => {
          const active = p.status[t.id] === "active",
            done = p.status[t.id] === "complete",
            cur = visibleGoals(t, p).find((o) => !o.optional);
          const n = done
            ? t.objectives.length
            : t.objectives.filter((o) => !remaining(p, t, o)).length;
          return (
            <div
              key={t.id}
              className={
                "panel chapter" +
                (active ? " current" : done ? " finished" : "")
              }
            >
              <div className="between wrap">
                <div>
                  <small>
                    <span className="eyebrow">
                      CHAPTER {String(i + 1).padStart(2, "0")}
                    </span>
                    {active ? "進行中　" : ""}
                    {n} / {t.objectives.length} 目標
                  </small>
                  <h2>{t.name}</h2>
                </div>
                <div className="row">
                  {!active && !done && (
                    <button
                      onClick={() =>
                        set(
                          mark(p, t.id, "active"),
                          t.name + " を進行中にしました",
                        )
                      }
                    >
                      進行中に
                    </button>
                  )}
                  <button
                    className={active ? "primary" : ""}
                    onClick={() => openTask(t.id)}
                  >
                    {done ? "完了済み" : "目標を見る"}{" "}
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
              <progress
                aria-label={t.name}
                value={n}
                max={t.objectives.length}
              />
              {active && cur && (
                <div className="next-step">
                  <p>
                    <ListChecks size={17} />
                    {cur.text}
                  </p>
                  <TaskRoute t={t} compact />
                </div>
              )}
            </div>
          );
        })}
      </div>
      {!chapters.length && (
        <p>章データがありません。データ更新をお試しください。</p>
      )}
    </>
  );
}
function WinterInfo() {
  return (
    <div className="winter-info">
      <div className="between wrap">
        <b>WINTER DROPS 2027</b>
        <button className="link" onClick={() => external(winterNews)}>
          公式告知 <ExternalLink size={13} />
        </button>
      </div>
      <p>
        Peacekeeper の「Peace Begins with
        Me」を完了し、Twitchを連携して期間中にEFT配信を15分視聴すると「Undesirable
        Elements」が解放されます。
      </p>
      <small>日本時間　12/28 0:00 ～ 1/5 23:59</small>
    </div>
  );
}
export function Detail({ task: t }: { task: Task }) {
  const { p, c, set, openTask, go, setWeapon, inspect } = useStore();
  const [reveal, show] = useState(false);
  const { state, reasons } = gate(t, p, c);
  const links = c.tasks.filter((x) => x.req.some((r) => r.task === t.id));
  const trialGroup = c.tasks.find((x) =>
    x.objectives.some((o) => o.completeTask === t.id),
  );
  const cur = visibleGoals(t, p);
  const pre = ancestors(c.tasks, p, [t.id]);
  return (
    <>
      <div className="row wrap detail-info">
        <span className={"pill " + state}>{labels[state]}</span>
        <small>
          {c.traders[t.trader] || "ストーリー"} ·{" "}
          {t.announced
            ? "先行登録" + (t.xp ? " · 約 " + num(t.xp) + " XP" : "")
            : num(t.xp) + " XP"}
        </small>
        <select
          aria-label="進捗"
          value={p.status[t.id] || ""}
          onChange={(e) =>
            set(
              mark(p, t.id, (e.target.value as State) || undefined),
              t.name + " の状態を変更しました",
            )
          }
        >
          <option value="">自動判定</option>
          {statusOptions
            .filter((s) => s !== "check")
            .map((s) => (
              <option value={s} key={s}>
                {labels[s]}
              </option>
            ))}
        </select>
        {t.wiki && (
          <button onClick={() => external(t.wiki)}>
            英語Wiki <ExternalLink size={14} />
          </button>
        )}
      </div>
      <p className="hint">
        {reasons.length
          ? "解放条件　" + reasons.join(" ・ ")
          : "既知の解放条件を満たしています"}
        {p.status[t.id] && "　／ 手動設定を優先中"}
      </p>
      {state === "active" && <TaskRoute t={t} />}
      {unlocksRef(t) && (
        <p className="gold">
          Ref解放 ·
          Skierに完了報告して報酬を受け取ると、Refとの取引が始められます。
        </p>
      )}
      {!!pre.length && (
        <button
          onClick={() => {
            if (
              confirm(
                "前提を完了にしますか？\n" +
                  pre
                    .map((id) => c.tasks.find((a) => a.id === id)?.name)
                    .join("\n"),
              )
            )
              set(
                pre.reduce((a, id) => mark(a, id, "complete", 0), p),
                "前提 " + pre.length + " 件を完了にしました",
              );
          }}
        >
          前提 {pre.length} 件を確認して完了
        </button>
      )}
      {t.announced && (
        <>
          {(t.id === "untar-peace" || t.id === "untar-elements") && (
            <WinterInfo />
          )}
          <div className="winter-info">
            <b>
              {guidingStage(t)
                ? "End of the Line · " + guidingStage(t)
                : "攻略情報をもとに先行登録"}
            </b>
            <p>{t.note}</p>
            <small>
              {!t.objectives.length
                ? "目標未確定のため手動記録のみです。"
                : t.objectives.every((o) => o.completeTask)
                  ? "各試練を開いて完了にすると、下の進捗に反映されます。"
                  : t.objectives.every((o) => o.type.startsWith("give"))
                    ? "納品数を下の目標で記録できます。"
                    : t.objectives.some((o) => o.points.length)
                      ? "進行中にすると出撃プランとマップに反映されます。ピンは参考位置です。"
                      : "進行中にすると出撃プランに反映されます。地点ピンはありません。"}
            </small>
          </div>
        </>
      )}
      {(!t.announced || !!t.objectives.length) && <h3>目標</h3>}
      {t.objectives
        .filter(
          (o) => !t.story || reveal || cur.includes(o) || !remaining(p, t, o),
        )
        .map((o) => {
          const id = uid(t, o),
            n = p.progress[id] || 0;
          const trial =
            o.completeTask && c.tasks.find((a) => a.id === o.completeTask);
          if (trial) {
            const status = gate(trial, p, c).state;
            return (
              <div className="goal detail-goal" key={id}>
                <div className="row">
                  <span className={"pill " + status}>{labels[status]}</span>
                  <button className="link" onClick={() => openTask(trial.id)}>
                    {o.text}
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            );
          }
          function update(value: number) {
            set({
              progress: {
                ...p.progress,
                [id]: Math.min(o.count, Math.max(0, value)),
              },
            });
          }
          return (
            <div className="goal detail-goal" key={id}>
              <div className="row">
                <input
                  type="checkbox"
                  aria-label={o.text + " を達成"}
                  checked={n >= o.count}
                  onChange={() => update(n >= o.count ? 0 : o.count)}
                />
                <div className="grow" title={o.en}>
                  {o.optional && "任意 · "}
                  {o.text}
                  <small>
                    {o.maps
                      .map((id) => c.maps.find((m) => m.id === id)?.name)
                      .filter(Boolean)
                      .join(" / ")}{" "}
                    {o.fir && " · FIR"} {o.need}
                  </small>
                </div>
                {o.count > 1 && (
                  <>
                    <input
                      type="number"
                      min={0}
                      max={o.count}
                      aria-label={o.text + " の達成数"}
                      inputMode="numeric"
                      onFocus={(e) => e.currentTarget.select()}
                      value={n}
                      onChange={(e) => update(Math.trunc(+e.target.value))}
                    />{" "}
                    / {o.count}
                  </>
                )}
              </div>
              {n < o.count && <GoalKeys goal={o} />}
              {!!o.items.length && (
                <details>
                  <summary>対象アイテム {o.items.length} 件</summary>
                  {o.items.map((id) => (
                    <button key={id} onClick={() => inspect(id)}>
                      {c.items[id]?.name || id}
                    </button>
                  ))}
                </details>
              )}
              {!!o.weapons.length && (
                <details>
                  <summary>指定武器から弾薬を探す</summary>
                  {o.weapons.map((id) => (
                    <button
                      key={id}
                      onClick={() => {
                        setWeapon(id);
                        openTask("");
                        go("弾薬");
                      }}
                    >
                      {c.items[id]?.short || id}
                    </button>
                  ))}
                </details>
              )}
              {t.story && reveal && n === 0 && (
                <button
                  onClick={() => {
                    const progress = { ...p.progress };
                    if (id in progress) delete progress[id];
                    else progress[id] = 0;
                    set({ progress });
                  }}
                >
                  {id in p.progress ? "追加分から外す" : "並行目標に追加"}
                </button>
              )}
            </div>
          );
        })}
      {t.story && (
        <button onClick={() => show(!reveal)}>
          {reveal ? "先の目標を隠す" : "全目標を表示（ネタバレあり）"}
        </button>
      )}
      {(!t.story || reveal) && !!(t.req.length || links.length) && (
        <>
          <h3>前提 → {t.name} → 後続</h3>
          <div className="row wrap">
            {t.req.map((r) => (
              <button key={r.task} onClick={() => openTask(r.task)}>
                ← {c.tasks.find((a) => a.id === r.task)?.name || "不明"}
              </button>
            ))}
            {trialGroup && (
              <button onClick={() => openTask(trialGroup.id)}>
                試練の進捗を見る
              </button>
            )}
            {links.map((a) => (
              <button key={a.id} onClick={() => openTask(a.id)}>
                {a.name} →
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}
