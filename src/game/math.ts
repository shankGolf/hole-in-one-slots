import {
  BASE_REEL_WEIGHTS,
  CLUBHOUSE_START,
  COIN_PRIZES,
  FREE_REEL_WEIGHTS,
  GRAND_CONTRIB,
  GRAND_SEED_MILL,
  HOLD_TRIGGER,
  HS_LAND_CHANCE,
  HS_RESPINS,
  MAJOR_CONTRIB,
  MAJOR_SEED_MILL,
  MAX_FREE_SPINS,
  MINI_MILL,
  MINOR_MILL,
  PAYING_SYMBOLS,
  PAYS,
  PAY_FACTOR,
  REEL_COUNT,
  ROW_COUNT,
  SYMBOL_ORDER,
  freeSpinsFor,
  nextClubhouse,
} from './config'
import { createRng, type Rng } from './rng'
import type {
  Cell,
  CoinPrize,
  HoldAndSpinResult,
  HsStep,
  LockedCoin,
  Pools,
  RoundResult,
  SpinResult,
  SymbolId,
  WaysWin,
} from './types'

interface Weighted {
  symbol: SymbolId
  w: number
}

const BASE_REELS: Weighted[][] = BASE_REEL_WEIGHTS.map(buildReel)
const FREE_REELS: Weighted[][] = FREE_REEL_WEIGHTS.map(buildReel)

function buildReel(weights: number[]): Weighted[] {
  return SYMBOL_ORDER.map((symbol, i) => ({ symbol, w: weights[i] ?? 0 }))
}

export function credits(mill: number, bet: number, ways = 1): number {
  return Math.round((mill * ways * bet) / 1000)
}

export function miniCredits(bet: number): number {
  return credits(MINI_MILL, bet)
}

export function minorCredits(bet: number): number {
  return credits(MINOR_MILL, bet)
}

export function majorCredits(bet: number, pools: Pools): number {
  return Math.round(credits(MAJOR_SEED_MILL, bet) + pools.majorExtra)
}

export function grandCredits(bet: number, pools: Pools): number {
  return Math.round(credits(GRAND_SEED_MILL, bet) + pools.grandExtra)
}

function pickWeighted<T extends { w: number }>(rng: Rng, items: T[]): T {
  let total = 0
  for (const item of items) total += item.w
  let r = rng() * total
  for (const item of items) {
    r -= item.w
    if (r < 0) return item
  }
  return items[items.length - 1]
}

export function rollCoinPrize(rng: Rng): CoinPrize {
  const picked = pickWeighted(rng, COIN_PRIZES)
  return { kind: picked.kind, mill: picked.mill }
}

export function spinGrid(rng: Rng, mode: 'base' | 'free'): Cell[][] {
  const reels = mode === 'free' ? FREE_REELS : BASE_REELS
  const grid: Cell[][] = []
  for (let reel = 0; reel < REEL_COUNT; reel++) {
    const col: Cell[] = []
    for (let row = 0; row < ROW_COUNT; row++) {
      const symbol = pickWeighted(rng, reels[reel]).symbol
      if (symbol === 'coin') col.push({ symbol, prize: rollCoinPrize(rng) })
      else col.push({ symbol })
    }
    grid.push(col)
  }
  return grid
}

export function evaluateWays(grid: Cell[][], bet: number, multiplier = 1, withPositions = true): WaysWin[] {
  const wins: WaysWin[] = []
  for (const symbol of PAYING_SYMBOLS) {
    const positions: boolean[][] = []
    let ways = 1
    let matched = 0
    for (let reel = 0; reel < REEL_COUNT; reel++) {
      const flags = [false, false, false]
      let count = 0
      for (let row = 0; row < ROW_COUNT; row++) {
        const id = grid[reel][row].symbol
        if (id === symbol || id === 'wild') {
          flags[row] = true
          count += 1
        }
      }
      if (count === 0) break
      if (withPositions) positions.push(flags)
      ways *= count
      matched += 1
    }
    if (matched >= 3) {
      const payMill = PAYS[symbol][matched as 3 | 4 | 5]
      const base = Math.round(credits(payMill, bet, ways) * PAY_FACTOR)
      const amount = base * multiplier
      if (amount > 0) {
        if (withPositions) {
          while (positions.length < REEL_COUNT) positions.push([false, false, false])
        }
        wins.push({ symbol, count: matched, ways, amount, positions })
      }
    }
  }
  return wins
}

function countSymbol(grid: Cell[][], symbol: SymbolId): number {
  let n = 0
  for (const reel of grid) {
    for (const cell of reel) if (cell.symbol === symbol) n += 1
  }
  return n
}

interface PriceState {
  majorsPaid: number
}

function priceCoin(prize: CoinPrize, bet: number, pools: Pools, state: PriceState): number {
  if (prize.kind === 'credits') return credits(prize.mill, bet)
  if (prize.kind === 'mini') return miniCredits(bet)
  if (prize.kind === 'minor') return minorCredits(bet)
  const amount =
    state.majorsPaid === 0 ? majorCredits(bet, pools) : credits(MAJOR_SEED_MILL, bet)
  state.majorsPaid += 1
  return amount
}

export function playHoldAndSpin(rng: Rng, bet: number, grid: Cell[][], pools: Pools): HoldAndSpinResult {
  const board: (CoinPrize | null)[][] = grid.map((reel) =>
    reel.map((cell) => (cell.symbol === 'coin' && cell.prize ? cell.prize : null)),
  )
  const state: PriceState = { majorsPaid: 0 }
  const initial: LockedCoin[] = []

  const filledCount = () => {
    let n = 0
    for (const reel of board) for (const prize of reel) if (prize) n += 1
    return n
  }

  for (let reel = 0; reel < REEL_COUNT; reel++) {
    for (let row = 0; row < ROW_COUNT; row++) {
      const prize = board[reel][row]
      if (!prize) continue
      initial.push({ reel, row, prize, credits: priceCoin(prize, bet, pools, state) })
    }
  }

  const steps: HsStep[] = []
  let respins = filledCount() >= 15 ? 0 : HS_RESPINS
  while (respins > 0) {
    respins -= 1
    const landed: LockedCoin[] = []
    for (let reel = 0; reel < REEL_COUNT; reel++) {
      for (let row = 0; row < ROW_COUNT; row++) {
        if (board[reel][row]) continue
        if (rng() >= HS_LAND_CHANCE) continue
        const prize = rollCoinPrize(rng)
        board[reel][row] = prize
        landed.push({ reel, row, prize, credits: priceCoin(prize, bet, pools, state) })
      }
    }
    if (landed.length > 0) respins = HS_RESPINS
    const filled = filledCount()
    steps.push({ respinsLeft: respins, landed, filled })
    if (filled >= 15) break
  }

  if (state.majorsPaid > 0) pools.majorExtra = 0

  const filled = filledCount()
  let grand = false
  let grandAmount = 0
  if (filled >= 15) {
    grand = true
    grandAmount = grandCredits(bet, pools)
    pools.grandExtra = 0
  }

  let total = grandAmount
  for (const coin of initial) total += coin.credits
  for (const step of steps) for (const coin of step.landed) total += coin.credits

  return { initial, steps, total, grand, grandAmount, filled }
}

function resolveGrid(
  grid: Cell[][],
  rng: Rng,
  bet: number,
  pools: Pools,
  multiplier: number,
  withPositions: boolean,
): SpinResult {
  const wins = evaluateWays(grid, bet, multiplier, withPositions)
  let waysTotal = 0
  for (const win of wins) waysTotal += win.amount
  const scatterCount = countSymbol(grid, 'scatter')
  const wildCount = countSymbol(grid, 'wild')
  const coinCount = countSymbol(grid, 'coin')
  const freeSpinsAwarded = freeSpinsFor(scatterCount)
  const hold = coinCount >= HOLD_TRIGGER ? playHoldAndSpin(rng, bet, grid, pools) : null
  const spinWin = waysTotal + (hold?.total ?? 0)
  return {
    grid,
    wins,
    waysTotal,
    multiplier,
    scatterCount,
    wildCount,
    freeSpinsAwarded,
    freeLeftAtStart: 0,
    freeSpinsRemaining: 0,
    meterAfter: 1,
    hold,
    spinWin,
  }
}

export interface PlayOptions {
  firstGrid?: Cell[][]
  /** Skip win-position masks. Totals stay identical. Used by the simulator. */
  positions?: boolean
}

export function playRound(rng: Rng, bet: number, pools: Pools, opts: PlayOptions = {}): RoundResult {
  pools.majorExtra += bet * MAJOR_CONTRIB
  pools.grandExtra += bet * GRAND_CONTRIB

  const withPositions = opts.positions !== false
  const spins: SpinResult[] = []

  let baseWays = 0
  let baseHold = 0
  let freeWays = 0
  let freeHold = 0
  let freeSpinsPlayed = 0
  let retriggers = 0
  let grandHits = 0
  let majorHits = 0
  let miniHits = 0
  let minorHits = 0
  let triggeredHold = false

  const noteHold = (hold: HoldAndSpinResult | null) => {
    if (!hold) return
    triggeredHold = true
    if (hold.grand) grandHits += 1
    const coins = [...hold.initial]
    for (const step of hold.steps) coins.push(...step.landed)
    for (const coin of coins) {
      if (coin.prize.kind === 'mini') miniHits += 1
      else if (coin.prize.kind === 'minor') minorHits += 1
      else if (coin.prize.kind === 'major') majorHits += 1
    }
  }

  const baseGrid = opts.firstGrid ?? spinGrid(rng, 'base')
  const base = resolveGrid(baseGrid, rng, bet, pools, 1, withPositions)
  base.freeLeftAtStart = 0
  base.freeSpinsRemaining = base.freeSpinsAwarded
  base.meterAfter = base.freeSpinsAwarded > 0 ? CLUBHOUSE_START : 1
  baseWays = base.waysTotal
  baseHold = base.hold?.total ?? 0
  noteHold(base.hold)
  spins.push(base)

  let remaining = base.freeSpinsAwarded
  let meter = remaining > 0 ? CLUBHOUSE_START : 1
  let truncated = false
  while (remaining > 0) {
    if (freeSpinsPlayed >= MAX_FREE_SPINS) {
      truncated = true
      break
    }
    const atStart = remaining
    remaining -= 1
    const grid = spinGrid(rng, 'free')
    const spin = resolveGrid(grid, rng, bet, pools, meter, withPositions)
    remaining += spin.freeSpinsAwarded
    if (spin.freeSpinsAwarded > 0) retriggers += 1
    const meterAfter = nextClubhouse(meter, spin.wildCount)
    spin.freeLeftAtStart = atStart
    spin.freeSpinsRemaining = remaining
    spin.meterAfter = meterAfter
    freeWays += spin.waysTotal
    freeHold += spin.hold?.total ?? 0
    noteHold(spin.hold)
    spins.push(spin)
    freeSpinsPlayed += 1
    meter = meterAfter
  }

  let totalWin = 0
  for (const spin of spins) totalWin += spin.spinWin

  return {
    spins,
    totalWin,
    baseWays,
    baseHold,
    freeWays,
    freeHold,
    freeSpinsPlayed,
    triggeredFree: base.freeSpinsAwarded > 0,
    triggeredHold,
    retriggers,
    grandHits,
    majorHits,
    miniHits,
    minorHits,
    truncated,
  }
}

export function anticipationFrom(grid: Cell[][]): number {
  let scatters = 0
  let coins = 0
  let from = REEL_COUNT
  for (let reel = 0; reel < REEL_COUNT; reel++) {
    for (const cell of grid[reel]) {
      if (cell.symbol === 'scatter') scatters += 1
      if (cell.symbol === 'coin') coins += 1
    }
    if (reel >= REEL_COUNT - 1) break
    if (scatters >= 2 || coins >= 5) from = Math.min(from, reel + 1)
    else if (reel <= 2 && coins >= 4) from = Math.min(from, reel + 1)
  }
  return from
}

export interface SimReport {
  spins: number
  bet: number
  seed: number
  wagered: number
  won: number
  rtp: number
  baseWaysRtp: number
  baseHoldRtp: number
  freeWaysRtp: number
  freeHoldRtp: number
  freeTriggers: number
  /** Hold & Spin features, including ones dealt during free games. */
  holdFeatures: number
  /** Paid rounds whose base spin opened Hold & Spin. */
  holdRounds: number
  retriggers: number
  freeSpins: number
  grandHits: number
  majorHits: number
  miniHits: number
  minorHits: number
  maxWin: number
  truncated: number
  winningRounds: number
  elapsedMs: number
}

export function simulate(spins: number, bet: number, seed: number, onProgress?: (done: number) => void): SimReport {
  const rng = createRng(seed)
  const pools: Pools = { majorExtra: 0, grandExtra: 0 }
  let won = 0
  let baseWays = 0
  let baseHold = 0
  let freeWays = 0
  let freeHold = 0
  let freeTriggers = 0
  let holdFeatures = 0
  let holdRounds = 0
  let retriggers = 0
  let freeSpins = 0
  let grandHits = 0
  let majorHits = 0
  let miniHits = 0
  let minorHits = 0
  let maxWin = 0
  let truncated = 0
  let winningRounds = 0
  const started = Date.now()

  for (let i = 1; i <= spins; i++) {
    const round = playRound(rng, bet, pools, { positions: false })
    won += round.totalWin
    baseWays += round.baseWays
    baseHold += round.baseHold
    freeWays += round.freeWays
    freeHold += round.freeHold
    if (round.triggeredFree) freeTriggers += 1
    if (round.triggeredHold) holdRounds += 1
    for (const spin of round.spins) if (spin.hold) holdFeatures += 1
    retriggers += round.retriggers
    freeSpins += round.freeSpinsPlayed
    grandHits += round.grandHits
    majorHits += round.majorHits
    miniHits += round.miniHits
    minorHits += round.minorHits
    if (round.totalWin > maxWin) maxWin = round.totalWin
    if (round.totalWin > 0) winningRounds += 1
    if (round.truncated) truncated += 1
    if (onProgress && i % 100_000 === 0) onProgress(i)
  }

  const wagered = spins * bet
  const rtpOf = (part: number) => part / wagered
  return {
    spins,
    bet,
    seed,
    wagered,
    won,
    rtp: rtpOf(won),
    baseWaysRtp: rtpOf(baseWays),
    baseHoldRtp: rtpOf(baseHold),
    freeWaysRtp: rtpOf(freeWays),
    freeHoldRtp: rtpOf(freeHold),
    freeTriggers,
    holdFeatures,
    holdRounds,
    retriggers,
    freeSpins,
    grandHits,
    majorHits,
    miniHits,
    minorHits,
    maxWin,
    truncated,
    winningRounds,
    elapsedMs: Date.now() - started,
  }
}
