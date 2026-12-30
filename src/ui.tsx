import React, { useEffect, useRef, useState } from "react";
import { BookOpen, ChevronDown, RotateCcw, Search, X } from "lucide-react";
import { ranks, type Rank, type Profile } from "./model";
import { useStore } from "./store";
export const num = (n: number) => n.toLocaleString("ja-JP");

// Keep tab navigation and scrollIntoView clear of wrapping, sticky controls.
// React removes the measurement together with the bar on page changes.
function barSize(property: string) {
  return (bar: HTMLElement | null) => {
    if (!bar) return;
    const root = document.documentElement.style;
    const observer = new ResizeObserver(([entry]) => {
      root.setProperty(property, entry.borderBoxSize[0].blockSize + "px");
    });
    observer.observe(bar, { box: "border-box" });
    return () => {
      observer.disconnect();
      root.removeProperty(property);
    };
  };
}
export const toolbarSize = barSize("--toolbar-size");
export const bulkSize = barSize("--bulk-size");
export const raidIndexSize = barSize("--raid-index-size");

export function HelpButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label="使い方"
        title="使い方"
        className="help-button"
      >
        <BookOpen size={17} />
        <span>使い方</span>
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
export function Modal({
  title,
  children,
  close,
  kind,
}: {
  title: string;
  children: React.ReactNode;
  close: () => void;
  kind?: string;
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
      className={kind}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="inside">
        <div className="between modal-head">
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
export function SearchBox({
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
        aria-label={placeholder}
        placeholder={placeholder}
      />
    </label>
  );
}
export function Controls({ home = false }: { home?: boolean }) {
  const { p, set, ranked, plan } = useStore();
  return (
    <div className="controls">
      {home ? (
        <select
          aria-label="優先順"
          value={p.rank}
          onChange={(e) =>
            set(
              { rank: e.target.value as Rank, map: "" },
              "出撃先の優先順を変更しました",
            )
          }
        >
          {ranks.map((r) => (
            <option key={r} value={r}>
              {r} 優先
            </option>
          ))}
        </select>
      ) : (
        <div className="area-picker">
          <select
            aria-label="出撃先"
            title={plan.map.name}
            value={plan.map.id}
            onChange={(e) =>
              set({ map: e.target.value }, "出撃先を変更しました")
            }
          >
            {ranked.map((r) => (
              <option value={r.map.id} key={r.map.id}>
                {r.map.name}　{r.candidates.length}件
                {r.candidates.length > 0 && "・鍵OK " + r.ready.length}
              </option>
            ))}
          </select>
          <span aria-hidden="true">
            {plan.map.name}
            <ChevronDown size={15} />
          </span>
        </div>
      )}
      <div className="types">
        {(["side", "story"] as const).map((k) => (
          <label key={k} className="check">
            <input
              type="checkbox"
              checked={p[k]}
              onChange={() =>
                set({ [k]: !p[k] }, "対象のタスク種別を変更しました")
              }
            />
            {k === "side" ? "サブクエスト" : "ストーリー"}
          </label>
        ))}
      </div>
      {home && (
        <button
          title="出撃先と持ち物チェックをリセット"
          onClick={() =>
            set(
              { map: "", chosen: null, packed: [] },
              "出撃先を自動選択に戻しました",
            )
          }
        >
          <RotateCcw size={14} /> 自動選択に戻す
        </button>
      )}
    </div>
  );
}
export function Faction() {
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
