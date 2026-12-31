import { useEffect, useMemo, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { ArrowRight, CheckCircle2, Undo2, X } from "lucide-react";
import {
  modes,
  plans,
  selectedEntries,
  fresh,
  reconcile,
  defaultTaskOrder,
  readTaskOrder,
  type Profile,
  type Mode,
  type Catalog,
} from "./model";
import {
  get,
  put,
  fetchCatalog,
  readBackup,
  readCatalog,
  type Archive,
} from "./data";
import { profileStore, SaveConflict } from "./storage";
import { saveQueue, trackerProfile, exportFile, preview } from "./backup";
import { useWebApp, WebSettings, WebStatus } from "./web";
import { withFailedRetreat } from "./failedRetreat";
import { seasonProgress, withSeasonTasks } from "./season";
import { withKeyRules } from "./keyRules";
import {
  type Page,
  type Destination,
  type MapTarget,
  type MapMemory,
  Ctx,
  noFilters,
} from "./store";
import { Navigation, Header } from "./Navigation";
import { Controls, HelpButton, Modal } from "./ui";
import { Home, Raid, Report } from "./Planner";
import { Tasks, Story, Detail } from "./Tasks";
import { MapView } from "./Map";
import { Ammo, Items, ItemPanel } from "./Reference";
import { SeasonCopy, Settings } from "./Settings";
import "./style.css";
import "./planner.css";
import "./tasks.css";
import "./map.css";
import "./reference.css";

const profiles = profileStore();
const queueSave = saveQueue(profiles.write);
// Avoid a prompt on normal navigation. Warn only if the player closes
// or reloads the web app while a queued profile write is still pending.
function useProgressSave() {
  const [slow, setSlow] = useState(false);
  const pending = useRef(0);
  async function save(
    next: Archive,
    previous?: Archive,
    recovery?: "previous" | "reset",
  ) {
    const guard = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", guard);
    pending.current++;
    const timer = window.setTimeout(() => setSlow(true), 350);
    try {
      await queueSave(next, previous, recovery);
    } finally {
      clearTimeout(timer);
      window.removeEventListener("beforeunload", guard);
      if (--pending.current === 0) setSlow(false);
    }
  }
  return { slow, save };
}

function App() {
  const { slow, save } = useProgressSave();
  const app = useWebApp();
  const [mode, changeMode] = useState<Mode>("regular"),
    [rawCatalog, setCatalog] = useState<Catalog>(),
    [archive, setArchive] = useState<Archive>(),
    [nonce, setNonce] = useState(0),
    [busy, setBusy] = useState(true),
    [loading, setLoading] = useState<{ loaded: number; total: number }>(),
    [error, setError] = useState(""),
    [saveError, setSaveError] = useState("");
  const [page, setPage] = useState<Page>("次の出撃"),
    [order, setOrder] = useState(defaultTaskOrder),
    [filters, setFilters] = useState(noFilters),
    [planFilters, setPlanFilters] = useState<typeof noFilters>(),
    [briefing, setBriefing] = useState(false),
    [target, setTarget] = useState<MapTarget>(),
    [finish, showFinish] = useState(false),
    [collapsed, collapse] = useState(false),
    [notice, notify] = useState<{
      message: string;
      before: Profile;
      after: Archive;
      key: string;
    }>(),
    [task, openTask] = useState(""),
    [weapon, setWeapon] = useState(""),
    [item, inspect] = useState("");
  const mapMemory = useRef<MapMemory>(undefined);
  function go(page: Page, destination?: Destination) {
    setPage(page);
    // Looking for additions to the plan must not replace the user's catalogue search.
    setPlanFilters(
      destination === "here" ? { ...noFilters, map: plan.map.id } : undefined,
    );
    if (
      page === "タスク" &&
      typeof destination === "string" &&
      destination !== "here"
    ) {
      setFilters({ ...noFilters, state: destination });
    }
    setTarget(typeof destination === "object" ? destination : undefined);
    setBriefing(destination === "briefing");
    openTask("");
    inspect("");
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => notify(undefined), 9000);
    return () => window.clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    const search = (event: KeyboardEvent) => {
      if (
        event.key !== "/" ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.isComposing ||
        document.querySelector("dialog[open]") ||
        (event.target instanceof HTMLElement &&
          event.target.closest("input,textarea,select,[contenteditable]"))
      )
        return;
      const input =
        document.querySelector<HTMLInputElement>("main .search input");
      if (input) {
        event.preventDefault();
        input.focus();
        input.select();
      }
    };
    document.addEventListener("keydown", search);
    return () => document.removeEventListener("keydown", search);
  }, []);
  const [importing, setImporting] = useState(false);
  const previous = useRef(0);
  useEffect(() => {
    (async () => {
      try {
        const [auth, last, sort, menu] = await Promise.all([
          profiles.load(),
          get("mode"),
          get("taskOrder").catch(() => undefined),
          get("navCompact").catch(() => undefined),
        ]);
        setOrder(readTaskOrder(sort));
        collapse(menu === "1");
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
    setLoading(undefined);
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
          const next = await fetchCatalog(
            mode,
            old,
            old
              ? undefined
              : (loaded, total) => {
                  if (live) setLoading({ loaded, total });
                },
          );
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
  const current = ranked.find((a) => a.map.id === p.map) || ranked[0];
  const entries = useMemo(
    () => (current ? selectedEntries(current, p.chosen) : []),
    [current, p.chosen],
  );
  useEffect(() => {
    setFilters(noFilters);
    setPlanFilters(undefined);
    mapMemory.current = undefined;
    showFinish(false);
    setBriefing(false);
    setTarget(undefined);
    notify(undefined);
  }, [key]);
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
        <img alt="" src={import.meta.env.BASE_URL + "mark.svg"} />
        <h1>EFT Raid Planner</h1>
        <div className="row">
          {selector}
          <HelpButton />
        </div>
        <p role="status">
          {busy
            ? loading
              ? "データを取得中 " + loading.loaded + " / " + loading.total
              : "タスクとマップを準備しています…"
            : error || "データなし"}
        </p>
        {busy && (
          <progress
            aria-label="データ取得"
            value={loading?.loaded}
            max={loading?.total}
          />
        )}
        {!busy && (
          <button onClick={() => (ready ? refresh() : location.reload())}>
            再試行
          </button>
        )}
      </div>
    );
  const c = catalog;
  const plan = current;
  function withProfile(profile: Profile): Archive {
    return { version: 1, profiles: { ...archive!.profiles, [key]: profile } };
  }
  function set(changes: Partial<Profile>, message?: string) {
    const next = withProfile(reconcile(c, p, { ...p, ...changes }));
    notify(message ? { message, before: p, after: next, key } : undefined);
    persist(next);
  }
  function persist(next: Archive) {
    setArchive(next);
    void save(next)
      .then(() => setSaveError(""))
      .catch((error) =>
        setSaveError(
          error instanceof SaveConflict
            ? error.message
            : "進捗を保存できません。設定からバックアップしてください。",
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
  // Reset and undo replace an entire profile. Only dismiss the previous
  // state after commit, including when the player immediately reloads.
  async function replaceProfile(action: "reset" | "undo") {
    if (importing || (action === "undo" && !notice)) return;
    const reset = action === "reset";
    const next = withProfile(reset ? fresh() : notice!.before);
    setImporting(true);
    try {
      await save(next, reset ? withProfile(p) : undefined, "reset");
      setArchive(next);
      setSaveError("");
      notify(
        reset
          ? {
              message: modes[mode] + " の進捗を初期化しました",
              before: p,
              after: next,
              key,
            }
          : undefined,
      );
    } catch (error) {
      setSaveError(
        error instanceof SaveConflict
          ? error.message
          : "保存できませんでした。進捗は変更していません。",
      );
    } finally {
      setImporting(false);
    }
  }
  async function copyRegular(profile: Profile) {
    if (
      mode !== "pvp-season" ||
      !c.season ||
      !archive?.profiles.regular ||
      busy
    )
      throw Error("シーズンと通常 PvP の記録を確認してください。");
    notify(undefined);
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
      await save(next, archive);
      setFilters(noFilters);
      mapMemory.current = undefined;
      setArchive(next);
      setSaveError("");
    } finally {
      setImporting(false);
    }
  }
  async function importProgress(file: File) {
    notify(undefined);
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
        await save(next, before);
      } catch (error) {
        if (error instanceof SaveConflict) throw error;
        throw Error("保存できなかったため、進捗は変更していません。");
      }
      setFilters(noFilters);
      mapMemory.current = undefined;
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
    reset: () => replaceProfile("reset"),
    backup,
    refresh,
    busy,
    inspect,
    briefing,
    setBriefing,
    report: () => showFinish(true),
    target,
    mapMemory,
  };
  const detail = c.tasks.find((t) => t.id === task);
  // Avoid covering a floor control or an objective when entering the map.
  const feedback = !briefing &&
    notice &&
    notice.after === archive &&
    notice.key === key &&
    !detail &&
    !item &&
    !finish && (
      <div className={page === "マップ" ? "map-feedback" : "toast"}>
        <CheckCircle2 size={19} />
        <span role="status">{notice.message}</span>
        <button
          title={notice.message + " · 元に戻す"}
          aria-label="元に戻す"
          disabled={importing}
          onClick={() => void replaceProfile("undo")}
        >
          <Undo2 size={16} />
          <b>元に戻す</b>
        </button>
        <button aria-label="通知を閉じる" onClick={() => notify(undefined)}>
          <X size={15} />
        </button>
      </div>
    );
  return (
    <Ctx.Provider value={value}>
      <div
        className={
          "shell" +
          (collapsed ? " collapsed" : "") +
          (briefing ? " in-raid" : "")
        }
      >
        <Navigation
          page={page}
          app={app}
          importing={importing}
          collapsed={collapsed}
          toggle={() => {
            collapse(!collapsed);
            void put("navCompact", collapsed ? "0" : "1").catch(() =>
              setSaveError("メニュー設定の保存に失敗しました"),
            );
          }}
        />
        <main inert={importing}>
          {!briefing && (
            <Header
              page={page}
              selector={selector}
              profileId={key}
              feedback={page === "マップ" ? feedback : undefined}
            />
          )}
          <section
            id="content"
            tabIndex={-1}
            className={page === "マップ" ? "content map-page" : "content"}
            key={page + key}
          >
            <WebStatus app={app} />
            {(saveError || error || c.warnings.length > 0) && (
              <div role="alert" className="warn">
                {[saveError, error, ...c.warnings].filter(Boolean).join(" / ")}
              </div>
            )}
            {page === "次の出撃" ? (
              <Home />
            ) : page === "タスク" ? (
              <Tasks
                key={planFilters ? "plan" : "catalog"}
                forPlan={!!planFilters}
                filters={planFilters ?? filters}
                setFilters={planFilters ? setPlanFilters : setFilters}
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
            ) : page === "アイテム" || page === "鍵" ? (
              <Items keysOnly={page === "鍵"} />
            ) : (
              <Settings>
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
                <WebSettings app={app} />
              </Settings>
            )}
          </section>
        </main>
        {slow && (
          <div role="status" className="saving">
            進捗を保存中…
          </div>
        )}
        {page !== "マップ" && feedback}
      </div>
      {finish && (
        <Modal kind="report" title="レイド結果" close={() => showFinish(false)}>
          <Report close={() => showFinish(false)} />
        </Modal>
      )}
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

createRoot(document.getElementById("root")!).render(<App />);
