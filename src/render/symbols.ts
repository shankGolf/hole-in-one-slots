import { formatCoinFace } from '../format'
import { MINI_MILL, MINOR_MILL } from '../game/config'
import { credits } from '../game/math'
import type { CoinPrize, SymbolId } from '../game/types'

export interface ViewCell {
  symbol: SymbolId | 'blank'
  prize?: CoinPrize
}

const SIZE = 360
const cache = new Map<string, HTMLCanvasElement>()

export function clearSpriteCache(): void {
  cache.clear()
}

export function spriteFor(cell: ViewCell, bet: number): HTMLCanvasElement {
  const key = `${cell.symbol}:${cell.prize?.kind ?? ''}:${cell.prize?.mill ?? 0}:${cell.prize?.kind === 'credits' ? bet : 0}`
  let canvas = cache.get(key)
  if (!canvas) {
    canvas = document.createElement('canvas')
    canvas.width = SIZE
    canvas.height = SIZE
    const ctx = canvas.getContext('2d')
    if (!ctx) return canvas
    drawSymbol(ctx, cell, bet)
    cache.set(key, canvas)
  }
  return canvas
}

function drawSymbol(ctx: CanvasRenderingContext2D, cell: ViewCell, bet: number): void {
  ctx.clearRect(0, 0, SIZE, SIZE)
  switch (cell.symbol) {
    case 'blank':
      drawBlank(ctx)
      break
    case 'coin':
      drawCoin(ctx, cell.prize, bet)
      break
    case 'wild':
      drawTrophy(ctx)
      break
    case 'scatter':
      drawJacket(ctx)
      break
    case 'bag':
      drawBag(ctx)
      break
    case 'driver':
      drawDriver(ctx)
      break
    case 'cart':
      drawCart(ctx)
      break
    case 'flag':
      drawFlag(ctx)
      break
    default:
      drawRoyal(ctx, royalText(cell.symbol))
  }
}

function royalText(symbol: SymbolId): string {
  if (symbol === 'ace') return 'A'
  if (symbol === 'king') return 'K'
  if (symbol === 'queen') return 'Q'
  if (symbol === 'jack') return 'J'
  if (symbol === 'ten') return '10'
  return '?'
}

function goldGradient(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): CanvasGradient {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r)
  g.addColorStop(0, '#fff7d2')
  g.addColorStop(0.35, '#ffe08a')
  g.addColorStop(0.72, '#e0a322')
  g.addColorStop(1, '#8a5a10')
  return g
}

function laurel(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, side: 1 | -1): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(side, 1)
  for (let i = 0; i < 8; i++) {
    const a = -1.05 + i * 0.28
    ctx.save()
    ctx.translate(Math.cos(a) * r, Math.sin(a) * r)
    ctx.rotate(a + Math.PI / 2)
    ctx.beginPath()
    ctx.ellipse(0, 0, r * 0.16, r * 0.07, 0, 0, Math.PI * 2)
    ctx.fillStyle = i % 2 === 0 ? '#f3d78a' : '#c8922a'
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
}

function fitText(ctx: CanvasRenderingContext2D, text: string, max: number, size: number, weight = 900): number {
  let next = size
  do {
    ctx.font = `${weight} ${next}px Cinzel, Georgia, serif`
    if (ctx.measureText(text).width <= max) return next
    next -= 4
  } while (next > 24)
  return next
}

function drawBlank(ctx: CanvasRenderingContext2D): void {
  const g = ctx.createRadialGradient(180, 160, 20, 180, 180, 120)
  g.addColorStop(0, '#14553a')
  g.addColorStop(1, '#0a2e1e')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(180, 180, 92, 0, Math.PI * 2)
  ctx.fill()
  ctx.lineWidth = 4
  ctx.strokeStyle = 'rgba(212, 168, 74, 0.25)'
  ctx.stroke()
}

function drawCoin(ctx: CanvasRenderingContext2D, prize: CoinPrize | undefined, bet: number): void {
  const kind = prize?.kind ?? 'credits'
  laurel(ctx, 180, 186, 148, 1)
  laurel(ctx, 180, 186, 148, -1)
  ctx.beginPath()
  ctx.arc(180, 176, 104, 0, Math.PI * 2)
  ctx.fillStyle = kind === 'mini' ? '#1f7a3a' : kind === 'minor' ? '#1d4f9a' : kind === 'major' ? '#6a2d86' : '#7a5210'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(180, 176, 92, 0, Math.PI * 2)
  ctx.fillStyle = goldGradient(ctx, 180, 176, 92)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(180, 176, 78, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(255, 236, 170, 0.7)'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(156, 148, 36, 16, -0.5, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255,255,255,0.28)'
  ctx.fill()

  let label = '1'
  if (kind === 'mini') label = 'MINI'
  else if (kind === 'minor') label = 'MINOR'
  else if (kind === 'major') label = 'MAJOR'
  else label = formatCoinFace(credits(prize?.mill ?? 1000, bet))

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const size = fitText(ctx, label, kind === 'credits' ? 120 : 130, kind === 'credits' ? 72 : 40)
  ctx.font = `900 ${size}px Cinzel, Georgia, serif`
  ctx.lineWidth = 6
  ctx.strokeStyle = '#6a420c'
  ctx.strokeText(label, 180, kind === 'credits' ? 180 : 168)
  ctx.fillStyle = '#fff6d2'
  ctx.fillText(label, 180, kind === 'credits' ? 180 : 168)
  if (kind !== 'credits') {
    const value = kind === 'mini' ? credits(MINI_MILL, bet) : kind === 'minor' ? credits(MINOR_MILL, bet) : null
    if (value !== null) {
      ctx.font = '700 28px Cinzel, Georgia, serif'
      ctx.lineWidth = 4
      ctx.strokeText(formatCoinFace(value), 180, 206)
      ctx.fillText(formatCoinFace(value), 180, 206)
    }
  }
}

function drawRoyal(ctx: CanvasRenderingContext2D, letter: string): void {
  laurel(ctx, 78, 180, 70, 1)
  laurel(ctx, 282, 180, 70, -1)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const size = letter === '10' ? 148 : 188
  ctx.font = `900 ${size}px Cinzel, Georgia, serif`
  ctx.lineWidth = 10
  ctx.strokeStyle = '#5c3a0c'
  ctx.strokeText(letter, 180, 188)
  ctx.fillStyle = goldGradient(ctx, 180, 180, 120)
  ctx.fillText(letter, 180, 188)
  ctx.lineWidth = 2
  ctx.strokeStyle = 'rgba(255, 244, 200, 0.8)'
  ctx.strokeText(letter, 180, 188)
}

function drawTrophy(ctx: CanvasRenderingContext2D): void {
  ctx.save()
  ctx.translate(180, 168)
  const cup = goldGradient(ctx, 0, -10, 90)
  ctx.fillStyle = cup
  ctx.beginPath()
  ctx.moveTo(-58, -78)
  ctx.quadraticCurveTo(-70, 10, -28, 36)
  ctx.lineTo(28, 36)
  ctx.quadraticCurveTo(70, 10, 58, -78)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#fff1c2'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.strokeStyle = '#f0d48a'
  ctx.lineWidth = 8
  ctx.beginPath()
  ctx.arc(-62, -30, 26, -0.4, 2.4)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(62, -30, 26, Math.PI - 2.4, 0.4)
  ctx.stroke()
  ctx.fillStyle = goldGradient(ctx, 0, 50, 40)
  ctx.fillRect(-16, 32, 32, 28)
  ctx.beginPath()
  ctx.moveTo(-48, 60)
  ctx.lineTo(48, 60)
  ctx.lineTo(58, 86)
  ctx.lineTo(-58, 86)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.beginPath()
  ctx.ellipse(-16, -40, 14, 28, -0.3, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  ribbon(ctx, 'WILD', 250)
}

function drawJacket(ctx: CanvasRenderingContext2D): void {
  ctx.save()
  ctx.translate(180, 150)
  ctx.fillStyle = '#0e6a38'
  ctx.beginPath()
  ctx.moveTo(-78, -20)
  ctx.quadraticCurveTo(-96, 40, -70, 92)
  ctx.lineTo(70, 92)
  ctx.quadraticCurveTo(96, 40, 78, -20)
  ctx.lineTo(36, -46)
  ctx.lineTo(0, -8)
  ctx.lineTo(-36, -46)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#084e28'
  ctx.beginPath()
  ctx.moveTo(-36, -46)
  ctx.lineTo(0, -8)
  ctx.lineTo(-8, 92)
  ctx.lineTo(-36, 40)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(36, -46)
  ctx.lineTo(0, -8)
  ctx.lineTo(8, 92)
  ctx.lineTo(36, 40)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#f0d48a'
  for (let i = 0; i < 3; i++) {
    ctx.beginPath()
    ctx.arc(-16, -10 + i * 28, 5, 0, Math.PI * 2)
    ctx.arc(16, -10 + i * 28, 5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
  ribbon(ctx, 'FREE GAMES', 268)
}

function drawBag(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = '#e7edf4'
  ctx.lineWidth = 7
  ctx.lineCap = 'round'
  const clubs: Array<[number, number, string]> = [
    [118, 118, '#dfe6ee'],
    [156, 86, '#f3d78a'],
    [206, 96, '#dfe6ee'],
    [244, 124, '#f3d78a'],
  ]
  for (const [x, y, color] of clubs) {
    ctx.beginPath()
    ctx.moveTo(x, y + 18)
    ctx.lineTo(180, 176)
    ctx.stroke()
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(x, y, 18, 10, -0.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#8d6a2a'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.strokeStyle = '#e7edf4'
    ctx.lineWidth = 7
  }
  const body = ctx.createLinearGradient(100, 0, 270, 0)
  body.addColorStop(0, '#6a3a1c')
  body.addColorStop(0.45, '#c4843c')
  body.addColorStop(1, '#4a2412')
  ctx.fillStyle = body
  roundRect(ctx, 108, 168, 144, 132, 36)
  ctx.fill()
  ctx.strokeStyle = '#f0d48a'
  ctx.lineWidth = 6
  ctx.stroke()
  ctx.fillStyle = '#f0d48a'
  ctx.fillRect(124, 188, 112, 12)
  ctx.beginPath()
  ctx.arc(180, 236, 18, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#3a1c0c'
  ctx.font = '900 20px Cinzel, Georgia, serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('H', 180, 237)
}

function drawDriver(ctx: CanvasRenderingContext2D): void {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#6b4423'
  ctx.lineWidth = 18
  ctx.beginPath()
  ctx.moveTo(72, 300)
  ctx.lineTo(118, 230)
  ctx.stroke()
  ctx.strokeStyle = '#222'
  ctx.lineWidth = 9
  ctx.beginPath()
  ctx.moveTo(112, 238)
  ctx.lineTo(188, 128)
  ctx.stroke()
  ctx.save()
  ctx.translate(188, 128)
  ctx.rotate(-0.72)
  ctx.fillStyle = '#dfe5ee'
  ctx.strokeStyle = '#8e98a6'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(0, -34)
  ctx.lineTo(8, -38)
  ctx.quadraticCurveTo(78, -28, 86, 8)
  ctx.quadraticCurveTo(78, 42, 8, 34)
  ctx.lineTo(0, 30)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.strokeStyle = '#9aa6b4'
  ctx.lineWidth = 2
  for (let i = 0; i < 4; i++) {
    ctx.beginPath()
    ctx.moveTo(14, -16 + i * 10)
    ctx.lineTo(62, -12 + i * 10)
    ctx.stroke()
  }
  ctx.fillStyle = goldGradient(ctx, 30, 8, 40)
  ctx.fillRect(0, 18, 70, 8)
  ctx.restore()
}

function drawCart(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#111'
  wheel(ctx, 118, 250, 34)
  wheel(ctx, 246, 250, 34)
  ctx.fillStyle = '#f7f4ea'
  roundRect(ctx, 70, 156, 214, 86, 18)
  ctx.fill()
  ctx.strokeStyle = '#d9d3c4'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.fillStyle = '#e7c15a'
  ctx.beginPath()
  ctx.moveTo(86, 156)
  ctx.lineTo(262, 156)
  ctx.lineTo(246, 108)
  ctx.lineTo(168, 92)
  ctx.lineTo(108, 116)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#8a6a2a'
  ctx.lineWidth = 4
  ctx.stroke()
  ctx.strokeStyle = '#5c4316'
  ctx.beginPath()
  ctx.moveTo(168, 96)
  ctx.lineTo(168, 156)
  ctx.stroke()
  ctx.fillStyle = '#14382c'
  ctx.fillRect(176, 112, 58, 40)
  ctx.fillStyle = '#efeae0'
  roundRect(ctx, 188, 168, 78, 34, 8)
  ctx.fill()
  ctx.strokeStyle = '#b9b3a6'
  ctx.stroke()
}

function wheel(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f0d48a'
  ctx.beginPath()
  ctx.arc(x, y, r * 0.38, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#111'
}

function drawFlag(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#1f8a45'
  ctx.beginPath()
  ctx.ellipse(180, 268, 70, 22, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#f4f4f4'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(176, 250)
  ctx.lineTo(176, 78)
  ctx.stroke()
  ctx.fillStyle = '#d31f32'
  ctx.beginPath()
  ctx.moveTo(176, 78)
  ctx.lineTo(286, 108)
  ctx.lineTo(176, 142)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#f2f2f2'
  ctx.fillRect(168, 246, 16, 10)
}

function ribbon(ctx: CanvasRenderingContext2D, text: string, y: number): void {
  ctx.fillStyle = '#9d1c2c'
  roundRect(ctx, 58, y - 22, 244, 40, 8)
  ctx.fill()
  ctx.fillStyle = '#fff6d8'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const size = fitText(ctx, text, 220, 26, 700)
  ctx.font = `700 ${size}px Cinzel, Georgia, serif`
  ctx.fillText(text, 180, y)
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}
