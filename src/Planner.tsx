import { useLayoutEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Backpack,
  CheckCheck,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  Compass,
  Flag,
  ListChecks,
  Map as MapIcon,
  Minus,
  MonitorPlay,
  PackageOpen,
  Plus,
  SlidersHorizontal,
  Target,
  TriangleAlert,
  BookOpen,
  MessageSquare,
  Crosshair,
  LogIn,
} from "lucide-react";
import {
  gate,
  needsDialogue,
  here,
  pack,
  splitSupplies,
  uid,
  visibleGoals,
  goalKeys,
  remaining,
  settle,
  type Result,
  type Task,
} from "./model";
import { useStore } from "./store";
import { Controls, Faction, num, raidIndexSize, toolbarSize } from "./ui";
import { TaskRow } from "./Tasks";
import { AccessBadge, GoalKeys, KeyOverview } from "./Keys";
import { RaidSupplies } from "./Supplies";
import { MapView } from "./Map";
import { web } from "./web";
import { routePins, colors } from "./route";

function Start({ available }: { available: Task[] }) {
  const { p, c, ranked, set, go } = useStore();
  const initial =
    ranked.find(
      (r) => r.map.slug === "ground-zero" || r.map.slug === "ground-zero-21",
    ) ?? ranked[0];
  const [preview, select] = useState(initial.map.id);
  const area = ranked.find((r) => r.map.id === preview)?.map || initial.map;
  const starter = [
    "Shooting Cans",
    "First in Line",
    "Saving the Mole",
    "Burning Rubber",
  ];
  const examples = c.tasks.filter(
    (t) => !t.story && starter.includes(t.en) && !p.status[t.id],
  );
  const tasks =
    examples.length && p.level <= 20 ? examples : available.slice(0, 5);
  return (
    <div className="intro">
      <div className="welcome panel">
        <div>
          <div className="eyebrow">
            <Compass size={17} />
            初回セットアップ
          </div>
          <h2>最初の出撃を計画しよう</h2>
          <p>
            上部のモードとレベルを合わせて、ゲームで受注したタスクを「進行中」にします。
          </p>
        </div>
        <div className="row wrap">
          <label>
            陣営 <Faction />
          </label>
          <button
            className="primary"
            onClick={() => {
              set({ setup: true });
              go("タスク");
            }}
          >
            進捗を登録 <ArrowRight size={17} />
          </button>
          {web && (
            <button
              onClick={() => {
                go("設定");
                requestAnimationFrame(() =>
                  document
                    .getElementById("backup-panel")
                    ?.scrollIntoView({ block: "start" }),
                );
              }}
            >
              <LogIn size={16} />
              進捗を引き継ぐ
            </button>
          )}
        </div>
      </div>
      <div className="start-grid">
        <section className="panel intro-tasks">
          <div className="between wrap">
            <h2>
              <ListChecks />
              {tasks === examples ? "序盤のタスク" : "受注できそうなタスク"}
            </h2>
            <button className="link" onClick={() => go("タスク")}>
              すべて見る <ChevronRight size={15} />
            </button>
          </div>
          <p>
            ゲーム内で受注済みのものだけ登録してください。受注条件は推定です。
          </p>
          {tasks.map((t) => (
            <TaskRow key={t.id} t={t} />
          ))}
          {!tasks.length && (
            <button onClick={() => go("タスク")}>タスクを探す</button>
          )}
          <button className="link" onClick={() => go("ストーリー")}>
            <BookOpen size={16} />
            ストーリーから始める <ChevronRight size={15} />
          </button>
        </section>
        <section className="panel start-map">
          <div className="between wrap">
            <h2>
              <MapIcon />
              マップの下見
            </h2>
            <select
              aria-label="下見するマップ"
              value={area.id}
              onChange={(e) => select(e.target.value)}
            >
              {ranked.map((r) => (
                <option key={r.map.id} value={r.map.id}>
                  {r.map.name}
                </option>
              ))}
            </select>
          </div>
          <MapView compact area={area} entries={[]} c={c} />
          <div className="between wrap">
            <small>地図を開くと、脱出候補と鍵の場所を確認できます。</small>
            <button
              onClick={() => {
                set({ map: area.id });
                go("マップ");
              }}
            >
              地図を開く <ArrowRight size={15} />
            </button>
          </div>
        </section>
      </div>
      <ol className="intro-steps">
        <li>
          <span>01</span>
          <div>
            <b>タスクを登録</b>
            <p>進行中にすると、出撃先の候補が並びます。</p>
          </div>
        </li>
        <li>
          <span>02</span>
          <div>
            <b>出撃プランを確認</b>
            <p>必要な鍵や持ち物を揃えて、地図で目標を確認します。</p>
          </div>
        </li>
        <li>
          <span>03</span>
          <div>
            <b>帰還後に記録</b>
            <p>レイド結果で、今回ゲームに反映された分だけ入力します。</p>
          </div>
        </li>
      </ol>
    </div>
  );
}

function Stats({
  active,
  available,
  done,
}: {
  active: number;
  available: number;
  done: number;
}) {
  const { c, ranked, go } = useStore();
  return (
    <div className="stats">
      {(
        [
          [ListChecks, "進行中", active, "active"],
          [ClipboardList, "受注可能", available, "available"],
          [CircleCheck, "完了", done, "complete"],
          [MapIcon, "出撃先", ranked.filter((r) => r.count).length, null],
        ] as const
      ).map(([Icon, label, n, state]) => (
        <button
          key={label}
          onClick={() => (state ? go("タスク", state) : go("マップ"))}
        >
          <Icon size={18} />
          <span>{label}</span>
          <strong>{n}</strong>
          {state === "complete" && (
            <small>/ {c.tasks.filter((t) => !t.story).length}</small>
          )}
        </button>
      ))}
    </div>
  );
}

function Ranking() {
  const { ranked, plan, set } = useStore();
  return (
    <div className="panel ranking">
      <h2>
        <Compass />
        出撃先ランキング
      </h2>
      <div className="ranklist" role="group" aria-label="出撃先ランキング">
        {ranked.map(
          (r, i) =>
            (r.count > 0 || r === plan) && (
              <button
                key={r.map.id}
                className={r === plan ? "current" : ""}
                aria-pressed={r === plan}
                onClick={() =>
                  r !== plan &&
                  set({ map: r.map.id }, r.map.name + " に出撃先を変更しました")
                }
              >
                <span className="index">{String(i + 1).padStart(2, "0")}</span>
                <span className="rank-detail">
                  <b>{r.map.name}</b>
                  <small>
                    <span className="access-ready">
                      鍵OK {r.ready.length}/{r.candidates.length}
                    </span>
                    {r.conditional > 0 && (
                      <span className="access-conditional">
                        場所次第 {r.conditional}
                      </span>
                    )}
                    {r.partial > 0 && (
                      <span className="access-partial">一部可 {r.partial}</span>
                    )}
                    <span>{num(r.xp)} XP</span>
                  </small>
                </span>
                <strong>
                  {r.ready.length}
                  <span>件</span>
                </strong>
              </button>
            ),
        )}
      </div>
      <small className="rank-note">
        順位と件数は鍵OKのタスクが対象です。XPはこのマップの目標と納品を終えた場合の概算です。
      </small>
    </div>
  );
}

function Overview() {
  const { p, c, entries, plan, ranked, go, report } = useStore();
  const { map } = plan;
  const { goods, conflicts } = pack(entries, p, map.id);
  const lists = splitSupplies(goods);
  const count = (items: typeof goods) =>
    items.filter(([k]) => p.packed.includes(map.id + k)).length;
  return (
    <div className="panel overview">
      <div className="overview-heading between wrap">
        <div>
          <div className="eyebrow">
            <Crosshair size={15} />
            {plan === ranked[0] && plan.ready.length
              ? "おすすめの出撃先"
              : "選択中の出撃先"}
          </div>
          <h2>{map.name}</h2>
        </div>
        <div className="row">
          <button onClick={() => go("マップ")}>
            <MapIcon size={16} />
            地図を開く
          </button>
          <button className="primary" onClick={() => go("出撃プラン")}>
            出撃プランへ
            <ArrowRight size={17} />
          </button>
        </div>
      </div>
      <div className="overview-stats">
        <span>
          <strong>{entries.length}</strong> タスク選択
        </span>
        <span>
          <strong>{entries.reduce((n, e) => n + e.goals.length, 0)}</strong>{" "}
          目標
        </span>
        <span>
          鍵OK <b>{num(plan.xp)} XP</b>
        </span>
        <span>
          後続候補 <b>{plan.unlock}</b>
        </span>
      </div>
      <MapView compact area={map} entries={entries} c={c} />
      <div className="prep-summary">
        <button onClick={() => go("出撃プラン")}>
          <Backpack size={17} />
          持込{" "}
          <b>
            {count(lists.bring)}/{lists.bring.length}
          </b>
          <PackageOpen size={17} />
          回収{" "}
          <b>
            {count(lists.collect)}/{lists.collect.length}
          </b>
          {!!conflicts.length && (
            <TriangleAlert
              className="access-partial"
              aria-label="条件の競合あり"
              size={17}
            />
          )}
        </button>
        {!!entries.length && (
          <>
            <button
              className="view-raid"
              onClick={() => go("マップ", "briefing")}
            >
              <MonitorPlay size={17} />
              レイド表示
            </button>
            <button
              aria-label="レイド結果を記録"
              title="レイド結果を記録"
              onClick={report}
            >
              <Flag size={16} />
              結果<span>を記録</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}

function EntryList({ compact = false }: { compact?: boolean }) {
  const { plan, entries, choose, openTask, p, go, set } = useStore();
  const pins = useMemo(() => routePins(entries, plan.map), [entries, plan.map]);
  return (
    <div className={"entry-list" + (compact ? " summary-list" : "")}>
      {plan.entries.map(({ task: t, goals, access }) => {
        const index = entries.findIndex((e) => e.task.id === t.id);
        const color = index >= 0 ? colors[index % colors.length] : undefined;
        const points = pins.flatMap((pin, i) =>
          pin.taskId === t.id ? [{ ...pin, number: i + 1 }] : [],
        );

        const pointButton = (pin: (typeof points)[number]) => (
          <button
            key={pin.number}
            className="spot"
            title={pin.goal + " · 地図で確認"}
            style={{ background: color }}
            aria-label={t.name + " · 地点" + pin.number}
            onClick={() =>
              go("マップ", {
                taskId: t.id,
                goalId: pin.goalId,
                number: pin.number,
              })
            }
          >
            {pin.number}
          </button>
        );
        return (
          <div className={"entry" + (index < 0 ? " excluded" : "")} key={t.id}>
            <label>
              <input
                type="checkbox"
                aria-label={t.name + " を出撃対象にする"}
                checked={index >= 0}
                onChange={() => choose(t.id)}
              />
            </label>
            <div className="grow">
              <div className="entry-title row wrap">
                <button className="link" onClick={() => openTask(t.id)}>
                  {t.name}
                  {t.story ? " · ストーリー" : ""}
                </button>
                {goals.some((o) => goalKeys(o, plan.map.id).length) && (
                  <AccessBadge access={access} />
                )}
                {compact && !!points.length && (
                  <div className="spots">{points.map(pointButton)}</div>
                )}
              </div>
              {goals.map((o) => {
                const spots = points.filter((a) => a.goalId === o.id);
                return (
                  <div key={o.id} className="entry-goal">
                    <p>
                      {o.text}
                      {o.count > 1 && <b> 残り {remaining(p, t, o)}</b>}
                    </p>
                    {!compact && !!spots.length && (
                      <div className="spots">{spots.map(pointButton)}</div>
                    )}
                    {!compact && <GoalKeys goal={o} map={plan.map.id} />}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      {!plan.count && (
        <div className="empty">
          <Target size={26} />
          {plan.candidates.length ? (
            <>
              <p>「所持鍵のみ」で絞り込んでいます。</p>
              <button
                onClick={() =>
                  set({ rank: "同時進行", map: plan.map.id, chosen: null })
                }
              >
                すべての候補を見る
              </button>
            </>
          ) : (
            <>
              <p>このマップで進められる目標はまだありません。</p>
              <button onClick={() => go("タスク", "here")}>
                このマップのタスクを探す
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ObjectivePanel({ compact = false }: { compact?: boolean }) {
  const { entries, plan, go, set } = useStore();
  return (
    <section className="panel objectives" id="objectives">
      <div className="between wrap">
        <h2>
          <ListChecks />
          {compact ? "今回のタスク" : "今回の目標"}{" "}
          <small>
            {entries.length} / {plan.count}件
          </small>
        </h2>
        <div className="row">
          {!!plan.count &&
            (entries.length > 0 ? (
              <button
                className="link subtle"
                onClick={() =>
                  set(
                    { map: plan.map.id, chosen: [] },
                    "出撃対象を解除しました",
                  )
                }
              >
                選択解除
              </button>
            ) : (
              <button
                className="link"
                onClick={() =>
                  set(
                    {
                      map: plan.map.id,
                      chosen: plan.entries.map((e) => e.task.id),
                    },
                    "出撃対象を全件選択しました",
                  )
                }
              >
                すべて選ぶ
              </button>
            ))}
          <button
            onClick={() => go("タスク", "here")}
            title={plan.map.name + " のタスクを探す"}
          >
            <Plus size={15} />
            追加
          </button>
        </div>
      </div>
      <EntryList compact={compact} />
      {!compact && (
        <button className="link" onClick={() => go("タスク")}>
          タスク管理へ <ChevronRight size={15} />
        </button>
      )}
    </section>
  );
}

export function Home() {
  const { p, c, go, plan, ranked, openTask, set } = useStore();
  const active = c.tasks.filter((t) => p.status[t.id] === "active");
  const available = c.tasks.filter(
    (t) => !t.story && gate(t, p, c).state === "available",
  );
  const conversations = c.tasks.filter((t) => needsDialogue(t, p, c));
  const canTake = active.length
    ? available.filter((t) => here(t, p, plan.map.id).length)
    : available;
  const done = c.tasks.filter(
    (t) => p.status[t.id] === "complete" && !t.story,
  ).length;
  const reports = active.filter(
    (t) =>
      !t.story &&
      (!t.announced || t.objectives.length > 0) &&
      visibleGoals(t, p).every((o) => o.optional || o.type.startsWith("give")),
  );
  const anywhere = active
    .filter((t) => !t.story)
    .flatMap((t) =>
      visibleGoals(t, p)
        .filter((o) => !o.optional && o.type === "findItem" && !o.maps.length)
        .map((o) => ({ t, o })),
    );
  const story = active.filter((t) => t.story);
  const [filters, show] = useState(false);
  const excludedByKeys =
    !ranked[0].count &&
    p.rank === "所持鍵のみ" &&
    ranked.some((r) => r.candidates.length);
  const hiddenAll =
    active.length > 0 && !active.some((t) => (t.story ? p.story : p.side));
  const emptyReason = !active.length
    ? "進行中のタスクがありません"
    : hiddenAll
      ? "表示対象の種類がオフです"
      : excludedByKeys
        ? "所持鍵の条件で全候補が除外されました"
        : "出撃可能なマップに未達成の目標がありません";
  const starting = !p.setup && !Object.keys(p.status).length;
  // A player may activate the last starter task below the fold on a phone.
  // scrollTo may return a Promise. React would call it as cleanup on navigation.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [starting]);
  if (starting) return <Start available={available} />;
  return (
    <>
      <div className="home-bar">
        <Stats
          active={active.length - story.length}
          available={available.length}
          done={done}
        />
        <button
          className="filter-toggle"
          aria-label="出撃の条件"
          aria-expanded={filters}
          onClick={() => show(!filters)}
        >
          <SlidersHorizontal size={16} />
        </button>
        <div className={"home-filters" + (filters ? " expanded" : "")}>
          <Controls home />
        </div>
      </div>
      {ranked[0].count ? (
        <div className="dashboard">
          <Ranking />
          <Overview />
          <ObjectivePanel compact />
        </div>
      ) : (
        <div className="panel empty">
          <Target size={32} />
          <h2>{emptyReason}</h2>
          <p>
            {active.length
              ? "出撃の条件と、会話や納品などの残り目標を確認してください。"
              : "受注したタスクを「進行中」にすると、出撃先が表示されます。"}
          </p>
          <div className="row wrap">
            {excludedByKeys && (
              <button onClick={() => go("鍵")}>所持鍵を登録</button>
            )}
            {hiddenAll && (
              <button
                onClick={() =>
                  set({ side: true, story: true }, "両方の種類を表示しました")
                }
              >
                両方を表示
              </button>
            )}
            <button className="primary" onClick={() => go("タスク")}>
              タスクを選ぶ
            </button>
            {!!available.length && (
              <button onClick={() => go("タスク", "available")}>
                受注候補を表示 · {available.length}件
              </button>
            )}
            <button onClick={() => go("ストーリー")}>章を選ぶ</button>
            <button onClick={() => go("マップ")}>地図を開く</button>
          </div>
        </div>
      )}
      <KeyOverview />
      <div className="next-actions">
        {!!reports.length && (
          <div className="panel">
            <h2>
              <Flag />
              納品・報告を確認 <small>{reports.length}件</small>
            </h2>
            <p>ゲーム内で報告してから完了にしてください。</p>
            {reports.map((t) => (
              <TaskRow key={t.id} t={t} />
            ))}
          </div>
        )}
        {p.side && (
          <div className="panel">
            <div className="between wrap">
              <h2>
                <ClipboardList />
                出撃前の受注候補
              </h2>
              <button
                className="link"
                onClick={() => go("タスク", "available")}
              >
                全マップで見る · {available.length}件 <ChevronRight size={15} />
              </button>
            </div>
            <p>
              {canTake.length
                ? "ゲーム内で受注後、「進行中」にしてください。"
                : "このマップに受注可能な候補はありません。"}
            </p>
            {canTake.slice(0, 8).map((t) => (
              <TaskRow key={t.id} t={t} />
            ))}
            {!!conversations.length && (
              <>
                <div className="between wrap">
                  <h3>
                    <MessageSquare size={16} />
                    トレーダーとの会話を確認
                  </h3>
                  <button
                    className="link"
                    onClick={() => go("タスク", "dialogue")}
                  >
                    全マップで見る · {conversations.length}件{" "}
                    <ChevronRight size={15} />
                  </button>
                </div>
                {conversations
                  .filter((t) => here(t, p, plan.map.id).length)
                  .map((t) => (
                    <TaskRow key={t.id} t={t} />
                  ))}
              </>
            )}
          </div>
        )}
        {p.side && !!anywhere.length && (
          <div className="panel">
            <h2>
              <PackageOpen />
              どのマップでも探せる物
            </h2>
            {anywhere.map(({ t, o }) => (
              <div className="line" key={uid(t, o)}>
                <button className="link" onClick={() => openTask(t.id)}>
                  {t.name}
                </button>
                　{o.text} · 残り {remaining(p, t, o)} {o.fir ? "FIR" : ""}
              </div>
            ))}
          </div>
        )}
        {p.story && !!story.length && (
          <div className="panel">
            <h2>
              <BookOpen />
              ストーリーの次の行動
            </h2>
            {story.map((t) => (
              <div className="line" key={t.id}>
                <button className="link" onClick={() => openTask(t.id)}>
                  {t.name}
                </button>
                　
                {visibleGoals(t, p).find((o) => !o.optional)?.text ||
                  "進捗を確認"}
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

export function Raid() {
  const { p, entries, plan, go, report } = useStore();
  const { goods, conflicts, guns } = pack(entries, p, plan.map.id);
  const lists = splitSupplies(goods);
  const count = (items: typeof goods) =>
    items.filter(([k]) => p.packed.includes(plan.map.id + k)).length;
  return (
    <>
      <div className="raid-bar between wrap" ref={toolbarSize}>
        <Controls />
        <div className="raid-actions row">
          <button onClick={() => go("マップ")}>
            <MapIcon size={17} />
            地図を開く
          </button>
          <button
            className="view-raid"
            disabled={!entries.length}
            onClick={() => go("マップ", "briefing")}
          >
            <MonitorPlay size={17} />
            レイド表示
          </button>
          <button
            className="primary"
            disabled={!entries.length}
            onClick={report}
          >
            <Flag size={16} />
            <span>レイド結果を記録</span>
          </button>
        </div>
      </div>
      <div className="raid-index" ref={raidIndexSize}>
        <h2>
          {plan.map.name}
          <small>{entries.length} タスク選択</small>
        </h2>
        <div className="row">
          {[
            ["objectives", "目標", entries.length + "/" + plan.count],
            ["bring", "持込", count(lists.bring) + "/" + lists.bring.length],
            [
              "collect",
              "回収",
              count(lists.collect) + "/" + lists.collect.length,
            ],
            ...(lists.conditions.length
              ? [
                  [
                    "conditions",
                    "制限",
                    count(lists.conditions) + "/" + lists.conditions.length,
                  ],
                ]
              : []),
          ].map(([id, title, count]) => (
            <button
              key={id}
              onClick={() =>
                document.getElementById(id)?.scrollIntoView({ block: "start" })
              }
            >
              {title} <b>{count}</b>
            </button>
          ))}
        </div>
      </div>
      <KeyOverview />
      {conflicts.map((s) => (
        <div className="warn" key={s}>
          <TriangleAlert size={16} /> {s}
        </div>
      ))}
      <div className="columns">
        <ObjectivePanel />
        <RaidSupplies goods={goods} guns={guns} />
      </div>
    </>
  );
}

export function Report({ close }: { close: () => void }) {
  const { p, plan, entries, set, go } = useStore();
  const [outcome, result] = useState<Result>("生還");
  const [changes, edit] = useState<Record<string, number>>({});
  const [completed, complete] = useState<string[]>([]);
  const groups = entries.map(({ task: t, goals }) => {
    const rows = goals.map((o) => ({
      o,
      id: uid(t, o),
      max: remaining(p, t, o),
      skip:
        outcome !== "生還" &&
        ["findQuestItem", "findItem", "extract"].includes(o.type),
    }));
    return { t, rows };
  });
  const count = groups
    .flatMap((g) => g.rows)
    .filter((r) => !r.skip && changes[r.id] > 0).length;
  const summary = [
    count && count + " 目標を更新",
    completed.length && completed.length + " 件完了",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      <div className="outcomes">
        <div className="row">
          {(["生還", "死亡", "ランスルー"] as const).map((x) => (
            <button
              aria-pressed={outcome === x}
              className={outcome === x ? "on" : ""}
              key={x}
              onClick={() => result(x)}
            >
              {x}
            </button>
          ))}
        </div>
        <p className="hint">
          {outcome === "生還"
            ? "今回進んだ目標を選びます。"
            : "回収と脱出は記録から除外します。"}
          報告済みのタスクは「タスク完了」を選び、最後にまとめて記録できます。
        </p>
      </div>
      {groups.map(({ t, rows }) => {
        const eligible = rows.filter((r) => !r.skip && r.max === 1);
        const checked = eligible.every((r) => changes[r.id]);
        const done = completed.includes(t.id);
        return (
          <div key={t.id} className="report-task">
            <div className="between wrap">
              <h3>{t.name}</h3>
              <div className="row wrap report-actions">
                {eligible.length > 1 && (
                  <button
                    onClick={() => {
                      const next = { ...changes };
                      for (const { id } of eligible) next[id] = checked ? 0 : 1;
                      edit(next);
                    }}
                  >
                    <CheckCheck size={15} />
                    {checked ? "選択解除" : "必須を選択"}
                  </button>
                )}
                <button
                  className="report-complete"
                  aria-pressed={done}
                  aria-label={
                    t.name +
                    (t.story ? " の章を完了にする" : " をタスク完了にする")
                  }
                  onClick={() =>
                    complete(
                      done
                        ? completed.filter((id) => id !== t.id)
                        : [...completed, t.id],
                    )
                  }
                >
                  <CircleCheck size={16} />
                  {done
                    ? "完了を記録予定"
                    : t.story
                      ? "章を完了"
                      : "タスク完了"}
                </button>
              </div>
            </div>
            {t.story && done && (
              <p className="hint">この章全体を完了として記録します。</p>
            )}
            {rows.map(({ id, o, max, skip }) => {
              const value = changes[id] || 0;
              const change = (n: number) =>
                edit({
                  ...changes,
                  [id]: Math.min(max, Math.max(0, Math.trunc(n))),
                });
              const text = <span className="grow">{o.text}</span>;
              const label = t.name + " " + o.text;
              return (
                <div
                  key={id}
                  className={
                    "line" + (skip ? " skip" : value ? " selected" : "")
                  }
                >
                  {skip ? (
                    <div className="row">
                      {text}
                      <small>要再確認</small>
                    </div>
                  ) : max === 1 ? (
                    <label className="row">
                      {text}
                      <input
                        type="checkbox"
                        aria-label={label + " を達成"}
                        checked={!!value}
                        onChange={(e) => change(+e.target.checked)}
                      />
                    </label>
                  ) : (
                    <div className="row stepper-row">
                      {text}
                      <div className="stepper">
                        <button
                          disabled={!value}
                          aria-label={label + " を1減らす"}
                          onClick={() => change(value - 1)}
                        >
                          <Minus size={15} />
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          aria-label={label + " の今回の達成数"}
                          value={value}
                          min={0}
                          max={max}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => change(+e.target.value)}
                        />
                        <span>/ {max}</span>
                        <button
                          disabled={value === max}
                          aria-label={label + " を1増やす"}
                          onClick={() => change(value + 1)}
                        >
                          <Plus size={15} />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        );
      })}
      <div className="report-footer">
        <div>
          <b>
            {plan.map.name} · {outcome}
          </b>
          <small aria-live="polite">
            {summary || "進捗変更なし · 出撃準備のみリセット"}
          </small>
        </div>
        <button
          className="primary"
          onClick={() => {
            set(
              settle(p, entries, changes, outcome, completed),
              summary
                ? outcome + " · " + summary
                : "出撃準備をリセットしました",
            );
            close();
            go("次の出撃");
          }}
        >
          記録して次の出撃へ <ArrowRight size={16} />
        </button>
      </div>
    </>
  );
}
