export type SymbolId =
  | 'wild'
  | 'scatter'
  | 'coin'
  | 'bag'
  | 'driver'
  | 'cart'
  | 'flag'
  | 'ace'
  | 'king'
  | 'queen'
  | 'jack'
  | 'ten'

export type PayingSymbol = Exclude<SymbolId, 'wild' | 'scatter' | 'coin'>

export type JackpotKind = 'mini' | 'minor' | 'major'

export interface CoinPrize {
  kind: 'credits' | JackpotKind
  /** Thousandths of the total bet. Ignored for major, which pays the progressive. */
  mill: number
}

export interface Cell {
  symbol: SymbolId
  prize?: CoinPrize
}

export interface Pools {
  /** Credits above the major seed, funded by wagers. */
  majorExtra: number
  /** Credits above the grand seed, funded by wagers. */
  grandExtra: number
}

export interface WaysWin {
  symbol: PayingSymbol
  /** Reels covered from the left, 3–5. */
  count: number
  ways: number
  /** Credits, already multiplied by the clubhouse meter. */
  amount: number
  positions: boolean[][]
}

export interface LockedCoin {
  reel: number
  row: number
  prize: CoinPrize
  credits: number
}

export interface HsStep {
  respinsLeft: number
  landed: LockedCoin[]
  filled: number
}

export interface HoldAndSpinResult {
  initial: LockedCoin[]
  steps: HsStep[]
  total: number
  grand: boolean
  grandAmount: number
  filled: number
}

export interface SpinResult {
  grid: Cell[][]
  wins: WaysWin[]
  waysTotal: number
  multiplier: number
  scatterCount: number
  wildCount: number
  freeSpinsAwarded: number
  freeLeftAtStart: number
  freeSpinsRemaining: number
  /** Clubhouse meter to show after this spin resolves. */
  meterAfter: number
  hold: HoldAndSpinResult | null
  spinWin: number
}

export interface RoundResult {
  spins: SpinResult[]
  totalWin: number
  baseWays: number
  baseHold: number
  freeWays: number
  freeHold: number
  freeSpinsPlayed: number
  triggeredFree: boolean
  triggeredHold: boolean
  retriggers: number
  grandHits: number
  majorHits: number
  miniHits: number
  minorHits: number
  truncated: boolean
}
