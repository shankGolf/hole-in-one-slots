import { DEFAULT_BET, STARTING_CREDITS } from "./math/config";
import { emptyMeters, type JackpotMeters } from "./math/engine";

const KEY = "hole-in-one-riches-v1";

export interface Stats {
  spins: number;
  wagered: number;
  won: number;
  biggestWin: number;
  freeGames: number;
  pinseekers: number;
  mini: number;
  minor: number;
  major: number;
  grand: number;
}

export interface SaveData {
  v: 1;
  credits: number;
  bet: number;
  muted: boolean;
  stats: Stats;
  meters: JackpotMeters;
}

export function freshSave(): SaveData {
  return {
    v: 1,
    credits: STARTING_CREDITS,
    bet: DEFAULT_BET,
    muted: false,
    stats: {
      spins: 0,
      wagered: 0,
      won: 0,
      biggestWin: 0,
      freeGames: 0,
      pinseekers: 0,
      mini: 0,
      minor: 0,
      major: 0,
      grand: 0,
    },
    meters: emptyMeters(),
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return freshSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    if (parsed.v !== 1 || typeof parsed.credits !== "number") return freshSave();
    const base = freshSave();
    return {
      ...base,
      ...parsed,
      v: 1,
      stats: { ...base.stats, ...(parsed.stats ?? {}) },
      meters: {
        majorExtra: { ...(parsed.meters?.majorExtra ?? {}) },
        grandExtra: { ...(parsed.meters?.grandExtra ?? {}) },
      },
    };
  } catch {
    return freshSave();
  }
}

export function writeSave(data: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* private mode and full disks still leave the session playable */
  }
}
