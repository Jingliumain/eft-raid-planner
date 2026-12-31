// Keep the original database, store and profile format for already installed PWAs.
let connection: Promise<IDBDatabase> | undefined;
function database() {
  return (connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("raid-planner", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  }));
}

export async function get(key: string): Promise<string | undefined> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const r = db.transaction("kv").objectStore("kv").get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function put(key: string, value: string): Promise<void> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("kv", "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
    tx.objectStore("kv").put(value, key);
  });
}

const prefix = "profiles:daily:";
const dailyRange = () => IDBKeyRange.bound(prefix, prefix + "\uffff");
export const historyLimit = 7;
export const backupChanges = new EventTarget();
function dayKey(date: Date) {
  // Use the player's local calendar, including across midnight in Japan.
  const pad = (v: number) => String(v).padStart(2, "0");
  return (
    prefix +
    [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join(
      "-",
    )
  );
}

export async function listBackups(): Promise<{ key: string; label: string }[]> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("kv");
    const store = tx.objectStore("kv");
    const days = store.getAllKeys(dailyRange());
    const reset = store.getKey("profiles:reset");
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => {
      const entries = days.result.reverse().map((key) => ({
        key: String(key),
        label:
          String(key).slice(prefix.length).replaceAll("-", "/") + "　変更前",
      }));
      if (reset.result)
        entries.unshift({ key: "profiles:reset", label: "直近の初期化前" });
      resolve(entries);
    };
  });
}

export class SaveConflict extends Error {
  constructor() {
    super(
      "別のタブやアプリで進捗が変わったため、上書きを止めました。必要ならこの画面の進捗をJSONで保存し、再読み込みしてください。",
    );
  }
}

// The browser tab and the installed PWA can both be open. Compare with the
// last committed value inside the write transaction, never before opening it.
export function profileStore() {
  let expected: string | undefined;
  return {
    async load() {
      expected = await get("profiles");
      return expected;
    },
    async write(
      next: string,
      previous?: string,
      recovery: "previous" | "reset" = "previous",
    ) {
      const db = await database();
      const today = dayKey(new Date());
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction("kv", "readwrite");
        const store = tx.objectStore("kv");
        const current = store.get("profiles");
        const days = store.getAllKeys(dailyRange());
        let historyChanged = recovery === "reset" && previous !== undefined;
        let failure: unknown;
        tx.onabort = () => reject(failure ?? tx.error);
        tx.oncomplete = () => {
          expected = next;
          if (historyChanged) backupChanges.dispatchEvent(new Event("change"));
          resolve();
        };
        // Requests in a single transaction finish in issue order.
        days.onsuccess = () => {
          try {
            if (current.result !== expected) {
              failure = new SaveConflict();
              tx.abort();
              return;
            }
            if (expected && expected !== next && !days.result.includes(today)) {
              store.put(expected, today);
              historyChanged = true;
              const overflow = days.result.length + 1 - historyLimit;
              for (let i = 0; i < overflow; i++) store.delete(days.result[i]);
            }
            if (previous !== undefined)
              store.put(previous, "profiles:" + recovery);
            store.put(next, "profiles");
            tx.commit?.();
          } catch (error) {
            failure = error;

            // A failed request may already have aborted the transaction.
            try {
              tx.abort();
            } catch {
              /* onabort handles it */
            }
          }
        };
      });
    },
  };
}
