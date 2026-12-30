import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  Pause,
  Play,
  Sun,
  X,
  ListChecks,
  MonitorPlay,
} from "lucide-react";
import { goalKeys, haveKey, pack, remaining, splitSupplies } from "./model";
import type { Floor } from "./floors";
import { colors, type Pin } from "./route";
import { useStore } from "./store";

// Never hold the screen on unless the player asks for it. A hidden tab may
// lose its lock, so reacquire on return only while the display is still open.
function KeepScreenOn() {
  const [wanted, want] = useState(false);
  const [held, hold] = useState(false);
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (!wanted) return;
    let closed = false,
      pending = false,
      lock: WakeLockSentinel | undefined;
    async function acquire() {
      if (
        pending ||
        closed ||
        document.visibilityState !== "visible" ||
        (lock && !lock.released)
      )
        return;
      pending = true;
      try {
        const result = await navigator.wakeLock.request("screen");
        if (closed) {
          void result.release();
          return;
        }
        lock = result;
        hold(true);
        lock.addEventListener("release", () => {
          if (!closed && lock === result) hold(false);
        });
      } catch {
        if (!closed) {
          fail(true);
          want(false);
        }
      } finally {
        pending = false;
      }
    }
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      closed = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release();
      hold(false);
    };
  }, [wanted]);
  useEffect(() => {
    if (!failed) return;
    const timer = window.setTimeout(() => fail(false), 5000);
    return () => clearTimeout(timer);
  }, [failed]);
  if (!navigator.wakeLock) return null;
  const status = failed
    ? "維持できません"
    : held
      ? "画面維持中"
      : wanted
        ? "維持待機中"
        : "画面を維持";
  return (
    <button
      aria-label={status + " · 画面のスリープを防ぐ"}
      aria-pressed={wanted}
      title={
        failed
          ? "画面を維持できませんでした。端末の省電力設定を確認してください。"
          : "レイド表示中に画面のスリープを防ぐ"
      }
      onClick={() => {
        fail(false);
        want(!wanted);
      }}
    >
      <Sun size={18} />
      <span className={failed ? "lock-error" : undefined} role="status">
        {status}
      </span>
    </button>
  );
}

export function BriefingHeader() {
  const { plan, entries, report, setBriefing } = useStore();
  useEffect(() => {
    const exit = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !document.fullscreenElement &&
        !document.querySelector("dialog[open],.leaflet-popup")
      )
        setBriefing(false);
    };
    document.addEventListener("keydown", exit);
    return () => document.removeEventListener("keydown", exit);
  }, [setBriefing]);
  return (
    <div className="brief-header between">
      <div className="row">
        <MonitorPlay size={23} />
        <h1>{plan.map.name}</h1>
        <span>
          {entries.length} タスク　
          {entries.reduce((n, e) => n + e.goals.length, 0)} 目標
        </span>
      </div>
      <div className="row">
        <KeepScreenOn />
        <button
          className="primary"
          aria-label="レイド結果を記録"
          disabled={!entries.length}
          onClick={report}
        >
          <Flag size={16} />
          <span>レイド結果を記録</span>
          <b aria-hidden="true">結果</b>
        </button>
        <button
          onClick={() => setBriefing(false)}
          aria-label="レイド表示を終了"
          title="レイド表示を終了（Esc）"
        >
          <X size={18} />
          <span>終了</span>
        </button>
      </div>
    </div>
  );
}

export function BriefGoals({
  data,
  levels,
  focus,
}: {
  data: Pin[];
  levels: Floor[];
  focus: (pin: Pin, n: number) => void;
}) {
  const { p, c, plan, entries } = useStore();
  const track = useRef<HTMLDivElement>(null);
  const [total, pages] = useState(1);
  const [current, move] = useState(0);
  const [auto, cycle] = useState(
    () => !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const index = Math.min(current, total - 1);
  // CSS columns paginate variable-height Japanese text without shrinking
  // the type or moving the map. Keep short tasks together across columns.
  useLayoutEffect(() => {
    const box = track.current!;
    const measure = () => {
      if (!box.clientWidth) return;
      const count = Math.max(1, Math.round(box.scrollWidth / box.clientWidth));
      pages(count);
      box.scrollLeft = Math.min(index, count - 1) * box.clientWidth;
    };
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    for (const item of box.children) observer.observe(item);
    measure();
    return () => observer.disconnect();
  }, [entries, index]);
  useEffect(() => {
    if (!auto || total <= 1) return;
    const timer = window.setInterval(() => {
      if (!document.hidden && !document.querySelector("dialog[open]"))
        move((i) => (i + 1) % total);
    }, 10000);
    return () => window.clearInterval(timer);
  }, [auto, total]);
  const manual = (n: number) => {
    cycle(false);
    move((n + total) % total);
  };
  const { goods, conflicts } = pack(entries, p, plan.map.id);
  const { collect, conditions } = splitSupplies(goods);
  return (
    <section className="brief-goals" aria-label="レイド中の目標">
      <div className="brief-title between">
        <h2>
          <ListChecks />
          今回の目標
        </h2>
        {total > 1 && (
          <div className="row">
            <button
              aria-label={auto ? "10秒ごとの自動送りを停止" : "自動送りを開始"}
              title="10秒ごとにページを切り替え"
              onClick={() => cycle(!auto)}
            >
              {auto ? <Pause size={15} /> : <Play size={15} />}{" "}
              {auto ? "10秒" : "自動"}
            </button>
            <button
              aria-label="前の目標ページ"
              onClick={() => manual(index - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            <b>
              {index + 1} / {total}
            </b>
            <button
              aria-label="次の目標ページ"
              onClick={() => manual(index + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>
      <div
        className="brief-pages"
        ref={track}
        onFocus={(e) => {
          const box = track.current!;
          const offset =
            e.target.getBoundingClientRect().left -
            box.getBoundingClientRect().left +
            box.scrollLeft;
          manual(Math.floor(offset / box.clientWidth));
        }}
      >
        {entries.map(({ task: t, goals }, i) => {
          const color = colors[i % colors.length];
          return (
            <article key={t.id}>
              <h3>
                <i style={{ background: color }} />
                {t.name}
              </h3>
              {goals.map((o) => (
                <div
                  key={o.id}
                  className={"brief-line" + (o.optional ? " optional" : "")}
                >
                  <div>
                    {data.map(
                      (pin, n) =>
                        pin.index === i &&
                        pin.goalId === o.id && (
                          <button
                            key={n}
                            className="brief-spot"
                            style={{ background: color }}
                            aria-label={
                              t.name +
                              " · 地点" +
                              (n + 1) +
                              (pin.level
                                ? levels.find((f) => f.id === pin.level)
                                    ?.label || ""
                                : "")
                            }
                            onClick={() => focus(pin, n + 1)}
                          >
                            {n + 1}
                            {pin.level && (
                              <span>
                                {levels.find((f) => f.id === pin.level)?.label}
                              </span>
                            )}
                          </button>
                        ),
                    )}
                    {o.optional && "任意 · "}
                    {o.text}
                    {o.count > 1 && <b> 残り {remaining(p, t, o)}</b>}
                  </div>
                  {goalKeys(o, plan.map.id).map(({ ids, kind }) => {
                    const held = haveKey(p, ids);
                    return (
                      <small
                        key={kind + ids.join()}
                        className={
                          held
                            ? "access-ready"
                            : kind === "場所次第"
                              ? "access-conditional"
                              : "access-blocked"
                        }
                      >
                        {kind} ·{" "}
                        {ids.map((id) => c.items[id]?.short || id).join(" / ")}{" "}
                        · {held ? "所持" : "未所持"}
                      </small>
                    );
                  })}
                </div>
              ))}
            </article>
          );
        })}
        {!!(collect.length || conditions.length || conflicts.length) && (
          <article>
            <h3>回収品・制限</h3>
            {conflicts.map((text) => (
              <div className="brief-line access-blocked" key={text}>
                {text}
              </div>
            ))}
            {[...collect, ...conditions].map(([k, item]) => (
              <div className="brief-line" key={k}>
                <b>{item.kind}</b>　
                {item.text ||
                  item.ids.map((id) => c.items[id]?.short || id).join(" / ")}
                {item.n > 1 && " × " + item.n}
                {p.packed.includes(plan.map.id + k) && " ✓"}
              </div>
            ))}
          </article>
        )}
        {!entries.length && <p>選択中の目標はありません。</p>}
      </div>
    </section>
  );
}
