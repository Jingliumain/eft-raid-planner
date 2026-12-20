import { useEffect, useState } from "react";
import { Download, WifiOff } from "lucide-react";

export const web = import.meta.env.MODE === "pages";
interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function useWebApp() {
  const [offline, setOffline] = useState(!navigator.onLine);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [update, setUpdate] = useState(false);
  const [prompt, setPrompt] = useState<InstallPrompt>();
  const [installed, setInstalled] = useState(
    () => window.matchMedia("(display-mode: standalone)").matches,
  );
  useEffect(() => {
    if (!web) return;
    const network = () => setOffline(!navigator.onLine);
    const installable = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPrompt);
    };
    const installed = () => {
      setInstalled(true);
      setPrompt(undefined);
    };
    window.addEventListener("online", network);
    window.addEventListener("offline", network);
    window.addEventListener("beforeinstallprompt", installable);
    window.addEventListener("appinstalled", installed);
    if ("serviceWorker" in navigator) {
      const base = import.meta.env.BASE_URL;
      navigator.serviceWorker
        .register(base + "sw.js", { scope: base, updateViaCache: "none" })
        .then((reg) => {
          if (reg.waiting) setUpdate(true);
          const watch = () => {
            const worker = reg.installing;
            worker?.addEventListener("statechange", () => {
              if (worker.state === "installed" && reg.active) setUpdate(true);
              if (worker.state === "redundant" && !reg.active) setFailed(true);
            });
          };
          watch();
          reg.addEventListener("updatefound", watch);
          return navigator.serviceWorker.ready;
        })
        .then(() => setReady(true))
        .catch(() => setFailed(true));
    } else setFailed(true);
    return () => {
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
      window.removeEventListener("beforeinstallprompt", installable);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  async function install() {
    if (!prompt) return;
    setPrompt(undefined);
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === "accepted") setInstalled(true);
    } catch {
      /* Browser menu instructions are shown when no prompt is available. */
    }
  }
  return {
    offline,
    ready,
    failed,
    update,
    installed,
    canInstall: !!prompt && !installed,
    install,
  };
}

type WebApp = ReturnType<typeof useWebApp>;
export function WebStatus({ app }: { app: WebApp }) {
  if (app.offline)
    return (
      <div className="web-status" role="status">
        <WifiOff size={16} />
        オフラインです。取得済みのモードと地図を利用できます。
      </div>
    );
  if (app.update)
    return (
      <div className="web-status" role="status">
        新版を取得しました。進捗の保存後、このアプリのタブとウィンドウをすべて閉じて開き直すと更新されます。
      </div>
    );
  return null;
}
export function WebSettings({ app }: { app: WebApp }) {
  return (
    <div className="panel">
      <div className="between wrap">
        <h2>Web版の利用設定</h2>
        {app.canInstall && (
          <button className="primary" onClick={app.install}>
            <Download size={16} />
            アプリをインストール
          </button>
        )}
      </div>
      {!app.installed && (
        <p>
          Chrome・Edge
          はアドレスバーやメニューからインストールできます。iPhone・iPad は
          Safari の共有メニューで「ホーム画面に追加」を選びます。
        </p>
      )}
      <p role="status" className={app.ready ? "web-ready" : "hint"}>
        {app.ready
          ? "オフライン起動の準備完了"
          : app.failed
            ? "オフライン起動を準備できませんでした。接続とブラウザのサイトデータ設定を確認してください。"
            : "オフライン起動を準備中…"}
      </p>
      <p className="hint">
        使いたいモードと地図はオンライン中に一度開いてください。進捗はこのブラウザ内に保存されます。サイトデータの削除や端末変更に備え、定期的に「JSONで保存」してください。
      </p>
    </div>
  );
}
