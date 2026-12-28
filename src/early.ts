import type { Catalog, Task, Objective } from "./model";

export type EarlyTask = {
  id: string;
  name: string;
  trader?: string;
  min?: number;
  traderReq?: Task["traderReq"];
  requires?: string;
  activePrerequisite?: boolean;
  excludes?: string[];
  xp?: number;
  location?: string | null;
  note: string;
  objectives?: Objective[];
  unknownTrader?: boolean;
};
export function earlyGoals(c: Catalog) {
  const idFor = (slug: string) => c.maps.find((m) => m.slug === slug)?.id;
  function goal(
    id: string,
    type: string,
    text: string,
    areas: string[],
    count: number,
    need?: string,
  ): Objective {
    return {
      id,
      type,
      text,
      en: text,
      count,
      need,
      optional: false,
      maps: areas.map(idFor).filter((id): id is string => !!id),
      points: [],
      items: [],
      fir: false,
      keys: [],
      weapons: [],
      wear: [],
      mods: [],
      avoid: [],
      hours: [],
    };
  }
  return { idFor, goal };
}
