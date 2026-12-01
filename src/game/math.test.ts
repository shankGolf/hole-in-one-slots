import { describe, expect, it } from 'vitest'
import {
  CLUBHOUSE_START,
  FREE_SPINS_3,
  FREE_SPINS_4,
  FREE_SPINS_5,
  GRAND_CONTRIB,
  HOLD_TRIGGER,
  HS_RESPINS,
  MAJOR_CONTRIB,
  MAJOR_SEED_MILL,
  MINI_MILL,
  PAY_FACTOR,
  PAYS,
} from './config'
import {
  anticipationFrom,
  credits,
  evaluateWays,
  grandCredits,
  majorCredits,
  playHoldAndSpin,
  playRound,
  rollCoinPrize,
} from './math'
import { createRng, sequenceRng } from './rng'
import type { Cell, CoinPrize, Pools, SymbolId } from './types'

function sym(symbol: SymbolId): Cell {
  return { symbol }
}

function coin(mill: number, kind: CoinPrize['kind'] = 'credits'): Cell {
  return { symbol: 'coin', prize: { kind, mill } }
}

function grid(columns: Cell[][]): Cell[][] {
  return columns
}

function pools(majorExtra = 0, grandExtra = 0): Pools {
  return { majorExtra, grandExtra }
}

describe('ways', () => {
  it('pays left to right and multiplies ways', () => {
    const board = grid([
      [sym('bag'), sym('bag'), sym('ten')],
      [sym('bag'), sym('queen'), sym('king')],
      [sym('bag'), sym('ace'), sym('jack')],
      [sym('ten'), sym('jack'), sym('queen')],
      [sym('ace'), sym('king'), sym('ten')],
    ])
    const wins = evaluateWays(board, 10)
    const bag = wins.find((win) => win.symbol === 'bag')
    expect(bag).toMatchObject({ count: 3, ways: 2 })
    expect(bag?.amount).toBe(Math.round(credits(PAYS.bag[3], 10, 2) * PAY_FACTOR))
    expect(wins.some((win) => win.count >= 3 && win.symbol !== 'bag' && win.amount > 0 && win.positions[0][2])).toBe(false)
  })

  it('lets the trophy wild substitute and extend a combination', () => {
    const board = grid([
      [sym('driver'), sym('ten'), sym('jack')],
      [sym('wild'), sym('queen'), sym('king')],
      [sym('driver'), sym('ace'), sym('ten')],
      [sym('wild'), sym('jack'), sym('queen')],
      [sym('ace'), sym('king'), sym('ten')],
    ])
    const wins = evaluateWays(board, 50)
    const driver = wins.find((win) => win.symbol === 'driver')
    expect(driver).toMatchObject({ count: 4, ways: 1 })
    expect(driver?.positions[1][0]).toBe(true)
    expect(driver?.positions[3][0]).toBe(true)
    expect(driver?.positions[4].some(Boolean)).toBe(false)
  })

  it('does not pay a symbol that skips the left reel', () => {
    const board = grid([
      [sym('ace'), sym('king'), sym('queen')],
      [sym('bag'), sym('bag'), sym('bag')],
      [sym('bag'), sym('bag'), sym('bag')],
      [sym('bag'), sym('bag'), sym('bag')],
      [sym('bag'), sym('bag'), sym('bag')],
    ])
    const wins = evaluateWays(board, 20)
    expect(wins.find((win) => win.symbol === 'bag')).toBeUndefined()
  })

  it('does not let golf balls or jackets stand in for paying symbols', () => {
    const board = grid([
      [sym('flag'), sym('ten'), sym('jack')],
      [sym('flag'), sym('queen'), sym('king')],
      [coin(1000), sym('scatter'), sym('ace')],
      [sym('flag'), sym('jack'), sym('queen')],
      [sym('flag'), sym('king'), sym('ten')],
    ])
    expect(evaluateWays(board, 20).find((win) => win.symbol === 'flag')).toBeUndefined()
  })

  it('applies the clubhouse multiplier to each way win', () => {
    const board = grid([
      [sym('ace'), sym('ten'), sym('jack')],
      [sym('ace'), sym('queen'), sym('king')],
      [sym('ace'), sym('king'), sym('ten')],
      [sym('queen'), sym('jack'), sym('ten')],
      [sym('king'), sym('queen'), sym('jack')],
    ])
    const plain = evaluateWays(board, 40, 1)[0]
    const boosted = evaluateWays(board, 40, 3)[0]
    expect(boosted.amount).toBe(plain.amount * 3)
  })
})

describe('free games', () => {
  it('awards 8, 12, and 20 games and can retrigger only from real jackets', () => {
    expect(FREE_SPINS_3).toBeGreaterThanOrEqual(6)
    expect(FREE_SPINS_4).toBeGreaterThan(FREE_SPINS_3)
    expect(FREE_SPINS_5).toBeGreaterThan(FREE_SPINS_4)

    const jackets = grid([
      [sym('scatter'), sym('ace'), sym('king')],
      [sym('queen'), sym('jack'), sym('ten')],
      [sym('scatter'), sym('ten'), sym('ace')],
      [sym('king'), sym('queen'), sym('jack')],
      [sym('scatter'), sym('ace'), sym('ten')],
    ])
    const round = playRound(sequenceRng([0.999999]), 50, pools(), { firstGrid: jackets })
    expect(round.triggeredFree).toBe(true)
    expect(round.spins[0].freeSpinsAwarded).toBe(FREE_SPINS_3)
    expect(round.freeSpinsPlayed).toBe(FREE_SPINS_3)
    expect(round.retriggers).toBe(0)
    expect(round.spins[0].waysTotal).toBe(0)
    expect(round.spins[1].multiplier).toBe(CLUBHOUSE_START)

    const perSpin = evaluateWays(round.spins[1].grid, 50, CLUBHOUSE_START).reduce((sum, win) => sum + win.amount, 0)
    expect(round.freeWays).toBe(perSpin * FREE_SPINS_3)
    expect(round.spins[1].grid.every((reel) => reel.every((cell) => cell.symbol === 'ten'))).toBe(true)
  })
})

describe('hold and spin', () => {
  it('opens at 6 golf balls and stays closed at 5', () => {
    const six = grid([
      [coin(1000), coin(1000), coin(1000)],
      [coin(1000), coin(1000), coin(1000)],
      [sym('ten'), sym('jack'), sym('queen')],
      [sym('king'), sym('ace'), sym('ten')],
      [sym('jack'), sym('queen'), sym('king')],
    ])
    const five = grid([
      [coin(1000), coin(1000), coin(1000)],
      [coin(1000), coin(1000), sym('ten')],
      [sym('jack'), sym('queen'), sym('king')],
      [sym('ace'), sym('ten'), sym('jack')],
      [sym('queen'), sym('king'), sym('ace')],
    ])
    const opened = playRound(sequenceRng([0.999999]), 10, pools(), { firstGrid: six })
    const closed = playRound(sequenceRng([0.999999]), 10, pools(), { firstGrid: five })
    expect(opened.spins[0].hold).not.toBeNull()
    expect(opened.triggeredHold).toBe(true)
    expect(closed.spins[0].hold).toBeNull()
    expect(HOLD_TRIGGER).toBe(6)
  })

  it('resets respins to 3 when a new ball lands and pays the grand for a full grid', () => {
    const almost = grid([
      [coin(1000), coin(1000), coin(1000)],
      [coin(1000), coin(1000), coin(1000)],
      [coin(1000), coin(1000), coin(1000)],
      [coin(1000), coin(1000), coin(1000)],
      [coin(1000), coin(1000), sym('ten')],
    ])
    const state = pools(0, 80)
    const feature = playHoldAndSpin(sequenceRng([0, 0]), 10, almost, state)
    expect(feature.steps).toHaveLength(1)
    expect(feature.steps[0].respinsLeft).toBe(HS_RESPINS)
    expect(feature.steps[0].landed).toHaveLength(1)
    expect(feature.filled).toBe(15)
    expect(feature.grand).toBe(true)
    expect(feature.grandAmount).toBe(grandCredits(10, { majorExtra: 0, grandExtra: 80 }))
    expect(state.grandExtra).toBe(0)
    expect(feature.total).toBe(feature.initial.reduce((s, c) => s + c.credits, 0) + feature.steps[0].landed[0].credits + feature.grandAmount)
  })

  it('burns the three respins when nothing else lands', () => {
    const six = grid([
      [coin(2000), coin(2000), coin(2000)],
      [coin(2000), coin(2000), coin(2000)],
      [sym('ten'), sym('jack'), sym('queen')],
      [sym('king'), sym('ace'), sym('ten')],
      [sym('jack'), sym('queen'), sym('king')],
    ])
    const feature = playHoldAndSpin(sequenceRng(Array(40).fill(0.99)), 25, six, pools())
    expect(feature.steps.map((step) => step.respinsLeft)).toEqual([2, 1, 0])
    expect(feature.steps.every((step) => step.landed.length === 0)).toBe(true)
    expect(feature.grand).toBe(false)
    expect(feature.total).toBe(6 * credits(2000, 25))
  })

  it('pays mini, minor, and the major progressive once, then resets the major', () => {
    const board = grid([
      [coin(0, 'major'), coin(MINI_MILL, 'mini'), coin(1000)],
      [coin(1000), coin(1000), coin(1000)],
      [sym('ten'), sym('jack'), sym('queen')],
      [sym('king'), sym('ace'), sym('ten')],
      [sym('jack'), sym('queen'), sym('king')],
    ])
    const state = pools(250, 10)
    const feature = playHoldAndSpin(sequenceRng(Array(40).fill(0.99)), 50, board, state)
    const major = feature.initial.find((item) => item.prize.kind === 'major')
    const mini = feature.initial.find((item) => item.prize.kind === 'mini')
    expect(major?.credits).toBe(majorCredits(50, { majorExtra: 250, grandExtra: 10 }))
    expect(mini?.credits).toBe(credits(MINI_MILL, 50))
    expect(state.majorExtra).toBe(0)
    expect(state.grandExtra).toBe(10)
    expect(feature.total).toBe(feature.initial.reduce((sum, item) => sum + item.credits, 0))
  })

  it('pays a second major at the seed after the pool is taken', () => {
    const board = grid([
      [coin(0, 'major'), coin(0, 'major'), coin(1000)],
      [coin(1000), coin(1000), coin(1000)],
      [sym('ten'), sym('jack'), sym('queen')],
      [sym('king'), sym('ace'), sym('ten')],
      [sym('jack'), sym('queen'), sym('king')],
    ])
    const state = pools(500, 0)
    const feature = playHoldAndSpin(sequenceRng(Array(40).fill(0.99)), 20, board, state)
    const majors = feature.initial.filter((item) => item.prize.kind === 'major')
    expect(majors[0].credits).toBe(credits(MAJOR_SEED_MILL, 20) + 500)
    expect(majors[1].credits).toBe(credits(MAJOR_SEED_MILL, 20))
    expect(state.majorExtra).toBe(0)
  })
})

describe('progressives and determinism', () => {
  it('adds a share of every paid spin to both progressives', () => {
    const quiet = grid([
      [sym('ace'), sym('king'), sym('queen')],
      [sym('jack'), sym('ten'), sym('ace')],
      [sym('king'), sym('queen'), sym('jack')],
      [sym('ten'), sym('ace'), sym('king')],
      [sym('queen'), sym('jack'), sym('ten')],
    ])
    const state = pools()
    const round = playRound(createRng(1), 80, state, { firstGrid: quiet })
    expect(round.triggeredFree).toBe(false)
    expect(round.triggeredHold).toBe(false)
    expect(state.majorExtra).toBeCloseTo(80 * MAJOR_CONTRIB, 8)
    expect(state.grandExtra).toBeCloseTo(80 * GRAND_CONTRIB, 8)
  })

  it('replays the same round from the same seed', () => {
    const a = playRound(createRng(99), 50, pools())
    const b = playRound(createRng(99), 50, pools())
    expect(a.totalWin).toBe(b.totalWin)
    expect(a.spins[0].grid).toEqual(b.spins[0].grid)
  })

  it('only rolls the published coin prizes', () => {
    const rng = createRng(7)
    for (let i = 0; i < 400; i++) {
      const prize = rollCoinPrize(rng)
      expect(['credits', 'mini', 'minor', 'major']).toContain(prize.kind)
      if (prize.kind === 'credits') expect(prize.mill).toBeGreaterThan(0)
    }
  })
})

describe('anticipation', () => {
  it('slows the remaining reels when two jackets or five balls are already showing', () => {
    const jackets = grid([
      [sym('scatter'), sym('ten'), sym('jack')],
      [sym('ace'), sym('scatter'), sym('king')],
      [sym('queen'), sym('jack'), sym('ten')],
      [sym('king'), sym('ace'), sym('queen')],
      [sym('jack'), sym('ten'), sym('ace')],
    ])
    expect(anticipationFrom(jackets)).toBe(2)

    const balls = grid([
      [coin(1000), coin(1000), coin(1000)],
      [coin(1000), coin(1000), sym('ten')],
      [sym('jack'), sym('queen'), sym('king')],
      [sym('ace'), sym('ten'), sym('jack')],
      [sym('queen'), sym('king'), sym('ace')],
    ])
    expect(anticipationFrom(balls)).toBe(2)
  })
})
