import type { Cell, SymbolId } from './types'

function sym(symbol: SymbolId): Cell {
  return { symbol }
}

function ball(mill: number): Cell {
  return { symbol: 'coin', prize: { kind: 'credits', mill } }
}

/** Idle reels arranged like the approved golden-hour mockup. */
export function attractGrid(): Cell[][] {
  return [
    [ball(10000), ball(4000), sym('queen')],
    [sym('wild'), sym('driver'), ball(1500)],
    [sym('flag'), sym('cart'), sym('scatter')],
    [sym('bag'), ball(2000), ball(1000)],
    [sym('ace'), sym('king'), sym('jack')],
  ]
}

export function previewHoldGrid(): Cell[][] {
  return [
    [ball(10000), ball(4000), sym('queen')],
    [sym('wild'), { symbol: 'coin', prize: { kind: 'mini', mill: 0 } }, ball(1500)],
    [ball(8000), sym('cart'), sym('scatter')],
    [sym('bag'), ball(2000), { symbol: 'coin', prize: { kind: 'minor', mill: 0 } }],
    [ball(5000), sym('king'), ball(1000)],
  ]
}

export function previewFreeGrid(): Cell[][] {
  return [
    [sym('scatter'), ball(4000), sym('queen')],
    [sym('wild'), sym('driver'), sym('bag')],
    [sym('flag'), sym('scatter'), sym('cart')],
    [sym('bag'), ball(2000), sym('ace')],
    [sym('scatter'), sym('king'), sym('jack')],
  ]
}

export function holdLocks(grid: Cell[][]): boolean[][] {
  return grid.map((reel) => reel.map((cell) => cell.symbol === 'coin'))
}

export function symbolMask(grid: Cell[][], symbol: SymbolId): boolean[][] {
  return grid.map((reel) => reel.map((cell) => cell.symbol === symbol))
}
