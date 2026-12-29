import React, { useEffect, useMemo, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Compass,
  ListChecks,
  BookOpen,
  Backpack,
  Map as MapIcon,
  ChartNoAxesColumn,
  KeyRound,
  Settings as Gear,
  ChevronRight,
  ArrowRight,
  ExternalLink,
  RefreshCw,
  Search,
  ChevronDown,
  ChevronUp,
  ArrowUpDown,
  Pin,
  AlertTriangle,
  Flag,
  Target,
  Plus,
  X,
  Download,
  Upload,
} from "lucide-react";
import {
  modes,
  ranks,
  labels,
  gate,
  needsDialogue,
  dialogueReason,
  plans,
  pack,
  mark,
  fresh,
  uid,
  remaining,
  ancestors,
  settle,
  visibleGoals,
  goalKeys,
  haveKey,
  here,
  reconcile,
  orderTasks,
  defaultTaskOrder,
  readTaskOrder,
  taskSortLabels,
  type TaskOrder,
  type Task,
  type Profile,
  type Mode,
  type Catalog,
  type Rank,
  type State,
  type Result,
} from "./model";
import {
  get,
  put,
  fetchCatalog,
  external,
  readBackup,
  readCatalog,
  replaceProfiles,
  type Archive,
} from "./data";
import { MapView } from "./Map";
import {
  seasonCopy,
  saveQueue,
  trackerProfile,
  exportFile,
  preview,
} from "./backup";
import { web, useWebApp, WebSettings, WebStatus } from "./web";
import { ref as refId, unlocksRef } from "./ref";
import { withFailedRetreat } from "./failedRetreat";
import { seasonProgress, withSeasonTasks, winterNews } from "./season";
import { pages, type Page, Ctx, useStore } from "./store";
import { withKeyRules } from "./keyRules";
import {
  KeyOverview,
  KeyShopping,
  KeyCheck,
  GoalKeys,
  AccessBadge,
} from "./Keys";
import "./style.css";

const icons = [
  Compass,
  ListChecks,
  BookOpen,
  Backpack,
  MapIcon,
  ChartNoAxesColumn,
  KeyRound,
  Gear,
];
const num = (n: number) => n.toLocaleString("ja-JP");
const contains = (text: string, q: string) =>
  q
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((k) => text.toLowerCase().includes(k));
const statusOptions = Object.keys(labels) as (keyof typeof labels)[];
const queueSave = saveQueue((next, previous) =>
  previous === undefined
    ? put("profiles", next)
    : replaceProfiles(previous, next),
);
const resetSelection = { chosen: null, packed: [] };
function HelpButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="help-button"
      >
        <BookOpen size={16} />
        使い方
      </button>
      {open && (
        <Modal title="使い方ガイド" close={() => setOpen(false)}>
          <iframe
            title="EFT Raid Planner 操作ガイド"
            className="guide"
            src={import.meta.env.BASE_URL + "guide.html"}
          />
        </Modal>
      )}
    </>
  );
}
function App() {
  const app = useWebApp();
  const [mode, changeMode] = useState<Mode>("regular"),
    [rawCatalog, setCatalog] = useState<Catalog>(),
    [archive, setArchive] = useState<Archive>(),
    [nonce, setNonce] = useState(0),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [saveError, setSaveError] = useState("");
  const [page, setPage] = useState<Page>("次の出撃"),
    [order, setOrder] = useState(defaultTaskOrder),
    [pageFilter, setPageFilter] = useState(""),
    [task, openTask] = useState(""),
    [weapon, setWeapon] = useState(""),
    [item, inspect] = useState("");
  function go(page: Page, filter?: State | "dialogue" | "鍵") {
    setPage(page);
    setPageFilter(filter || "");
    window.scrollTo(0, 0);
  }
  const [importing, setImporting] = useState(false);
  const previous = useRef(0);
  useEffect(() => {
    (async () => {
      try {
        const [auth, last, sort] = await Promise.all([
          get("profiles"),
          get("mode"),
          get("taskOrder").catch(() => undefined),
        ]);
        setOrder(readTaskOrder(sort));
        if (last && Object.hasOwn(modes, last)) changeMode(last as Mode);
        setArchive(auth ? readBackup(auth) : { version: 1, profiles: {} });
      } catch {
        setBusy(false);
        setError(
          "保存データを読み込めません。上書きを停止しました。アプリを再起動してください。",
        );
      }
    })();
  }, []);
  const ready = !!archive;
  useEffect(() => {
    if (!ready) return;
    let live = true;
    setError("");
    setBusy(true);
    const force = nonce !== previous.current;
    previous.current = nonce;
    (async () => {
      let old: Catalog | undefined;
      try {
        const key = "catalog-v1:" + mode;
        old = readCatalog(await get(key).catch(() => undefined), mode);
        if (!live) return;
        if (old) setCatalog(old);
        if (
          !old ||
          force ||
          Date.now() - old.updated > 86400000 ||
          (navigator.onLine &&
            (!old.exitVersion ||
              (mode === "pvp-season" && !old.seasonName) ||
              old.tasks.some((t) => !t.story && t.location === undefined)))
        ) {
          const next = await fetchCatalog(mode, old);
          if (!live) return;
          await put(key, JSON.stringify(next));
          if (live) setCatalog(next);
        }
      } catch (e) {
        if (live)
          setError(
            (old
              ? "データ更新失敗。保存済みのデータを使用します。 "
              : "カタログの再取得には接続が必要です。接続後に再試行してください。 ") +
              String(e).slice(0, 130),
          );
      } finally {
        if (live) setBusy(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [mode, nonce, ready]);
  const catalog = useMemo(
    () =>
      rawCatalog &&
      withKeyRules(
        withFailedRetreat(
          mode === "pvp-season" ? withSeasonTasks(rawCatalog) : rawCatalog,
        ),
      ),
    [rawCatalog, mode],
  );
  const key = mode === "pvp-season" ? mode + ":" + catalog?.season : mode;
  const p = useMemo(
    () => seasonProgress(catalog, archive?.profiles[key] ?? fresh()),
    [archive, key, catalog],
  );
  const ranked = useMemo(
    () => (catalog ? plans(catalog, p) : []),
    [catalog, p],
  );
  const refresh = () => setNonce((n) => n + 1);
  function switchMode(m: Mode, destination: Page = "次の出撃") {
    if (m === mode) return;
    setCatalog(undefined);
    changeMode(m);
    go(destination);
    openTask("");
    inspect("");
    setWeapon("");
    void put("mode", m).catch(() => setSaveError("モードの保存に失敗しました"));
  }
  const selector = (
    <select
      aria-label="モード"
      value={mode}
      onChange={(e) => switchMode(e.target.value as Mode)}
    >
      {Object.entries(modes).map(([id, title]) => (
        <option key={id} value={id}>
          {title}
        </option>
      ))}
    </select>
  );
  if (!catalog || !archive || !ranked.length)
    return (
      <div className="loading">
        <img src={import.meta.env.BASE_URL + "mark.svg"} />
        <h1>EFT Raid Planner</h1>
        {selector}
        <HelpButton />
        <p>
          {busy ? "タスクとマップを準備しています…" : error || "データなし"}
        </p>
        {!busy && (
          <button onClick={() => (ready ? refresh() : location.reload())}>
            再試行
          </button>
        )}
      </div>
    );
  const c = catalog;
  const plan = ranked.find((a) => a.map.id === p.map) || ranked[0];
  const entries = plan.entries.filter(
    (e) => !p.chosen || p.chosen.includes(e.task.id),
  );
  function withProfile(profile: Profile): Archive {
    return { version: 1, profiles: { ...archive!.profiles, [key]: profile } };
  }
  function set(changes: Partial<Profile>) {
    const next = withProfile(reconcile(c, p, { ...p, ...changes }));
    setArchive(next);
    void queueSave(next)
      .then(() => setSaveError(""))
      .catch(() =>
        setSaveError(
          "進捗を保存できません。設定からバックアップしてください。",
        ),
      );
  }
  function choose(id: string) {
    const ids = entries.map((e) => e.task.id);
    set({
      map: plan.map.id,
      chosen: ids.includes(id) ? ids.filter((a) => a !== id) : [...ids, id],
    });
  }
  function backup() {
    exportFile(withProfile(p));
  }
  async function copyRegular(profile: Profile) {
    if (
      mode !== "pvp-season" ||
      !c.season ||
      !archive?.profiles.regular ||
      busy
    )
      throw Error("シーズンと通常 PvP の記録を確認してください。");
    setImporting(true);
    try {
      const saved = await get("profiles");
      if (
        !saved ||
        JSON.stringify(readBackup(saved)) !== JSON.stringify(archive)
      )
        throw Error(
          "保存内容が変わりました。ほかのタブを閉じて再読み込みしてください。",
        );
      const next = withProfile(reconcile(c, p, profile));
      await queueSave(next, archive);
      setArchive(next);
      setSaveError("");
    } finally {
      setImporting(false);
    }
  }
  async function importProgress(file: File) {
    setImporting(true);
    try {
      if (file.size > 8000000) throw Error("ファイルが大きすぎます");
      const raw = await file.text();
      const tracker = trackerProfile(raw, mode, c, p);
      const before = withProfile(p);
      const next = tracker
        ? withProfile(reconcile(c, p, tracker.profile))
        : readBackup(raw);
      const question = tracker
        ? modes[mode] +
          " に完了・失敗 " +
          tracker.count +
          " 件を統合しますか？ 同じタスクの状態を上書きし、変更前の進捗を退避します。"
        : preview(before, next);
      if (!confirm(question)) return "取り込みをキャンセルしました";
      try {
        await queueSave(next, before);
      } catch {
        throw Error("保存できなかったため、進捗は変更していません。");
      }
      setArchive(next);
      setSaveError("");
      return tracker ? "タスク状態を取り込みました" : "復元しました";
    } finally {
      setImporting(false);
    }
  }
  const value = {
    p,
    c,
    mode,
    set,
    go,
    ranked,
    plan,
    entries,
    choose,
    openTask,
    weapon,
    setWeapon,
    importProgress,
    backup,
    refresh,
    busy,
    inspect,
  };
  const detail = c.tasks.find((t) => t.id === task);
  return (
    <Ctx.Provider value={value}>
      <aside inert={importing}>
        <div className="brand">
          <img src={import.meta.env.BASE_URL + "mark.svg"} />
          <div>
            RAID <em>PLANNER</em>
            <small>ESCAPE FROM TARKOV</small>
          </div>
        </div>
        <nav>
          {pages.map((x, i) => {
            const Icon = icons[i];
            return (
              <React.Fragment key={x}>
                {i === 0 || i === 4 ? (
                  <small>{i ? "データベース" : "プランニング"}</small>
                ) : null}
                <button
                  aria-current={page === x ? "page" : undefined}
                  className={page === x ? "selected" : ""}
                  onClick={() => {
                    go(x);
                    if (x === "弾薬") setWeapon("");
                  }}
                >
                  <Icon size={18} />
                  {x}
                  {i === 3 && <b>{entries.length}</b>}
                </button>
              </React.Fragment>
            );
          })}
        </nav>
        <div className="sync">
          {web && app.canInstall && (
            <button onClick={app.install}>
              <Download size={14} />
              アプリをインストール
            </button>
          )}
          <small>
            {busy
              ? "更新中…"
              : "最終更新　" + new Date(c.updated).toLocaleDateString("ja-JP")}
          </small>
          <button disabled={busy} onClick={refresh}>
            <RefreshCw size={14} />
            データ更新
          </button>
        </div>
      </aside>
      <main inert={importing}>
        <header>
          <div className="row">
            <h1>{page}</h1>
            <span className="muted">/　{p.faction}</span>
          </div>
          <div className="row">
            {selector}
            <label className="level">
              Lv.{" "}
              <input
                type="number"
                aria-label="レベル"
                key={key + p.level}
                min="1"
                max="100"
                defaultValue={p.level}
                onBlur={(e) => {
                  const level = Math.max(
                    1,
                    Math.min(100, Math.floor(+e.target.value)),
                  );
                  e.target.value = String(level);
                  if (level !== p.level) set({ level });
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
              />
            </label>
            <HelpButton />
            <button aria-label="設定" onClick={() => go("設定")}>
              <Gear size={16} />
            </button>
          </div>
        </header>
        <section
          className={page === "マップ" ? "content map-page" : "content"}
          key={page + key}
        >
          {web && <WebStatus app={app} />}
          {(saveError || error || c.warnings.length > 0) && (
            <div className="warn">
              {[saveError, error, ...c.warnings].filter(Boolean).join(" / ")}
            </div>
          )}
          {page === "次の出撃" ? (
            <Home />
          ) : page === "タスク" ? (
            <Tasks
              initial={pageFilter}
              order={order}
              onOrder={(value) => {
                setOrder(value);
                void put("taskOrder", JSON.stringify(value)).catch(() =>
                  setSaveError("並べ替え設定の保存に失敗しました"),
                );
              }}
            />
          ) : page === "ストーリー" ? (
            <Story />
          ) : page === "出撃プラン" ? (
            <Raid />
          ) : page === "マップ" ? (
            <MapView
              controls={<Controls />}
              area={plan.map}
              entries={entries}
              c={c}
            />
          ) : page === "弾薬" ? (
            <Ammo />
          ) : page === "アイテム・鍵" ? (
            <Items initial={pageFilter} />
          ) : (
            <>
              {" "}
              {mode === "regular" && archive.profiles.regular && (
                <div className="panel">
                  <h2>シーズンの進捗を通常 PvP に記録した場合</h2>
                  <button onClick={() => switchMode("pvp-season", "設定")}>
                    シーズン PvP のコピー画面へ <ArrowRight size={16} />
                  </button>
                </div>
              )}
              {mode === "pvp-season" && (
                <SeasonCopy
                  source={archive.profiles.regular}
                  copy={copyRegular}
                />
              )}
              {web && <WebSettings app={app} />}
              <Settings />
            </>
          )}
        </section>
      </main>
      {detail && (
        <Modal title={detail.name} close={() => openTask("")}>
          <Detail key={detail.id} task={detail} />
        </Modal>
      )}
      {item && c.items[item] && (
        <Modal title={c.items[item].name} close={() => inspect("")}>
          <ItemPanel id={item} />
        </Modal>
      )}
    </Ctx.Provider>
  );
}

function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = React.useId();
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      aria-labelledby={heading}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="inside">
        <div className="between">
          <h2 id={heading}>{title}</h2>
          <button aria-label="閉じる" onClick={close}>
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function SearchBox({
  q,
  setQ,
  placeholder,
}: {
  q: string;
  setQ: (s: string) => void;
  placeholder: string;
}) {
  return (
    <label className="search">
      <Search size={16} />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
      />
    </label>
  );
}
function Controls({ home = false }: { home?: boolean }) {
  const { p, set, ranked, plan } = useStore();
  return (
    <div className="between wrap controls">
      <div className="row wrap">
        {home ? (
          <select
            aria-label="優先順"
            value={p.rank}
            onChange={(e) => set({ rank: e.target.value as Rank, map: "" })}
          >
            {ranks.map((r) => (
              <option key={r} value={r}>
                {r} 優先
              </option>
            ))}
          </select>
        ) : (
          <select
            aria-label="出撃先"
            value={plan.map.id}
            onChange={(e) => set({ map: e.target.value })}
          >
            {ranked.map((r) => (
              <option value={r.map.id} key={r.map.id}>
                {r.map.name}　{r.candidates.length}件
                {r.candidates.length > 0 && "・鍵OK " + r.ready.length}
              </option>
            ))}
          </select>
        )}
        {(["side", "story"] as const).map((k) => (
          <label key={k} className="check">
            <input
              type="checkbox"
              checked={p[k]}
              onChange={() => set({ [k]: !p[k] })}
            />
            {k === "side" ? "サブクエスト" : "ストーリー"}
          </label>
        ))}
      </div>
      {home && (
        <button onClick={() => set({ map: "", ...resetSelection })}>
          自動選択に戻す
        </button>
      )}
    </div>
  );
}
function Home() {
  const { p, c, set, go, plan, ranked, entries, openTask } = useStore();
  const active = c.tasks.filter((t) => p.status[t.id] === "active");
  const available = c.tasks.filter(
    (t) => !t.story && gate(t, p, c).state === "available",
  );
  const conversations = c.tasks.filter((t) => needsDialogue(t, p, c));
  const canTake = available.filter((t) => here(t, p, plan.map.id).length);
  const done = c.tasks.filter(
    (t) => p.status[t.id] === "complete" && !t.story,
  ).length;
  const selected = ranked.filter((a) => a.count > 0 || a === plan);
  const area = plan.map;
  const excludedByKeys =
    !ranked[0].count &&
    p.rank === "所持鍵のみ" &&
    ranked.some((r) => r.candidates.length);
  const emptyReason = !active.length
    ? "進行中のタスクがありません"
    : !active.some((t) => (t.story ? p.story : p.side))
      ? "表示対象の種類がオフです"
      : excludedByKeys
        ? "所持鍵の条件で全候補が除外されました"
        : "出撃可能なマップに未達成の目標がありません";
  const reports = active.filter(
    (t) =>
      !t.story &&
      (!t.announced || t.objectives.length > 0) &&
      visibleGoals(t, p).every((o) => o.optional || o.type.startsWith("give")),
  );
  return (
    <>
      {!p.setup && (
        <div className="panel welcome">
          <div>
            <small>初回セットアップ</small>
            <h2>今の進捗から始めよう</h2>
            <p>モードとレベルを設定し、陣営とタスクを登録してください。</p>
          </div>
          <div className="row wrap">
            <Faction />
            {web && (
              <button
                onClick={() => {
                  go("設定");
                  requestAnimationFrame(() =>
                    document.getElementById("backup-panel")?.scrollIntoView(),
                  );
                }}
              >
                進捗を引き継ぐ
              </button>
            )}
            <button
              className="primary"
              onClick={() => {
                set({ setup: true });
                go("タスク");
              }}
            >
              進捗を登録 <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}
      <div className="stats">
        {[
          ["進行中", active.filter((t) => !t.story).length, "タスク"],
          ["受注可能", available.length, "候補"],
          ["完了", done, "/ " + c.tasks.filter((t) => !t.story).length],
          ["出撃先", ranked.filter((a) => a.count).length, "マップ"],
        ].map(([label, n, unit], i) => (
          <button
            key={label}
            onClick={() =>
              go(
                i === 3 ? "マップ" : "タスク",
                (["active", "available", "complete"] as const)[i],
              )
            }
          >
            <span>{label}</span>
            <strong>{n}</strong>
            <small>{unit}</small>
          </button>
        ))}
      </div>
      {reports.length > 0 && (
        <div className="panel">
          <h2>納品・報告を確認</h2>
          <p>ゲーム内の報告が済んだら完了にしてください。</p>
          {reports.map((t) => (
            <TaskRow key={t.id} t={t} />
          ))}
        </div>
      )}
      <Controls home />
      <div className="dashboard">
        <div className="panel">
          <div className="between">
            <h2>
              <Compass /> 出撃先ランキング
            </h2>
          </div>
          {!ranked[0].count ? (
            <div className="empty">
              <Target size={30} />
              <h3>{emptyReason}</h3>
              {excludedByKeys ? (
                <button onClick={() => go("アイテム・鍵", "鍵")}>
                  所持鍵を登録
                </button>
              ) : (
                <p>
                  {active.length
                    ? "表示条件と、会話や納品などの残り目標を確認してください。"
                    : "ゲームで受注したタスクを「進行中」にすると出撃先が表示されます。"}
                </p>
              )}
              <button onClick={() => go("タスク")}>タスクを選ぶ</button>
              {!!available.length && (
                <button onClick={() => go("タスク", "available")}>
                  受注候補を表示 · {available.length}件
                </button>
              )}
              <button onClick={() => go("ストーリー")}>章を選ぶ</button>
            </div>
          ) : (
            <div className="ranklist">
              {selected.map((r) => (
                <button
                  key={r.map.id}
                  aria-pressed={r === plan}
                  className={r === plan ? "current" : ""}
                  onClick={() => set({ map: r.map.id })}
                >
                  <span className="index">
                    {String(ranked.indexOf(r) + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <b>{r.map.name}</b>
                    <small>
                      {r.entries.reduce((n, e) => n + e.goals.length, 0)}{" "}
                      目標　·　{num(r.xp)} XP
                    </small>
                    <small className="access-ready">
                      鍵OK {r.ready.length} / {r.candidates.length}
                      {r.conditional > 0 && (
                        <span className="access-conditional">
                          　場所次第 {r.conditional}
                        </span>
                      )}
                      {r.partial > 0 && "　 一部可 " + r.partial}
                    </small>
                  </div>
                  <strong>{r.count}</strong>
                  <ChevronRight size={15} />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="panel hero">
          <div className="between">
            <div>
              <small>
                {plan === ranked[0] && plan.count
                  ? "おすすめの出撃先"
                  : "選択マップ"}
              </small>
              <h2>{area.name}</h2>
            </div>
            <button onClick={() => go("マップ")}>
              <MapIcon size={15} /> 地図を開く
            </button>
          </div>
          <button
            className="primary compact-plan"
            onClick={() => go("出撃プラン")}
          >
            出撃プランへ <ArrowRight size={16} />
          </button>
          <MapView compact area={area} entries={entries} c={c} />
          <div className="between wrap">
            <span>
              候補全体　<b>{num(plan.xp)} XP</b>　後続候補 <b>{plan.unlock}</b>
            </span>
            <button
              className="primary normal-plan"
              onClick={() => go("出撃プラン")}
            >
              出撃プランへ <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </div>
      <p className="hint">
        経験値はこのマップの目標と納品を全て完了した場合の概算。後続候補はタスクの前提条件のみで集計します。
      </p>
      <div className="panel">
        <div className="between">
          <h2>今回のタスク</h2>
          <button onClick={() => go("タスク")}>
            <Plus size={15} /> 追加
          </button>
        </div>
        <KeyOverview />
        <EntryList />
      </div>
      {p.side && (
        <div className="panel">
          <h2>出撃前に受注できそうなタスク</h2>
          <p className="hint">
            ゲーム内で受注後、「進行中」にするとランキングに反映されます。
          </p>
          {(active.length ? canTake : available).slice(0, 8).map((t) => (
            <TaskRow key={t.id} t={t} />
          ))}
          {active.length > 0 && !canTake.length && (
            <p>このマップに「受注可能」の候補はありません。</p>
          )}
          {!!conversations.length && (
            <>
              <div className="between wrap">
                <h3>トレーダーとの会話を確認</h3>
                <button
                  className="link"
                  onClick={() => go("タスク", "dialogue")}
                >
                  全マップで見る · {conversations.length}件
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
      {p.side &&
        active.some(
          (t) =>
            !t.story &&
            visibleGoals(t, p).some(
              (o) => o.type === "findItem" && !o.maps.length,
            ),
        ) && (
          <div className="panel">
            <h2>どのマップでも探せる物</h2>
            {active
              .filter((t) => !t.story)
              .flatMap((t) =>
                visibleGoals(t, p)
                  .filter((o) => o.type === "findItem" && !o.maps.length)
                  .map((o) => (
                    <div className="line" key={uid(t, o)}>
                      <button className="link" onClick={() => openTask(t.id)}>
                        {t.name}
                      </button>
                      　{o.text} · 残り {remaining(p, t, o)}{" "}
                      {o.fir ? "FIR" : ""}
                    </div>
                  )),
              )}
          </div>
        )}
      {active.some((t) => t.story) && p.story && (
        <div className="panel">
          <h2>ストーリーの次の行動</h2>
          {active
            .filter((t) => t.story)
            .map((t) => (
              <button key={t.id} onClick={() => openTask(t.id)}>
                {t.name}　{visibleGoals(t, p)[0]?.text || "進捗を確認"}
              </button>
            ))}
        </div>
      )}
    </>
  );
}
function EntryList() {
  const { plan, entries, choose, openTask, p } = useStore();
  return (
    <>
      {plan.entries.map(({ task: t, goals, access }) => (
        <div className="entry" key={t.id}>
          <label>
            <input
              type="checkbox"
              aria-label={t.name + " を出撃対象にする"}
              checked={entries.some((e) => e.task === t)}
              onChange={() => choose(t.id)}
            />
          </label>
          <div>
            <button className="link" onClick={() => openTask(t.id)}>
              {t.name} {t.story ? " · ストーリー" : ""}
            </button>
            {goals.some((o) => goalKeys(o, plan.map.id).length) && (
              <AccessBadge access={access} />
            )}
            {goals.map((o) => (
              <React.Fragment key={o.id}>
                <p className={o.optional ? "optional" : undefined}>
                  {o.optional && "任意 · "}
                  {o.text} {o.count > 1 && " · 残り " + remaining(p, t, o)}
                </p>
                <GoalKeys goal={o} map={plan.map.id} />
              </React.Fragment>
            ))}
          </div>
        </div>
      ))}
      {!plan.count && (
        <p className="hint">
          {plan.candidates.length
            ? "「所持鍵のみ」で絞り込んでいます。"
            : "このマップで進められる目標はまだありません。"}
        </p>
      )}
    </>
  );
}
function TaskRow({
  t,
  check,
  location,
}: {
  t: Task;
  check?: React.ReactNode;
  location?: string;
}) {
  const { p, c, openTask, set } = useStore(),
    { state, reasons } = gate(t, p, c);
  const maps = [...new Set(t.objectives.flatMap((o) => o.maps))]
    .map((id) => c.maps.find((m) => m.id === id)?.name)
    .filter(Boolean);
  return (
    <div className="taskrow">
      {check}
      <button
        className={location ? "taskname by-location" : "taskname"}
        onClick={() => openTask(t.id)}
      >
        <span>
          <b>
            {t.name} {unlocksRef(t) && <small className="gold">Ref解放</small>}{" "}
            {t.announced && <small className="gold">先行登録</small>}{" "}
            {t.kappa && <small className="gold">Kappa</small>}
          </b>
          <small>
            {c.traders[t.trader] || "Story"}　Lv.{t.min || "—"}　
            {maps.length > 0 && (!location || !maps.includes(location)) && (
              <>
                {" · "}
                {maps.slice(0, 3).join(" / ")}
                {maps.length > 3 ? " …" : ""}
              </>
            )}
            {state === "check" && reasons.includes(dialogueReason) && (
              <span className="gold"> · 会話を確認</span>
            )}
          </small>
        </span>
        {location && <span className="task-location">{location}</span>}
      </button>
      <span className={"pill " + state} title={reasons.join(" / ")}>
        {labels[state]}
      </span>
      {state !== "complete" && (
        <button
          onClick={() =>
            set(mark(p, t.id, state === "active" ? "complete" : "active"))
          }
        >
          {state === "active" ? "完了" : "進行中に"}
        </button>
      )}
      <button aria-label={t.name + " の詳細"} onClick={() => openTask(t.id)}>
        <ChevronRight size={15} />
      </button>
    </div>
  );
}
function Tasks({
  initial,
  order,
  onOrder,
}: {
  initial: string;
  order: TaskOrder;
  onOrder: (value: TaskOrder) => void;
}) {
  const { p, c, set, openTask } = useStore();
  const unlock = c.tasks.find(unlocksRef);
  const [q, setQ] = useState(""),
    [filter, filterBy] = useState(initial),
    [trader, byTrader] = useState(""),
    [map, byMap] = useState(""),
    [kappa, toggle] = useState(false),
    [checked, pick] = useState<string[]>([]),
    [limit, more] = useState(60);
  const matches = c.tasks.filter(
    (t) =>
      !t.story &&
      contains(
        t.name +
          " " +
          t.en +
          " " +
          c.traders[t.trader] +
          (t === unlock ? " Ref解放 Ref開放 レフ解放" : "") +
          (t.seasonal ? " シーズン" : "") +
          (t.id.startsWith("untar-") ? " UNTAR Control" : "") +
          (t.id === "untar-elements" ? " WINTER DROPS 2027" : ""),
        q,
      ),
  );
  const filtered = matches.filter(
    (t) =>
      (!kappa || t.kappa) &&
      (!trader || t.trader === trader) &&
      (!map || t.objectives.some((o) => o.maps.includes(map))) &&
      (!filter ||
        (filter === "seasonal"
          ? t.seasonal
          : filter === "dialogue"
            ? needsDialogue(t, p, c)
            : gate(t, p, c).state === filter)),
  );
  const rows = orderTasks(filtered, c, p, order);
  const hidden = matches.length - filtered.length;
  function clearFilters() {
    filterBy("");
    byTrader("");
    byMap("");
    toggle(false);
    more(60);
  }
  const pre = ancestors(c.tasks, p, checked);
  function bulk(state: State, include: boolean) {
    let next = p;
    if (include) for (const id of pre) next = mark(next, id, "complete", 0);
    for (const id of checked) next = mark(next, id, state, 0);
    set(next);
    pick([]);
  }
  return (
    <div className="panel">
      <div className="row wrap">
        <SearchBox q={q} setQ={setQ} placeholder="日本語・英語で検索" />
        <select
          aria-label="トレーダー"
          value={trader}
          onChange={(e) => byTrader(e.target.value)}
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
          onChange={(e) => byMap(e.target.value)}
        >
          <option value="">全マップ</option>
          {c.maps.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <label>
          <input
            type="checkbox"
            checked={kappa}
            onChange={() => toggle(!kappa)}
          />{" "}
          Kappa
        </label>
      </div>
      <div className="row wrap tabs">
        {["", ...statusOptions].map((s) => (
          <button
            aria-pressed={s === filter}
            className={s === filter ? "on" : ""}
            key={s}
            onClick={() => filterBy(s)}
          >
            {labels[s as State] || "すべて"}
          </button>
        ))}
        <button
          aria-pressed={filter === "dialogue"}
          className={filter === "dialogue" ? "on" : ""}
          onClick={() => filterBy("dialogue")}
        >
          会話を確認
        </button>
        {c.tasks.some((t) => t.seasonal) && (
          <button
            aria-pressed={filter === "seasonal"}
            className={filter === "seasonal" ? "on" : ""}
            onClick={() => filterBy("seasonal")}
          >
            シーズン限定
          </button>
        )}
        <small>{filtered.length} 件</small>
      </div>
      <div className="row wrap task-sort" role="group" aria-label="並べ替え">
        <small>並べ替え</small>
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
      <p className="hint">
        左のチェックで一括登録できます。受注可否は推定です。ゲーム内で確認した状態を優先してください。
      </p>
      {!!checked.length && (
        <div className="bulk row wrap">
          <b>{checked.length} 件選択</b>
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
      {rows.slice(0, limit).map(({ task: t, location }) => (
        <TaskRow
          location={location}
          key={t.id}
          t={t}
          check={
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
          }
        />
      ))}
      {limit < filtered.length && (
        <button onClick={() => more(limit + 60)}>
          さらに表示 <ChevronDown size={15} />
        </button>
      )}
    </div>
  );
}
function Story() {
  const { p, c, openTask, set } = useStore();
  const chapters = c.tasks.filter((t) => t.story);
  return (
    <>
      <p className="hint">
        進行中の章の次の目標を出撃に反映します。分岐・会話の順序はゲームで確認し、進行中の目標を手動で追加できます。
      </p>
      {chapters.map((t, i) => {
        const active = p.status[t.id] === "active",
          done = p.status[t.id] === "complete",
          cur = visibleGoals(t, p)[0];
        const n = done
          ? t.objectives.length
          : t.objectives.filter((o) => !remaining(p, t, o)).length;
        return (
          <div key={t.id} className="panel">
            <div className="between">
              <div>
                <small>
                  CHAPTER　{String(i + 1).padStart(2, "0")}　/　{n} of{" "}
                  {t.objectives.length}
                </small>
                <h2>{t.name}</h2>
              </div>
              <div className="row">
                {!active && !done && (
                  <button onClick={() => set(mark(p, t.id, "active"))}>
                    進行中に
                  </button>
                )}
                <button
                  className={active ? "primary" : ""}
                  onClick={() => openTask(t.id)}
                >
                  {done ? "完了済み" : "目標を見る"} <ChevronRight size={15} />
                </button>
              </div>
            </div>
            <progress value={n} max={t.objectives.length} />
            {active && cur && <p>{cur.text}</p>}
          </div>
        );
      })}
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
function Detail({ task: t }: { task: Task }) {
  const { p, c, set, openTask, go, setWeapon, inspect } = useStore();
  const [reveal, show] = useState(false);
  const { state, reasons } = gate(t, p, c);
  const links = c.tasks.filter((x) => x.req.some((r) => r.task === t.id));
  const cur = visibleGoals(t, p);
  const pre = ancestors(c.tasks, p, [t.id]);
  return (
    <>
      <div className="row wrap">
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
            set(mark(p, t.id, (e.target.value as State) || undefined))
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
              set(pre.reduce((a, id) => mark(a, id, "complete", 0), p));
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
            <b>攻略情報をもとに先行登録</b>
            <p>{t.note}</p>
            <small>
              {!t.objectives.length
                ? "目標未確定のため手動記録のみです。"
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
          function update(value: number) {
            set({
              progress: {
                ...p.progress,
                [id]: Math.min(o.count, Math.max(0, value)),
              },
            });
          }
          return (
            <div className="goal" key={id}>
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
                      value={n}
                      onChange={(e) => update(+e.target.value)}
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
      {(!t.story || reveal) && (
        <>
          <h3>前提 → {t.name} → 後続</h3>
          <div className="row wrap">
            {t.req.map((r) => (
              <button key={r.task} onClick={() => openTask(r.task)}>
                ← {c.tasks.find((a) => a.id === r.task)?.name || "不明"}
              </button>
            ))}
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
function Raid() {
  const { p, c, entries, plan, set, go, setWeapon } = useStore();
  const { goods, conflicts, guns } = pack(entries, p, plan.map.id);
  const [finish, showFinish] = useState(false);
  const name = (id: string) => c.items[id]?.short || id;
  return (
    <>
      <Controls />
      <div className="between wrap">
        <h2>
          {plan.map.name}　<small>{entries.length} タスク選択</small>
        </h2>
        <div className="row">
          <button onClick={() => go("マップ")}>
            <MapIcon size={16} /> 地図を開く
          </button>
          <button
            className="primary"
            disabled={!entries.length}
            onClick={() => showFinish(true)}
          >
            <Flag size={15} /> レイド結果を記録
          </button>
        </div>
      </div>
      <KeyOverview />
      {conflicts.map((s) => (
        <div className="warn" key={s}>
          <AlertTriangle size={16} /> {s}
        </div>
      ))}
      <div className="columns">
        <div className="panel">
          <h2>今回の目標</h2>
          <EntryList />
          <button onClick={() => go("タスク")}>タスク管理へ</button>
        </div>
        <div className="panel">
          <h2>
            <Backpack /> 必須品と条件
          </h2>
          <p className="hint">
            各タスクの指定品のみ。候補から選ぶ場合は「/」、同時装備は「+」で表示します。
          </p>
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
            return (
              <div className="goal" key={k}>
                <label className="row">
                  <input
                    type="checkbox"
                    checked={p.packed.includes(k)}
                    onChange={() =>
                      set({
                        packed: p.packed.includes(k)
                          ? p.packed.filter((a) => a !== k)
                          : [...p.packed, k],
                      })
                    }
                  />
                  <span className="grow">
                    <small>
                      {v.kind}　{v.source.join(" · ")}{" "}
                      {isKey && (held.length ? " · 所持" : " · 未所持")}
                    </small>
                    <span className="clamp">{display}</span>
                    {v.n > 1 && <b> × {v.n}</b>}
                  </span>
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
          {!goods.length && (
            <p className="hint">取得したデータに必須品の指定はありません。</p>
          )}
          {guns && guns.length > 0 && (
            <p className="hint">共通武器候補　{guns.map(name).join(" / ")}</p>
          )}
          <button onClick={() => set({ packed: [] })}>
            チェックをリセット
          </button>
        </div>
      </div>
      {finish && (
        <Modal title="レイド結果" close={() => showFinish(false)}>
          <Report close={() => showFinish(false)} />
        </Modal>
      )}
    </>
  );
}
function Report({ close }: { close: () => void }) {
  const { p, entries, set, go } = useStore();
  const [outcome, result] = useState<Result>("生還"),
    [changes, edit] = useState<Record<string, number>>({});
  return (
    <>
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
        ゲームに反映された今回分だけを記録します。生還以外の回収・脱出はタスク詳細で個別に調整してください。タスク自体の完了は報告後に登録できます。
      </p>
      {entries.map(({ task: t, goals }) => (
        <div key={t.id}>
          <h3>{t.name}</h3>
          {goals.map((o) => {
            const id = uid(t, o),
              max = remaining(p, t, o),
              skip =
                outcome !== "生還" &&
                ["findQuestItem", "findItem", "extract"].includes(o.type);
            return (
              <div key={id} className="line row">
                <span className="grow">{o.text}</span>
                {skip ? (
                  <small>要再確認</small>
                ) : max === 1 ? (
                  <input
                    type="checkbox"
                    aria-label={t.name + " " + o.text + " を達成"}
                    checked={!!changes[id]}
                    onChange={(e) =>
                      edit({ ...changes, [id]: +e.target.checked })
                    }
                  />
                ) : (
                  <>
                    <input
                      type="number"
                      aria-label={t.name + " " + o.text + " の今回の達成数"}
                      value={changes[id] || 0}
                      min={0}
                      max={max}
                      onChange={(e) =>
                        edit({
                          ...changes,
                          [id]: Math.min(max, Math.max(0, +e.target.value)),
                        })
                      }
                    />{" "}
                    / {max}
                  </>
                )}
              </div>
            );
          })}
        </div>
      ))}
      <button
        className="primary"
        onClick={() => {
          set(settle(p, entries, changes, outcome));
          close();
          go("次の出撃");
        }}
      >
        記録して次の出撃へ <ArrowRight size={16} />
      </button>
    </>
  );
}
function Ammo() {
  const { c, p, weapon, setWeapon, inspect, openTask } = useStore();
  const [caliber, filter] = useState(""),
    [q, setQ] = useState(""),
    [buy, only] = useState(false),
    [compare, select] = useState<string[]>([]),
    [sort, order] = useState<"damage" | "penetrationPower" | "initialSpeed">(
      "penetrationPower",
    );
  const ammo = Object.values(c.items).filter((x) => x.ammo);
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
    .sort((a, b) => b.ammo![sort] - a.ammo![sort]);
  return (
    <div className="panel">
      <div className="row wrap">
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
          {Object.values(c.items)
            .filter((i) => i.allowed?.length)
            .sort((a, b) => a.short.localeCompare(b.short))
            .map((i) => (
              <option key={i.id} value={i.id}>
                {i.short}
              </option>
            ))}
        </select>
        <label>
          <input type="checkbox" checked={buy} onChange={() => only(!buy)} />{" "}
          購入条件を満たす
        </label>
      </div>
      <p className="hint">
        比較する弾を最大4つ選択。貫通・威力・初速の列名で並べ替え。購入判定には設定で登録したLLと完了タスクを使用します。
      </p>
      {!!compare.length && (
        <div className="comparison">
          <div className="between">
            <h3>アーマー別の目安</h3>
            <button onClick={() => select([])}>比較解除</button>
          </div>
          {compare.map((id) => {
            const i = c.items[id],
              a = i.ammo!;
            return (
              <div className="line row wrap" key={id}>
                <b className="grow">{i.short}</b>
                <span>
                  貫通 {a.penetrationPower} / 威力 {a.damage}
                </span>
                {[1, 2, 3, 4, 5, 6].map((n) => (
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
                    C{n}{" "}
                    {a.penetrationPower >= n * 10
                      ? "○"
                      : a.penetrationPower >= n * 10 - 5
                        ? "△"
                        : "–"}
                  </span>
                ))}
              </div>
            );
          })}
          <p className="hint">
            貫通値がクラス×10以上なら○、5以内の不足なら△。実際の貫通確率ではなく比較用の目安です。
          </p>
        </div>
      )}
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
                <th key={key}>
                  <button className="link" onClick={() => order(key)}>
                    {title}
                    {key === sort ? " ↓" : ""}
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
                <tr key={i.id}>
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
                  <td className="gold">{a.penetrationPower}</td>
                  <td>
                    {a.damage}
                    {a.projectileCount > 1 && " × " + a.projectileCount}
                  </td>
                  <td>{a.initialSpeed} m/s</td>
                  <td>{a.recoilModifier}</td>
                  <td>{i.price ? num(i.price) + " ₽" : "—"}</td>
                  <td>
                    {i.offers.map((o, j) => (
                      <div key={j}>
                        {c.traders[o.trader]} LL{o.minTraderLevel} · {o.price}{" "}
                        {o.currency}{" "}
                        {o.taskUnlock && (
                          <button
                            className="link"
                            onClick={() => openTask(o.taskUnlock!)}
                          >
                            {c.tasks.find((t) => t.id === o.taskUnlock)?.name ||
                              "解放条件"}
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
    </div>
  );
}
function Items({ initial }: { initial: string }) {
  const { c, p, inspect } = useStore();
  const [q, setQ] = useState(""),
    [filter, change] = useState(initial || "必要品"),
    [limit, more] = useState(80);
  const needs = new Map<string, string[]>();
  for (const t of c.tasks.filter((t) => p.status[t.id] === "active")) {
    const note = (id: string, txt: string) =>
      needs.set(id, [...new Set([...(needs.get(id) || []), txt])]);
    for (const o of visibleGoals(t, p)) {
      if (o.optional) continue;
      for (const { ids, kind } of goalKeys(o)) {
        if (filter === "必要品" && kind === "場所次第") continue;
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
  const rows = Object.values(c.items).filter(
    (i) =>
      contains(i.en + " " + i.short + " " + i.name, q) &&
      (filter === "すべて" ||
        (filter === "鍵" && i.key) ||
        (filter === "必要品" && needs.has(i.id)) ||
        (filter === "所持鍵" && p.keys.includes(i.id))),
  );
  return (
    <div className="panel">
      <div className="row wrap">
        <SearchBox
          q={q}
          setQ={setQ}
          placeholder={
            filter === "入手リスト"
              ? "鍵・マップ・タスク名…"
              : "アイテム名、鍵の名前…"
          }
        />
        {["必要品", "鍵", "所持鍵", "入手リスト", "すべて"].map((k) => (
          <button
            aria-pressed={filter === k}
            className={filter === k ? "on" : ""}
            onClick={() => change(k)}
            key={k}
          >
            {k}
          </button>
        ))}
      </div>
      {filter === "入手リスト" ? (
        <KeyShopping query={q} />
      ) : (
        <>
          <p className="hint">
            {rows.length} 件　所持鍵 {p.keys.length}{" "}
            種類。「所持」にチェックを入れると、次の出撃とマップの件数に反映されます。今後必要な鍵は「入手リスト」で確認できます。
          </p>
          {rows.slice(0, limit).map((i) => (
            <div className="line between" key={i.id}>
              <div>
                <button className="link" onClick={() => inspect(i.id)}>
                  {i.name}
                </button>
                <small>
                  {i.en}　{needs.get(i.id)?.join(" / ")}
                </small>
              </div>
              {i.key && <KeyCheck id={i.id} />}
            </div>
          ))}
          {limit < rows.length && (
            <button onClick={() => more(limit + 80)}>さらに表示</button>
          )}
        </>
      )}
    </div>
  );
}
function ItemPanel({ id }: { id: string }) {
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
      <div className="row">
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
          <h3>対応武器</h3>
          <p>
            {Object.values(c.items)
              .filter((i) => i.allowed?.includes(id))
              .map((i) => i.short)
              .join(" / ") || "データなし"}
          </p>
        </>
      )}
      <h3>関連タスク</h3>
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
function Faction() {
  const { p, set } = useStore();
  return (
    <select
      aria-label="陣営"
      value={p.faction}
      onChange={(e) => set({ faction: e.target.value as Profile["faction"] })}
    >
      <option>USEC</option>
      <option>BEAR</option>
    </select>
  );
}
function SeasonCopy({
  source,
  copy,
}: {
  source?: Profile;
  copy: (profile: Profile) => Promise<void>;
}) {
  const { p, c, busy } = useStore();
  const [message, notify] = useState("");
  if (!source)
    return (
      <div className="panel">
        <h2>通常 PvP からの引き継ぎ</h2>
        <p>
          このブラウザまたはアプリには通常 PvP
          の記録がありません。記録した環境で開いてください。
        </p>
      </div>
    );
  const { profile, copied, kept, missing, changed } = seasonCopy(c, source, p);
  const counts = `追加 ${copied}件　記録済み ${kept}件　対象外 ${missing}件`;
  const player = `コピー後　Lv.${profile.level} / ${profile.faction} / Prestige ${profile.prestige} / 所持鍵 ${profile.keys.length}個`;
  async function run() {
    if (
      !confirm(
        [
          `通常 PvP から今季（${c.seasonName || c.season}）にコピーしますか？`,
          counts,
          player,
          "元の記録と今季の記録済みタスクは残ります。直前の全モードを端末に退避します（前回の退避分は置き換わります）。",
        ].join("\n"),
      )
    )
      return;
    try {
      await copy(profile);
      notify(`コピーしました。タスク・ストーリーを ${copied} 件追加しました。`);
    } catch (e) {
      notify("コピーできませんでした。進捗は変更していません。 " + String(e));
    }
  }
  return (
    <div className="panel">
      <h2>通常 PvP からの引き継ぎ　{c.seasonName}</h2>
      <p>
        共通のタスクとストーリーの進捗をコピーします。今季に記録済みのタスクはそのまま残し、プレイヤー情報・トレーダーの未設定分と所持鍵も引き継ぎます。通常
        PvP は変わりません。
      </p>
      <p>{counts}</p>
      <p>{player}</p>
      <button className="primary" disabled={busy || !changed} onClick={run}>
        通常 PvP からコピー
      </button>
      <p role="status">
        {message ||
          (busy
            ? "シーズンを確認中…"
            : !changed
              ? "新たにコピーできる記録はありません。"
              : "")}
      </p>
    </div>
  );
}

function Settings() {
  const { p, c, mode, set, importProgress, backup, refresh, busy } = useStore();
  const [message, notify] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  async function load(file: File) {
    notify("読み込み中…");
    try {
      notify(await importProgress(file));
    } catch (e) {
      notify("取り込み失敗　" + String(e));
    }
  }
  async function recovery() {
    try {
      const raw = await get("profiles:previous");
      if (!raw) {
        notify("退避データはありません");
        return;
      }
      exportFile(readBackup(raw), "EFT-before-import");
      notify("退避データをJSONで書き出しました");
    } catch {
      notify("退避データを読み取れませんでした");
    }
  }
  return (
    <>
      <div className="panel">
        <h2>プレイヤー</h2>
        <div className="row wrap">
          <Faction />
          <label>
            Prestige{" "}
            <input
              type="number"
              min={0}
              value={p.prestige}
              onChange={(e) =>
                set({ prestige: Math.max(0, Math.floor(+e.target.value)) })
              }
            />
          </label>
          <span>
            {modes[mode]}　{c.seasonName || c.season || ""}
          </span>
        </div>
        <h3>トレーダー</h3>
        <div className="traders">
          {Object.entries(c.traders)
            .filter(([id]) => id !== "unconfirmed")
            .map(([id, name]) => (
              <div key={id} className="row">
                <b className="grow">{name}</b>
                {(["ll", "rep"] as const).map((k) => (
                  <label key={k}>
                    {k === "ll" ? "LL" : "信頼度"}{" "}
                    <input
                      type="number"
                      min={k === "ll" ? 1 : undefined}
                      max={k === "ll" ? 4 : undefined}
                      step={k === "ll" ? 1 : 0.01}
                      placeholder="—"
                      value={p[k][id] ?? ""}
                      onChange={(e) => {
                        const next = { ...p[k] };
                        if (e.target.value === "") delete next[id];
                        else next[id] = +e.target.value;
                        set({ [k]: next });
                      }}
                    />
                  </label>
                ))}
              </div>
            ))}
        </div>
      </div>
      <div className="panel" id="backup-panel">
        <h2>バックアップと復元</h2>
        <p>
          {web
            ? "Windows版から移すには、Windows版の設定で「JSONで保存」を押し、ここで「読み込む」を選びます。自動同期はありません。"
            : "進捗は端末内で保存します。"}
          復元は全モードを置き換えます。TarkovTrackerの対応形式からは現在のモードの完了・失敗のみ取り込めます。
        </p>
        <div className="row wrap">
          <button onClick={backup}>
            <Download size={15} /> JSONで保存
          </button>
          <button onClick={() => fileInput.current?.click()}>
            <Upload size={15} /> 読み込む
          </button>
          <input
            ref={fileInput}
            hidden
            type="file"
            accept=".json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void load(f);
              e.target.value = "";
            }}
          />
          <button onClick={recovery}>取り込み前のJSONを保存</button>
          <button
            className="danger"
            onClick={() => {
              if (
                confirm(modes[mode] + " の現在の進捗と設定を初期化しますか？")
              )
                set(fresh());
            }}
          >
            このモードを初期化
          </button>
        </div>
        <p role="status">{message}</p>
      </div>
      <div className="panel">
        <h2>データとクレジット</h2>
        <p role="status">
          {c.seasonName || modes[mode]} · サブクエスト{" "}
          {c.tasks.filter((t) => !t.story && !t.announced).length}件
          {c.tasks.some((t) => t.announced) &&
            " ＋ 先行登録 " + c.tasks.filter((t) => t.announced).length + "件"}
          <br />
          最終取得　{new Date(c.updated).toLocaleString("ja-JP")}
        </p>
        <p>
          {web ? "Web 版 v0.2.16" : "Windows 版 v0.1.2"}
          　非公式の無料ファンツールです。Battlestate Games
          との提携はありません。
        </p>
        <p>
          進捗・解放条件・地図は推定を含みます。ゲーム内の表示を優先してください。章データは英語を含みます。ストーリー資料日{" "}
          {c.storyDate?.slice(0, 10) || "不明"}
        </p>
        <div className="row wrap">
          {[
            ["tarkov.dev", "https://tarkov.dev/api"],
            [
              "地図 · Shebuka 他",
              "https://github.com/the-hideout/tarkov-dev-svg-maps",
            ],
            [
              "CC BY-NC-SA 4.0",
              "https://creativecommons.org/licenses/by-nc-sa/4.0/",
            ],
            [
              "章 · szepiz / TarkovTracker",
              "https://github.com/szepiz/tarkov-quest-data",
            ],
            ["GitHub", "https://github.com/Jingliumain/eft-raid-planner"],
          ].map(([title, url]) => (
            <button key={title} onClick={() => external(url)}>
              {title}
            </button>
          ))}
          <button disabled={busy} onClick={refresh}>
            {busy ? "更新中…" : "データ更新"}
          </button>
        </div>
      </div>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
