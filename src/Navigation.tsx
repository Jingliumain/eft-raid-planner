import { useEffect, useState, type ReactNode } from "react";
import {
  Compass,
  ListChecks,
  Backpack,
  Map as MapIcon,
  BookOpen,
  Package,
  KeyRound,
  ChartNoAxesColumn,
  Settings,
  Ellipsis,
  RefreshCw,
  Download,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
} from "lucide-react";
import { pages, useStore, type Page } from "./store";
import { HelpButton, Modal } from "./ui";
import { web, type useWebApp } from "./web";

const icons = [
  Compass,
  ListChecks,
  Backpack,
  MapIcon,
  BookOpen,
  Package,
  KeyRound,
  ChartNoAxesColumn,
  Settings,
];
type WebApp = ReturnType<typeof useWebApp>;

function Links({
  page,
  more,
  close,
}: {
  page: Page;
  more: boolean;
  close?: () => void;
}) {
  const { go, entries, setWeapon } = useStore();
  return (
    <nav aria-label={more ? "資料・設定" : "レイド"}>
      {pages.map((name, index) => {
        if (index >= 4 !== more) return null;
        const Icon = icons[index];
        return (
          <button
            key={name}
            aria-current={page === name ? "page" : undefined}
            title={name}
            className={page === name ? "selected" : ""}
            onClick={() => {
              close?.();
              go(name);
              if (name === "弾薬") setWeapon("");
            }}
          >
            <Icon size={19} />
            <span>{name}</span>
            {name === "出撃プラン" && !!entries.length && (
              <b>{entries.length}</b>
            )}
          </button>
        );
      })}
    </nav>
  );
}

function Sync({ app }: { app: WebApp }) {
  const { c, busy, refresh } = useStore();
  const label = busy ? "更新中…" : "データ更新";
  return (
    <div className="sync">
      {web && app.canInstall && (
        <button onClick={app.install}>
          <Download size={16} /> <span>アプリをインストール</span>
        </button>
      )}
      <small>最終更新 {new Date(c.updated).toLocaleDateString("ja-JP")}</small>
      <button
        disabled={busy}
        aria-label={label}
        title="データ更新"
        onClick={refresh}
      >
        <RefreshCw size={16} className={busy ? "spinning" : ""} />
        <span>{label}</span>
      </button>
    </div>
  );
}

export function Navigation({
  page,
  app,
  collapsed,
  toggle,
  importing,
}: {
  page: Page;
  app: WebApp;
  collapsed: boolean;
  toggle: () => void;
  importing: boolean;
}) {
  const [open, show] = useState(false);
  const { briefing } = useStore();
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 801px)");
    const reset = () => {
      if (desktop.matches) show(false);
    };
    desktop.addEventListener("change", reset);
    return () => desktop.removeEventListener("change", reset);
  }, []);
  if (briefing) return null;
  return (
    <>
      <a className="skip-link" href="#content">
        本文へ移動
      </a>
      <aside inert={importing}>
        <div className="brand">
          <img alt="" src={import.meta.env.BASE_URL + "mark.svg"} />
          <div>
            RAID <em>PLANNER</em>
            <small>ESCAPE FROM TARKOV</small>
          </div>
        </div>
        <small className="group-title">レイド</small>
        <Links page={page} more={false} />
        <div className="secondary-nav">
          <small className="group-title">資料・設定</small>
          <Links page={page} more />
        </div>
        <button
          className={"more-nav " + (pages.indexOf(page) >= 4 ? "selected" : "")}
          onClick={() => show(true)}
          aria-expanded={open}
          aria-haspopup="dialog"
        >
          <Ellipsis size={20} />
          <span>その他</span>
        </button>
        <Sync app={app} />
        <button
          className="collapse-nav"
          title={collapsed ? "メニューを広げる" : "メニューを折りたたむ"}
          onClick={toggle}
          aria-label={collapsed ? "メニューを広げる" : "メニューを折りたたむ"}
        >
          {collapsed ? (
            <PanelLeftOpen size={18} />
          ) : (
            <PanelLeftClose size={17} />
          )}
          <span>折りたたむ</span>
        </button>
      </aside>
      {open && (
        <Modal title="その他" kind="more-sheet" close={() => show(false)}>
          <Links page={page} more close={() => show(false)} />
          <Sync app={app} />
        </Modal>
      )}
    </>
  );
}

export function Header({
  page,
  selector,
  profileId,
  feedback,
}: {
  page: Page;
  selector: ReactNode;
  profileId: string;
  feedback?: ReactNode;
}) {
  const { plan, entries, p, set, go, c } = useStore();
  return (
    <header>
      <div className="page-title row">
        <h1>{page}</h1>
        {feedback}
        {!!entries.length &&
          page !== "次の出撃" &&
          page !== "出撃プラン" &&
          page !== "マップ" && (
            <button className="current-raid" onClick={() => go("出撃プラン")}>
              <Backpack size={16} />
              {plan.map.name} <b>{entries.length}件</b>
              <ChevronRight size={14} />
            </button>
          )}
      </div>
      <div className="row profile-actions">
        {c.seasonName && <span className="season-title">{c.seasonName}</span>}
        {selector}
        <label className="level">
          <span className="faction">{p.faction}</span>
          Lv.
          <input
            type="number"
            inputMode="numeric"
            aria-label="レベル"
            key={profileId + ":" + p.level}
            min="1"
            max="100"
            defaultValue={p.level}
            onFocus={(e) => e.target.select()}
            onBlur={(e) => {
              const level =
                e.target.value === ""
                  ? p.level
                  : Math.max(1, Math.min(100, Math.floor(+e.target.value)));
              e.target.value = String(level);
              if (level !== p.level)
                set({ level }, "レベルを " + level + " に変更しました");
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") e.currentTarget.value = String(p.level);
              if (e.key === "Enter" || e.key === "Escape")
                e.currentTarget.blur();
            }}
          />
        </label>
        <HelpButton />
      </div>
    </header>
  );
}
