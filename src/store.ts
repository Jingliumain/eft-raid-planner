import { createContext, useContext } from "react";
import type { Catalog, Entry, Mode, Profile, State, plans } from "./model";

export const pages = [
  "次の出撃",
  "タスク",
  "ストーリー",
  "出撃プラン",
  "マップ",
  "弾薬",
  "アイテム・鍵",
  "設定",
] as const;
export type Page = (typeof pages)[number];
type Plan = ReturnType<typeof plans>[number];
type Store = {
  p: Profile;
  c: Catalog;
  mode: Mode;
  set: (changes: Partial<Profile>) => void;
  go: (page: Page, filter?: State | "dialogue" | "鍵") => void;
  ranked: Plan[];
  plan: Plan;
  entries: Entry[];
  choose: (id: string) => void;
  openTask: (id: string) => void;
  weapon: string;
  setWeapon: (w: string) => void;
  importProgress: (file: File) => Promise<string>;
  backup: () => void;
  refresh: () => void;
  busy: boolean;
  inspect: (id: string) => void;
};
export const Ctx = createContext<Store>(null!);
export const useStore = () => useContext(Ctx);
