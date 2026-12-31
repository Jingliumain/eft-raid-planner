import { createContext, useContext, type RefObject } from "react";
import type { Catalog, Mode, Profile, State, plans } from "./model";

export const pages = [
  "次の出撃",
  "タスク",
  "出撃プラン",
  "マップ",
  "ストーリー",
  "アイテム",
  "鍵",
  "弾薬",
  "設定",
] as const;
export type Page = (typeof pages)[number];
export type MapTarget = { taskId: string; goalId?: string; number?: number };
export type Destination = State | "dialogue" | "here" | "briefing" | MapTarget;
export type MapMemory = {
  id: string;
  floor: string;
  view?: { center: [number, number]; zoom: number };
  pmc: boolean;
  scav: boolean;
  names: boolean;
  doors: boolean;
  route: boolean;
  groupNearby: boolean;
  tasksOpen: boolean;
};
export type TaskFilters = {
  q: string;
  state: string;
  trader: string;
  map: string;
  kappa: boolean;
};
export const noFilters: TaskFilters = {
  q: "",
  state: "",
  trader: "",
  map: "",
  kappa: false,
};
export type Plan = ReturnType<typeof plans>[number];
type Store = {
  p: Profile;
  c: Catalog;
  mode: Mode;
  set: (changes: Partial<Profile>, notice?: string) => void;
  go: (page: Page, destination?: Destination) => void;
  ranked: Plan[];
  plan: Plan;
  entries: Plan["entries"];
  choose: (id: string) => void;
  openTask: (id: string) => void;
  weapon: string;
  setWeapon: (w: string) => void;
  importProgress: (file: File) => Promise<string>;
  reset: () => Promise<void>;
  backup: () => void;
  refresh: () => void;
  busy: boolean;
  inspect: (id: string) => void;
  report: () => void;
  briefing: boolean;
  setBriefing: (enabled: boolean) => void;
  mapMemory: RefObject<MapMemory | undefined>;
  target?: MapTarget;
};
export const Ctx = createContext<Store>(null!);
export const useStore = () => useContext(Ctx);
