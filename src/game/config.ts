import type { PayingSymbol, SymbolId } from './types'

export const REEL_COUNT = 5
export const ROW_COUNT = 3
export const WAYS = 243

export const HOLD_TRIGGER = 6
export const FREE_SPINS_3 = 8
export const FREE_SPINS_4 = 12
export const FREE_SPINS_5 = 20
export const HS_RESPINS = 3
/** Chance an empty Hold & Spin pad grows a new golf ball. */
export const HS_LAND_CHANCE = 0.058

/** Scales way-pays after the paytable. The simulator tunes this into the 92–96% band. */
export const PAY_FACTOR = 0.92

export const CLUBHOUSE_START = 2
export const CLUBHOUSE_CAP = 8
export const MAX_FREE_SPINS = 400

/** Thousandths of a total bet. 1,000 = 1× bet. */
export const MINI_MILL = 20_000
export const MINOR_MILL = 50_000
export const MAJOR_SEED_MILL = 100_000
export const GRAND_SEED_MILL = 1_000_000

/** Share of each paid spin added to the progressive extras. */
export const MAJOR_CONTRIB = 0.0045
export const GRAND_CONTRIB = 0.0075

export const BETS = [10, 20, 50, 100, 200, 500, 1000] as const
export const DEFAULT_BET = 50
export const START_CREDITS = 25_000
export const REFILL_AMOUNT = 25_000

export const SYMBOL_ORDER: SymbolId[] = [
  'wild',
  'scatter',
  'coin',
  'bag',
  'driver',
  'cart',
  'flag',
  'ace',
  'king',
  'queen',
  'jack',
  'ten',
]

/** wild, scatter, coin, bag, driver, cart, flag, ace, king, queen, jack, ten */
export const BASE_REEL_WEIGHTS: number[][] = [
  [8, 13, 90, 28, 36, 44, 52, 70, 82, 96, 108, 120],
  [15, 26, 90, 30, 38, 46, 54, 66, 78, 90, 102, 114],
  [17, 30, 90, 32, 40, 48, 56, 64, 74, 86, 98, 110],
  [15, 26, 90, 30, 38, 46, 54, 66, 78, 90, 102, 114],
  [9, 15, 90, 28, 36, 44, 52, 70, 82, 96, 108, 120],
]

export const FREE_REEL_WEIGHTS: number[][] = [
  [26, 10, 88, 34, 42, 48, 56, 60, 70, 78, 86, 90],
  [38, 18, 88, 36, 44, 50, 58, 56, 66, 74, 82, 86],
  [42, 20, 88, 38, 46, 52, 60, 54, 62, 70, 78, 82],
  [38, 18, 88, 36, 44, 50, 58, 56, 66, 74, 82, 86],
  [28, 12, 88, 34, 42, 48, 56, 60, 70, 78, 86, 90],
]

export interface CoinWeight {
  kind: 'credits' | 'mini' | 'minor' | 'major'
  mill: number
  w: number
}

export const COIN_PRIZES: CoinWeight[] = [
  { kind: 'credits', mill: 1000, w: 500 },
  { kind: 'credits', mill: 1500, w: 250 },
  { kind: 'credits', mill: 2000, w: 170 },
  { kind: 'credits', mill: 3000, w: 90 },
  { kind: 'credits', mill: 4000, w: 55 },
  { kind: 'credits', mill: 5000, w: 32 },
  { kind: 'credits', mill: 8000, w: 16 },
  { kind: 'credits', mill: 10000, w: 10 },
  { kind: 'mini', mill: MINI_MILL, w: 7 },
  { kind: 'minor', mill: MINOR_MILL, w: 2.5 },
  { kind: 'major', mill: 0, w: 0.7 },
]

/**
 * Per-way pays in thousandths of total bet, for 3 / 4 / 5 of a kind.
 * Tuned with `npm run sim` so a long session returns about 94% of play-money stakes.
 */
export const PAYS: Record<PayingSymbol, { 3: number; 4: number; 5: number }> = {
  ten: { 3: 400, 4: 800, 5: 1900 },
  jack: { 3: 400, 4: 800, 5: 1900 },
  queen: { 3: 400, 4: 1100, 5: 2300 },
  king: { 3: 700, 4: 1100, 5: 3000 },
  ace: { 3: 700, 4: 1500, 5: 3800 },
  flag: { 3: 800, 4: 1900, 5: 5300 },
  cart: { 3: 1100, 4: 2600, 5: 6800 },
  driver: { 3: 1500, 4: 3400, 5: 9000 },
  bag: { 3: 1900, 4: 4500, 5: 12000 },
}

export const PAYING_SYMBOLS: PayingSymbol[] = [
  'bag',
  'driver',
  'cart',
  'flag',
  'ace',
  'king',
  'queen',
  'jack',
  'ten',
]

export const SYMBOL_NAME: Record<SymbolId, string> = {
  wild: 'Trophy Wild',
  scatter: 'Green Jacket',
  coin: 'Golf Ball',
  bag: 'Tour Bag',
  driver: 'Driver',
  cart: 'Golf Cart',
  flag: 'Pin Flag',
  ace: 'Ace',
  king: 'King',
  queen: 'Queen',
  jack: 'Jack',
  ten: 'Ten',
}

export function freeSpinsFor(scatters: number): number {
  if (scatters >= 5) return FREE_SPINS_5
  if (scatters === 4) return FREE_SPINS_4
  if (scatters === 3) return FREE_SPINS_3
  return 0
}

export function nextClubhouse(current: number, wilds: number): number {
  if (wilds <= 0) return current
  return Math.min(CLUBHOUSE_CAP, current + wilds)
}
