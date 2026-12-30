import { useRef, useState } from "react";
import {
  Download,
  Upload,
  RefreshCw,
  Database,
  UserRound,
  ShieldAlert,
  Info,
} from "lucide-react";
import { fresh, modes, type Profile } from "./model";
import { get, readBackup, external } from "./data";
import { exportFile, seasonCopy } from "./backup";
import { useStore } from "./store";
import { Faction } from "./ui";
import { web } from "./web";
export function SeasonCopy({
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

export function Settings({ children }: { children: React.ReactNode }) {
  const { p, c, mode, set, importProgress, backup, refresh, busy } = useStore();
  const [message, notify] = useState("");
  const [openTraders] = useState(
    () => matchMedia("(min-width: 801px)").matches,
  );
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
    <div className="settings-grid">
      <div className="panel settings-player">
        <h2>
          <UserRound />
          プレイヤー
        </h2>
        <div className="row wrap">
          <label>
            陣営 <Faction />
          </label>
          <label>
            Prestige{" "}
            <input
              type="number"
              min={0}
              onFocus={(e) => e.target.select()}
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
        <details className="trader-settings" open={openTraders}>
          <summary>トレーダーの LL・信頼度</summary>
          <p className="hint">
            受注条件と弾薬の購入判定に使います。未確認の項目は空欄で構いません。
          </p>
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
                        aria-label={name + " " + (k === "ll" ? "LL" : "信頼度")}
                        onFocus={(e) => e.target.select()}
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
        </details>
      </div>
      <div className="settings-side">
        <div className="panel" id="backup-panel">
          <h2>
            <Database />
            バックアップと復元
          </h2>
          <p>
            {web
              ? "Windows版から移すには、Windows版の設定で「JSONで保存」を押し、ここで「読み込む」を選びます。自動同期はありません。"
              : "進捗は端末内で保存します。"}
          </p>
          <p>
            <b className="gold">復元は全モードを置き換えます。</b>
            確認画面で件数を確認してください。TarkovTrackerの対応形式では、現在のモードの完了・失敗だけを統合します。
          </p>
          <div className="row wrap">
            <button className="primary" onClick={backup}>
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
          </div>
          <p role="status">{message}</p>
        </div>
        {children}
      </div>
      <div className="panel reset-panel">
        <h2>
          <ShieldAlert />
          進捗の初期化
        </h2>
        <p>
          選択中の {modes[mode]}{" "}
          の進捗と設定を消去します。先にバックアップを保存してください。
        </p>
        <button
          className="danger"
          onClick={() => {
            if (confirm(modes[mode] + " の現在の進捗と設定を初期化しますか？"))
              set(fresh(), modes[mode] + " の進捗を初期化しました");
          }}
        >
          このモードを初期化
        </button>
      </div>
      <div className="panel credits">
        <div className="between wrap">
          <h2>
            <Info />
            データとクレジット
          </h2>
          <button disabled={busy} onClick={refresh}>
            <RefreshCw size={16} /> {busy ? "更新中…" : "データ更新"}
          </button>
        </div>
        <p role="status">
          {c.seasonName || modes[mode]} · サブクエスト{" "}
          {c.tasks.filter((t) => !t.story && !t.announced).length}件
          {c.tasks.some((t) => t.announced) &&
            " ＋ 先行登録 " + c.tasks.filter((t) => t.announced).length + "件"}
          <br />
          最終取得　{new Date(c.updated).toLocaleString("ja-JP")}
        </p>
        <p>
          {web ? "Web 版 v0.3.1" : "Windows 版 v0.1.2"}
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
        </div>
      </div>
    </div>
  );
}
