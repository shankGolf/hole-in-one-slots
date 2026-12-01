import { int, mulberry32, type RNG } from "./rng";

/**
 * Hole In One Riches — math configuration.
 *
 * 5×3 reels, 243 ways, left to right.
 * Pays are "coins" in the classic sense: payout credits =
 *   round(pay * ways * bet * multiplier / WAYS).
 *
 * RTP is tuned at a 50-credit bet (see `npm run sim`). Jackpot seeds scale
 * with the bet level; each bet level keeps its own progressive extras so
 * raising the bet cannot sweep a pool built at a smaller stake.
 */

export const WAYS = 243;
export const REELS = 5;
export const ROWS = 3;

export const SYMBOLS = [
  "T10",
  "J",
  "Q",
  "K",
  "A",
  "FLAG",
  "CART",
  "DRIVER",
  "BAG",
  "WILD",
  "SCATTER",
  "COIN",
] as const;

export type SymbolId = (typeof SYMBOLS)[number];

export const SYMBOL_NAME: Record<SymbolId, string> = {
  T10: "Ten",
  J: "Jack",
  Q: "Queen",
  K: "King",
  A: "Ace",
  FLAG: "Pin Flag",
  CART: "Caddie Cart",
  DRIVER: "Driver",
  BAG: "Tour Bag",
  WILD: "Trophy Wild",
  SCATTER: "Green Jacket",
  COIN: "Gold Ball",
};

/** Symbols that form ways pays, best first for the paytable UI. */
export const PAYING_SYMBOLS: SymbolId[] = [
  "WILD",
  "BAG",
  "DRIVER",
  "CART",
  "FLAG",
  "A",
  "K",
  "Q",
  "J",
  "T10",
];

/**
 * Credits paid for one way at coin size 1 (total bet = 243).
 * Index 0 = 3 of a kind, 1 = 4, 2 = 5.
 */
export const PAYTABLE: Record<SymbolId, readonly [number, number, number]> = {
  T10: [90, 180, 450],
  J: [90, 180, 450],
  Q: [110, 230, 560],
  K: [140, 280, 700],
  A: [180, 380, 950],
  FLAG: [250, 560, 1_500],
  CART: [330, 760, 2_150],
  DRIVER: [430, 1_050, 3_000],
  BAG: [580, 1_500, 4_800],
  WILD: [750, 2_000, 7_500],
  SCATTER: [0, 0, 0],
  COIN: [0, 0, 0],
};

/** Scatter pays as a multiple of total bet. Free games are the real prize. */
export const SCATTER_PAY: Readonly<Record<number, number>> = {
  3: 2,
  4: 10,
  5: 40,
};

/** Green jackets anywhere in the base game. */
export const FREE_SPINS: Readonly<Record<number, number>> = {
  3: 8,
  4: 12,
  5: 20,
};

/** Additional games when jackets land during free games (2+ retriggers). */
export const RETRIGGER_SPINS: Readonly<Record<number, number>> = {
  2: 3,
  3: 8,
  4: 12,
  5: 20,
};

/** Mulligan multiplier — every ways win during free games. */
export const FREE_GAME_MULTIPLIER = 2;

export const PINSEEKER_TRIGGER = 6;
export const PINSEEKER_RESPINS = 3;
/** Chance an empty cell locks a new gold ball on a respin. */
export const PINSEEKER_COIN_CHANCE = 0.046;
export const PINSEEKER_COIN_CHANCE_FREE = 0.052;

export const MAX_FREE_SPINS = 120;

/** Fixed jackpots, as multiples of the bet being played. */
export const MINI_MULT = 2;
export const MINOR_MULT = 5;
/** Progressive seeds. At bet 50 the meters open at 5,000 and 50,000. */
export const MAJOR_SEED_MULT = 100;
export const GRAND_SEED_MULT = 1000;
/** Share of each paid bet added to that bet-level's progressive. */
export const MAJOR_CONTRIB = 0.006;
export const GRAND_CONTRIB = 0.003;

export const BET_LADDER = [20, 30, 40, 50, 60, 80, 100, 150, 200, 300, 500, 1000] as const;
export const DEFAULT_BET = 50;
export const STARTING_CREDITS = 25_000;
export const REFILL_AMOUNT = 25_000;

export type PrizeKind = "credits" | "mini" | "minor" | "major";

export interface PrizeTier {
  kind: PrizeKind;
  /** Used only for kind "credits". Mini/minor/major resolve from the meters. */
  mult: number;
  weight: number;
}

export const BASE_PRIZES: readonly PrizeTier[] = [
  { kind: "credits", mult: 0.5, weight: 250 },
  { kind: "credits", mult: 1, weight: 280 },
  { kind: "credits", mult: 1.5, weight: 200 },
  { kind: "credits", mult: 2, weight: 180 },
  { kind: "credits", mult: 2.5, weight: 120 },
  { kind: "credits", mult: 3, weight: 90 },
  { kind: "credits", mult: 4, weight: 60 },
  { kind: "credits", mult: 5, weight: 40 },
  { kind: "credits", mult: 8, weight: 24 },
  { kind: "credits", mult: 10, weight: 16 },
  { kind: "credits", mult: 15, weight: 8 },
  { kind: "credits", mult: 20, weight: 5 },
  { kind: "credits", mult: 25, weight: 3 },
  { kind: "credits", mult: 50, weight: 2 },
  { kind: "mini", mult: MINI_MULT, weight: 22 },
  { kind: "minor", mult: MINOR_MULT, weight: 8 },
  { kind: "major", mult: 0, weight: 1 },
];

/** Richer balls during Green Jacket free games — the bonus twist on top of Mulligan 2×. */
export const FREE_PRIZES: readonly PrizeTier[] = [
  { kind: "credits", mult: 1, weight: 280 },
  { kind: "credits", mult: 1.5, weight: 200 },
  { kind: "credits", mult: 2, weight: 160 },
  { kind: "credits", mult: 2.5, weight: 110 },
  { kind: "credits", mult: 3, weight: 80 },
  { kind: "credits", mult: 4, weight: 55 },
  { kind: "credits", mult: 5, weight: 36 },
  { kind: "credits", mult: 8, weight: 22 },
  { kind: "credits", mult: 10, weight: 14 },
  { kind: "credits", mult: 15, weight: 8 },
  { kind: "credits", mult: 20, weight: 5 },
  { kind: "credits", mult: 25, weight: 3 },
  { kind: "credits", mult: 50, weight: 2 },
  { kind: "mini", mult: MINI_MULT, weight: 24 },
  { kind: "minor", mult: MINOR_MULT, weight: 8 },
  { kind: "major", mult: 0, weight: 2 },
];

type Counts = Record<SymbolId, number>;

/**
 * Reel recipes. Scatters and wilds are placed with a circular gap so a
 * window shows at most one of each. Gold balls may sit in pairs (as in the
 * cabinet art) but never three in a row.
 */
const BASE_COUNTS: Counts[] = [
  { T10: 16, J: 14, Q: 12, K: 10, A: 8, FLAG: 5, CART: 4, DRIVER: 3, BAG: 2, WILD: 2, SCATTER: 2, COIN: 12 },
  { T10: 12, J: 12, Q: 11, K: 10, A: 9, FLAG: 6, CART: 5, DRIVER: 4, BAG: 3, WILD: 3, SCATTER: 3, COIN: 12 },
  { T10: 10, J: 10, Q: 10, K: 10, A: 8, FLAG: 7, CART: 6, DRIVER: 5, BAG: 4, WILD: 4, SCATTER: 3, COIN: 13 },
  { T10: 12, J: 12, Q: 11, K: 10, A: 9, FLAG: 6, CART: 5, DRIVER: 4, BAG: 3, WILD: 3, SCATTER: 3, COIN: 12 },
  { T10: 16, J: 14, Q: 12, K: 10, A: 8, FLAG: 5, CART: 4, DRIVER: 3, BAG: 2, WILD: 2, SCATTER: 2, COIN: 12 },
];

const FREE_COUNT: Counts = {
  T10: 12,
  J: 11,
  Q: 10,
  K: 9,
  A: 8,
  FLAG: 6,
  CART: 5,
  DRIVER: 5,
  BAG: 4,
  WILD: 4,
  SCATTER: 3,
  COIN: 13,
};

function circularDist(a: number, b: number, length: number): number {
  const d = Math.abs(a - b);
  return Math.min(d, length - d);
}

function placeWithGap(
  strip: (SymbolId | null)[],
  rng: RNG,
  symbol: SymbolId,
  n: number,
  minGap: number,
): boolean {
  if (n <= 0) return true;
  const length = strip.length;
  const placed: number[] = [];
  const open: number[] = [];
  for (let i = 0; i < length; i++) if (strip[i] === null) open.push(i);
  for (let k = 0; k < n; k++) {
    const ok = open.filter((pos) => placed.every((p) => circularDist(pos, p, length) >= minGap));
    if (ok.length === 0) return false;
    const pos = ok[int(rng, ok.length)];
    strip[pos] = symbol;
    placed.push(pos);
    open.splice(open.indexOf(pos), 1);
  }
  return true;
}

function canPlaceCoin(strip: (SymbolId | null)[], pos: number): boolean {
  if (strip[pos] !== null) return false;
  const length = strip.length;
  const at = (i: number) => strip[(i + length) % length] === "COIN";
  if (at(pos - 1) && at(pos - 2)) return false;
  if (at(pos + 1) && at(pos + 2)) return false;
  if (at(pos - 1) && at(pos + 1)) return false;
  return true;
}

export function generateStrip(seed: number, counts: Counts): SymbolId[] {
  const length = SYMBOLS.reduce((sum, id) => sum + counts[id], 0);
  for (let attempt = 0; attempt < 400; attempt++) {
    const rng = mulberry32(seed + attempt * 997);
    const strip: (SymbolId | null)[] = Array.from({ length }, () => null);
    if (!placeWithGap(strip, rng, "SCATTER", counts.SCATTER, 3)) continue;
    if (!placeWithGap(strip, rng, "WILD", counts.WILD, 3)) continue;

    const coinSpots: number[] = [];
    let guard = 0;
    while (coinSpots.length < counts.COIN && guard++ < length * 20) {
      const pos = int(rng, length);
      if (!canPlaceCoin(strip, pos)) continue;
      strip[pos] = "COIN";
      coinSpots.push(pos);
    }
    if (coinSpots.length !== counts.COIN) continue;

    const rest: SymbolId[] = [];
    for (const id of SYMBOLS) {
      if (id === "SCATTER" || id === "WILD" || id === "COIN") continue;
      for (let i = 0; i < counts[id]; i++) rest.push(id);
    }
    for (let i = rest.length - 1; i > 0; i--) {
      const j = int(rng, i + 1);
      const tmp = rest[i];
      rest[i] = rest[j]!;
      rest[j] = tmp!;
    }
    let k = 0;
    let filled = true;
    for (let i = 0; i < length; i++) {
      if (strip[i] === null) {
        const next = rest[k++];
        if (!next) {
          filled = false;
          break;
        }
        strip[i] = next;
      }
    }
    if (!filled || k !== rest.length) continue;
    return strip as SymbolId[];
  }
  throw new Error(`Could not build a reel strip from seed ${seed}`);
}

export const BASE_STRIPS: SymbolId[][] = BASE_COUNTS.map((counts, i) => generateStrip(1_000 + i * 17, counts));

export const FREE_STRIPS: SymbolId[][] = [0, 1, 2, 3, 4].map((i) => generateStrip(4_000 + i * 29, FREE_COUNT));

export function countSymbols(strip: SymbolId[]): Record<SymbolId, number> {
  const counts = Object.fromEntries(SYMBOLS.map((id) => [id, 0])) as Record<SymbolId, number>;
  for (const id of strip) counts[id]++;
  return counts;
}

/** True when no window of 3 shows 2 scatters, 2 wilds, or 3 balls. */
export function stripWindowsLegal(strip: SymbolId[]): boolean {
  const n = strip.length;
  for (let s = 0; s < n; s++) {
    let scatters = 0;
    let wilds = 0;
    let coins = 0;
    for (let k = 0; k < ROWS; k++) {
      const id = strip[(s + k) % n];
      if (id === "SCATTER") scatters++;
      if (id === "WILD") wilds++;
      if (id === "COIN") coins++;
    }
    if (scatters > 1 || wilds > 1 || coins > 2) return false;
  }
  return true;
}
