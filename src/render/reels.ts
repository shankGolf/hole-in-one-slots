import type { Cell } from '../game/types'
import { spriteFor, type ViewCell } from './symbols'

export interface SpinOptions {
  turbo: boolean
  anticipateFrom: number
  hurry: () => boolean
}

interface Strip {
  cells: ViewCell[]
  target: number
  offset: number
  duration: number
  delay: number
  anticipate: boolean
  reel: number
  row: number
  active: boolean
}

interface Anim {
  kind: 'reels' | 'cells'
  strips: Strip[]
  finalGrid: ViewCell[][]
  started: number
  resolve: () => void
  settled: boolean
  hurry: () => boolean
}

const FILLERS: ViewCell['symbol'][] = [
  'ace',
  'king',
  'queen',
  'jack',
  'ten',
  'bag',
  'driver',
  'cart',
  'flag',
  'wild',
  'scatter',
  'coin',
]
const COIN_MILLS = [1000, 1500, 2000, 3000, 4000, 5000, 8000, 10000]

function filler(blankBias = 0): ViewCell {
  if (Math.random() < blankBias) return { symbol: 'blank' }
  const symbol = FILLERS[Math.floor(Math.random() * FILLERS.length)] ?? 'ace'
  if (symbol === 'coin') {
    if (Math.random() < 0.08) return { symbol, prize: { kind: 'mini', mill: 0 } }
    const mill = COIN_MILLS[Math.floor(Math.random() * COIN_MILLS.length)] ?? 1000
    return { symbol, prize: { kind: 'credits', mill } }
  }
  return { symbol }
}

function viewGrid(grid: Cell[][]): ViewCell[][] {
  return grid.map((reel) => reel.map((cell) => ({ symbol: cell.symbol, prize: cell.prize })))
}

function easeSpin(u: number): number {
  if (u <= 0) return 0
  if (u >= 1) return 1
  const accelEnd = 0.14
  const brakeStart = 0.68
  if (u < accelEnd) {
    const z = u / accelEnd
    return 0.05 * z * z
  }
  if (u < brakeStart) {
    const z = (u - accelEnd) / (brakeStart - accelEnd)
    return 0.05 + 0.8 * z
  }
  const z = (u - brakeStart) / (1 - brakeStart)
  return 0.85 + 0.15 * (1 - (1 - z) ** 3)
}

function offsetFor(u: number, distance: number): number {
  if (u <= 0) return 0
  if (u >= 1) return distance
  let p = easeSpin(u)
  if (u > 0.8) {
    const z = (u - 0.8) / 0.2
    p += Math.sin(z * Math.PI) * (0.2 / Math.max(distance, 1))
  }
  return Math.max(0, p * distance)
}

export class ReelView {
  private ctx: CanvasRenderingContext2D
  private dpr = 1
  private width = 300
  private height = 180
  private labelBet = 50
  private grid: ViewCell[][] = []
  private highlight: boolean[][] | null = null
  private locks: boolean[][] | null = null
  private cover = false
  private glow: 'base' | 'free' | 'hold' = 'base'
  private anim: Anim | null = null
  private raf = 0
  private reduced: boolean

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas is unavailable')
    this.ctx = ctx
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    this.resize()
    this.raf = requestAnimationFrame(this.loop)
  }

  destroy(): void {
    cancelAnimationFrame(this.raf)
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect()
    this.dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.width = Math.max(1, rect.width)
    this.height = Math.max(1, rect.height)
    this.canvas.width = Math.max(1, Math.round(this.width * this.dpr))
    this.canvas.height = Math.max(1, Math.round(this.height * this.dpr))
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
  }

  show(grid: Cell[][], bet: number, highlight: boolean[][] | null = null): void {
    this.labelBet = bet
    this.grid = viewGrid(grid)
    this.highlight = highlight
    this.locks = null
    this.cover = false
  }

  setHighlight(highlight: boolean[][] | null): void {
    this.highlight = highlight
  }

  setLocks(locks: boolean[][] | null, cover = false): void {
    this.locks = locks
    this.cover = cover && locks !== null
  }

  setGlow(glow: 'base' | 'free' | 'hold'): void {
    this.glow = glow
  }

  setLabelBet(bet: number): void {
    this.labelBet = bet
  }

  cellCenter(reel: number, row: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect()
    const { reelW, cellH, gap } = this.metrics()
    return {
      x: rect.left + reel * (reelW + gap) + reelW / 2,
      y: rect.top + (row + 0.5) * cellH,
    }
  }

  spinTo(grid: Cell[][], opts: SpinOptions): Promise<void> {
    this.finishAnim()
    const finalGrid = viewGrid(grid)
    const turbo = opts.turbo || this.reduced
    const strips: Strip[] = []
    for (let reel = 0; reel < 5; reel++) {
      const anticipate = reel >= opts.anticipateFrom
      const distance = (turbo ? 10 : 16) + reel * (turbo ? 1 : 2) + (anticipate && !turbo ? 8 : anticipate ? 4 : 0)
      const cells: ViewCell[] = []
      for (let i = 0; i < distance; i++) cells.push(filler())
      const target = cells.length
      for (let row = 0; row < 3; row++) cells.push(finalGrid[reel][row])
      cells.push(filler())
      strips.push({
        cells,
        target,
        offset: 0,
        duration: (turbo ? 460 : 920) + reel * (turbo ? 110 : 240) + (anticipate ? (turbo ? 380 : 820) : 0),
        delay: reel * (turbo ? 28 : 70),
        anticipate,
        reel,
        row: 0,
        active: true,
      })
    }
    this.highlight = null
    this.locks = null
    this.cover = false
    return this.start({ kind: 'reels', strips, finalGrid, hurry: opts.hurry })
  }

  spinUnlocked(grid: Cell[][], locked: boolean[][], opts: SpinOptions): Promise<void> {
    this.finishAnim()
    const finalGrid = viewGrid(grid)
    const turbo = opts.turbo || this.reduced
    const strips: Strip[] = []
    for (let reel = 0; reel < 5; reel++) {
      for (let row = 0; row < 3; row++) {
        const active = !locked[reel]?.[row]
        const distance = active ? (turbo ? 6 : 8) : 0
        const cells: ViewCell[] = []
        for (let i = 0; i < distance; i++) cells.push(filler(0.62))
        const target = cells.length
        cells.push(active ? finalGrid[reel][row] : { symbol: 'blank' })
        cells.push({ symbol: 'blank' })
        strips.push({
          cells,
          target,
          offset: 0,
          duration: turbo ? 420 + reel * 30 : 680 + reel * 50 + row * 40,
          delay: (reel * 3 + row) * (turbo ? 16 : 28),
          anticipate: false,
          reel,
          row,
          active,
        })
      }
    }
    this.grid = finalGrid
    this.locks = locked.map((column) => column.slice())
    this.cover = true
    this.highlight = null
    return this.start({ kind: 'cells', strips, finalGrid, hurry: opts.hurry })
  }

  private start(partial: Omit<Anim, 'started' | 'resolve' | 'settled'>): Promise<void> {
    return new Promise((resolve) => {
      this.anim = { ...partial, started: performance.now(), resolve, settled: false }
    })
  }

  private finishAnim(): void {
    const anim = this.anim
    if (!anim || anim.settled) return
    anim.settled = true
    this.grid = anim.finalGrid
    this.anim = null
    anim.resolve()
  }

  private loop = (now: number): void => {
    this.advance(now)
    this.draw(now)
    this.raf = requestAnimationFrame(this.loop)
  }

  private advance(now: number): void {
    const anim = this.anim
    if (!anim || anim.settled) return
    const hurry = anim.hurry()
    let done = true
    for (const strip of anim.strips) {
      if (!strip.active) {
        strip.offset = strip.target
        continue
      }
      const dur = hurry ? Math.min(strip.duration, 120) : strip.duration
      const elapsed = now - anim.started - (hurry ? 0 : strip.delay)
      if (elapsed <= 0) {
        strip.offset = 0
        done = false
        continue
      }
      const u = dur <= 0 ? 1 : Math.min(1, elapsed / dur)
      strip.offset = offsetFor(u, strip.target)
      if (u < 1) done = false
    }
    if (!done) return
    anim.settled = true
    this.grid = anim.finalGrid
    this.anim = null
    anim.resolve()
  }

  private metrics(): { gap: number; reelW: number; cellH: number } {
    const gap = Math.max(4, this.width * 0.01)
    const reelW = (this.width - gap * 4) / 5
    const cellH = this.height / 3
    return { gap, reelW, cellH }
  }

  private draw(now: number): void {
    const ctx = this.ctx
    if (this.width < 2 || this.height < 2) return
    const felt = ctx.createLinearGradient(0, 0, 0, this.height)
    felt.addColorStop(0, '#166043')
    felt.addColorStop(0.45, '#0d3f2b')
    felt.addColorStop(1, '#082417')
    ctx.fillStyle = felt
    ctx.fillRect(0, 0, this.width, this.height)

    const { gap, reelW, cellH } = this.metrics()
    if (this.anim?.kind === 'reels') this.drawReelStrips(now, gap, reelW, cellH)
    else if (this.anim?.kind === 'cells') this.drawCellStrips(now, gap, reelW, cellH)
    else this.drawSettled(now, gap, reelW, cellH)

    for (let reel = 1; reel < 5; reel++) {
      const x = reel * (reelW + gap) - gap / 2
      ctx.fillStyle = 'rgba(240, 198, 90, 0.45)'
      ctx.fillRect(x, 6, 1.5, this.height - 12)
    }

    const shade = ctx.createLinearGradient(0, 0, 0, this.height)
    shade.addColorStop(0, 'rgba(0,0,0,0.22)')
    shade.addColorStop(0.12, 'rgba(0,0,0,0)')
    shade.addColorStop(0.88, 'rgba(0,0,0,0)')
    shade.addColorStop(1, 'rgba(0,0,0,0.28)')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, this.width, this.height)
    if (this.glow === 'free') {
      ctx.fillStyle = 'rgba(90, 220, 140, 0.07)'
      ctx.fillRect(0, 0, this.width, this.height)
    } else if (this.glow === 'hold') {
      ctx.fillStyle = 'rgba(255, 196, 80, 0.07)'
      ctx.fillRect(0, 0, this.width, this.height)
    }
  }

  private drawReelStrips(now: number, gap: number, reelW: number, cellH: number): void {
    const anim = this.anim
    if (!anim) return
    for (const strip of anim.strips) {
      const x = strip.reel * (reelW + gap)
      const shake = strip.anticipate ? Math.sin(now / 42) * 1.4 : 0
      this.clipReel(x + shake, 0, reelW, this.height, () => {
        const speed = Math.abs(strip.offset - (strip.cells.length ? 0 : 0))
        this.paintStrip(strip, x + shake, 0, reelW, cellH, speed > 0 && strip.offset < strip.target - 0.4)
      })
      if (strip.anticipate && strip.offset < strip.target) {
        const pulse = 0.45 + 0.55 * Math.abs(Math.sin(now / 90))
        this.strokeReel(x, reelW, `rgba(255, 226, 140, ${0.35 + pulse * 0.55})`, 3 + pulse * 2)
      }
    }
  }

  private drawCellStrips(now: number, gap: number, reelW: number, cellH: number): void {
    const anim = this.anim
    if (!anim) return
    for (let reel = 0; reel < 5; reel++) {
      for (let row = 0; row < 3; row++) {
        const x = reel * (reelW + gap)
        const y = row * cellH
        const locked = this.locks?.[reel]?.[row]
        this.clipReel(x, y, reelW, cellH, () => {
          if (locked) this.paintCell(this.grid[reel][row], x, y, reelW, cellH, false)
          else {
            const strip = anim.strips.find((item) => item.reel === reel && item.row === row)
            if (strip) this.paintStrip(strip, x, y, reelW, cellH, strip.offset < strip.target - 0.3)
          }
        })
        if (locked) this.ring(x, y, reelW, cellH, now, true)
      }
    }
  }

  private drawSettled(now: number, gap: number, reelW: number, cellH: number): void {
    for (let reel = 0; reel < 5; reel++) {
      for (let row = 0; row < 3; row++) {
        const x = reel * (reelW + gap)
        const y = row * cellH
        const locked = this.locks?.[reel]?.[row] ?? false
        const raw = this.grid[reel]?.[row]
        const cell =
          this.cover && this.locks && !locked && raw?.symbol !== 'coin' ? { symbol: 'blank' as const } : raw
        if (!cell) continue
        const hot = this.highlight?.[reel]?.[row] ?? false
        this.paintCell(cell, x, y, reelW, cellH, false)
        if (hot) this.ring(x, y, reelW, cellH, now, false)
        if (locked) this.ring(x, y, reelW, cellH, now, true)
      }
    }
  }

  private paintStrip(strip: Strip, x: number, y: number, w: number, h: number, blur: boolean): void {
    const first = Math.floor(strip.offset) - 1
    const last = first + 5
    for (let i = first; i <= last; i++) {
      const cell = strip.cells[i]
      if (!cell) continue
      const dy = y + (i - strip.offset) * h
      this.paintCell(cell, x, dy, w, h, blur)
    }
  }

  private paintCell(cell: ViewCell, x: number, y: number, w: number, h: number, blur: boolean): void {
    const ctx = this.ctx
    const pad = Math.min(w, h) * 0.04
    const sprite = spriteFor(cell, this.labelBet)
    ctx.save()
    if (blur) ctx.globalAlpha = 0.92
    ctx.drawImage(sprite, x + pad, y + pad, w - pad * 2, h - pad * 2)
    if (blur) {
      ctx.globalAlpha = 0.28
      ctx.drawImage(sprite, x + pad, y + pad - h * 0.12, w - pad * 2, h - pad * 2)
    }
    ctx.restore()
  }

  private ring(x: number, y: number, w: number, h: number, now: number, lock: boolean): void {
    const ctx = this.ctx
    const pulse = 0.55 + 0.45 * Math.sin(now / (lock ? 220 : 160))
    const inset = Math.min(w, h) * 0.06
    ctx.save()
    ctx.strokeStyle = lock ? `rgba(255, 214, 102, ${0.65 + pulse * 0.35})` : `rgba(255, 236, 170, ${0.55 + pulse * 0.4})`
    ctx.lineWidth = lock ? 3 : 3.5
    ctx.shadowColor = lock ? 'rgba(255, 196, 70, 0.9)' : 'rgba(255, 220, 120, 0.85)'
    ctx.shadowBlur = 8 + pulse * 10
    roundStroke(ctx, x + inset, y + inset, w - inset * 2, h - inset * 2, 12)
    ctx.stroke()
    ctx.restore()
  }

  private strokeReel(x: number, w: number, color: string, width: number): void {
    const ctx = this.ctx
    ctx.save()
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.shadowColor = color
    ctx.shadowBlur = 16
    ctx.strokeRect(x + 2, 2, w - 4, this.height - 4)
    ctx.restore()
  }

  private clipReel(x: number, y: number, w: number, h: number, paint: () => void): void {
    const ctx = this.ctx
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, w, h)
    ctx.clip()
    paint()
    ctx.restore()
  }
}

function roundStroke(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}
