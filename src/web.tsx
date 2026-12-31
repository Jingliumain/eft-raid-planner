import { useEffect, useState } from "react";
import { Download, RefreshCw, WifiOff } from "lucide-react";

const updateLabels = {
  idle: "",
  checking: "確認中…",
  downloading: "新版を取得中…",
  current: "最新版を使用中です",
  failed: "更新を確認できませんでした。接続を確認してください。",
  retry: "新版を取得できませんでした。もう一度お試しください。",
};
interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function useWebApp() {
  const [offline, setOffline] = useState(!navigator.onLine);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [update, setUpdate] = useState(false);
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>();
  const [check, setCheck] = useState<keyof typeof updateLabels>("idle");
  const [prompt, setPrompt] = useState<InstallPrompt>();
  const [installed, setInstalled] = useState(
    () => window.matchMedia("(display-mode: standalone)").matches,
  );
  useEffect(() => {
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
    if (import.meta.env.MODE === "pages") {
      if ("serviceWorker" in navigator) {
        const base = import.meta.env.BASE_URL;
        navigator.serviceWorker
          .register(base + "sw.js", { scope: base, updateViaCache: "none" })
          .then((reg) => {
            setRegistration(reg);
            if (reg.waiting) setUpdate(true);
            return navigator.serviceWorker.ready;
          })
          .then(() => setReady(true))
          .catch(() => setFailed(true));
      } else setFailed(true);
    }
    return () => {
      window.removeEventListener("online", network);
      window.removeEventListener("offline", network);
      window.removeEventListener("beforeinstallprompt", installable);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);
  useEffect(() => {
    if (!registration) return;
    function watch() {
      const worker = registration?.installing;
      if (!worker) return;
      if (registration?.active) setCheck("downloading");
      worker.addEventListener("statechange", () => {
        if (worker.state === "installed" && registration?.active)
          setUpdate(true);
        if (worker.state === "redundant") {
          if (!registration?.active) setFailed(true);
          else setCheck("retry");
        }
      });
    }
    if (registration.waiting) setUpdate(true);
    watch();
    registration.addEventListener("updatefound", watch);
    return () => registration.removeEventListener("updatefound", watch);
  }, [registration]);
  async function checkUpdate() {
    if (!registration || offline) return;
    setCheck("checking");
    try {
      await registration.update();
      if (registration.waiting) setUpdate(true);
      else if (!registration.installing) setCheck("current");
    } catch {
      setCheck("failed");
    }
  }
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
    check,
    checkUpdate,
    installed,
    canInstall: !!prompt && !installed,
    install,
  };
}

type WebApp = ReturnType<typeof useWebApp>;
const updateNotice =
  "新版を取得しました。進捗の保存後、このアプリのタブとウィンドウをすべて閉じて開き直すと更新されます。";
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
        {updateNotice}
      </div>
    );
  return null;
}
export function WebSettings({ app }: { app: WebApp }) {
  return (
    <div className="panel">
      <div className="between wrap">
        <h2>アプリとオフライン利用</h2>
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
          のメニューから追加すると、専用ウィンドウで起動できます。iPhone・iPad
          は Safari の共有メニューで「ホーム画面に追加」を選びます。
        </p>
      )}
      {import.meta.env.MODE === "pages" && (
        <>
          <p role="status" className={app.ready ? "web-ready" : "hint"}>
            {app.ready
              ? "オフライン起動の準備完了"
              : app.failed
                ? "オフライン起動を準備できませんでした。接続とブラウザのサイトデータ設定を確認してください。"
                : "オフライン起動を準備中…"}
          </p>
          <p className="hint">
            使いたいモードと地図はオンライン中に一度開いてください。ほかの端末やブラウザとの自動同期はありません。
          </p>
          {app.ready && (
            <div className="row wrap">
              {app.update ? (
                <span className="gold">
                  更新の準備完了 · すべてのタブを閉じて開き直してください。
                </span>
              ) : (
                <>
                  <button
                    disabled={
                      app.offline ||
                      app.check === "checking" ||
                      app.check === "downloading"
                    }
                    onClick={app.checkUpdate}
                  >
                    <RefreshCw size={16} /> アプリの更新を確認
                  </button>
                  <span className="hint" role="status">
                    {app.offline
                      ? "オンライン時に確認できます"
                      : updateLabels[app.check]}
                  </span>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
