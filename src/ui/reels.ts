import { ROWS, type SymbolId } from "../math/config";
import type { GoldBall } from "../math/engine";
import { drawEmptyTee, drawLockRing, drawSymbol } from "./symbols";

export interface CellView {
  symbol: SymbolId;
  ball: GoldBall | null;
}

export type CabinetMode = "base" | "free" | "lock";

interface ReelAnim {
  finalTop: number;
  steps: number;
  start: number;
  duration: number;
  anticipate: boolean;
  landed: boolean;
  bounceFrom: number;
}

interface CellSpin {
  reel: number;
  row: number;
  start: number;
  duration: number;
  offset: number;
}

const BLUR_SYMBOLS: SymbolId[] = ["T10", "J", "Q", "K", "A", "FLAG", "CART", "DRIVER", "BAG", "COIN"];

/**
 * Canvas reels. Column spins ease out and settle with a short bounce.
 * Pinseeker Lock switches to per-cell spins on the empty tees.
 */
export class ReelEngine {
  private ctx: CanvasRenderingContext2D;
  private raf = 0;
  private time = 0;
  private viewW = 0;
  private viewH = 0;
  private cells: { x: number; y: number; w: number; h: number }[][] = [];
  private grid: CellView[][] = blankGrid();
  private highlight: boolean[][] | null = null;
  private mode: CabinetMode = "base";
  private anims: (ReelAnim | null)[] = [null, null, null, null, null];
  private strips: SymbolId[][] | null = null;
  private lockBalls: (GoldBall | null)[][] | null = null;
  private cellSpins: CellSpin[] = [];
  private cellSpinResolve: (() => void) | null = null;
  private spinResolve: (() => void) | null = null;
  private onReelStop: ((index: number) => void) | null = null;
  private onAnticipate: ((index: number) => void) | null = null;
  private anticipated = [false, false, false, false, false];
  private shakeUntil = 0;
  private reduced: boolean;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not available");
    this.ctx = ctx;
    this.reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  start(): void {
    const loop = (now: number) => {
      this.time = now;
      this.tick(now);
      this.draw(now);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
  }

  resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.viewW = w;
    this.viewH = h;
    this.layout();
  }

  setGrid(grid: CellView[][]): void {
    this.grid = grid.map((reel) => reel.map((cell) => ({ ...cell, ball: cell.ball ? { ...cell.ball } : null })));
    this.anims = [null, null, null, null, null];
    this.lockBalls = null;
    this.cellSpins = [];
  }

  setHighlight(mask: boolean[][] | null): void {
    this.highlight = mask;
  }

  setMode(mode: CabinetMode): void {
    this.mode = mode;
    if (mode !== "lock") this.lockBalls = null;
  }

  showLock(balls: (GoldBall | null)[][]): void {
    this.mode = "lock";
    this.lockBalls = balls.map((reel) => reel.map((ball) => (ball ? { ...ball } : null)));
    this.cellSpins = [];
    this.highlight = null;
  }

  shake(): void {
    this.shakeUntil = performance.now() + 180;
  }

  skip(): void {
    const now = performance.now();
    let stopped = false;
    this.anims.forEach((anim, index) => {
      if (anim && !anim.landed) {
        anim.landed = true;
        anim.bounceFrom = now;
        this.onReelStop?.(index);
        stopped = true;
      }
    });
    if (stopped) this.finishSpinIfDone();
    if (this.cellSpins.length) {
      this.cellSpins = [];
      this.cellSpinResolve?.();
      this.cellSpinResolve = null;
    }
  }

  spinTo(opts: {
    strips: SymbolId[][];
    stops: number[];
    grid: CellView[][];
    anticipate: boolean[];
    turbo: boolean;
    onReelStop?: (index: number) => void;
    onAnticipate?: (index: number) => void;
  }): Promise<void> {
    this.mode = this.mode === "free" ? "free" : "base";
    this.lockBalls = null;
    this.highlight = null;
    this.strips = opts.strips;
    this.grid = opts.grid.map((reel) => reel.map((cell) => ({ ...cell, ball: cell.ball ? { ...cell.ball } : null })));
    this.onReelStop = opts.onReelStop ?? null;
    this.onAnticipate = opts.onAnticipate ?? null;
    this.anticipated = [false, false, false, false, false];
    const now = performance.now();
    const turbo = opts.turbo || this.reduced;
    this.anims = opts.stops.map((stop, index) => {
      const length = opts.strips[index]!.length;
      const extra = (turbo ? 2 : 4) + index;
      const anticipate = opts.anticipate[index] ?? false;
      const duration = turbo ? 260 + index * 70 : 680 + index * 230 + (anticipate ? 780 : 0);
      return {
        finalTop: stop,
        steps: extra * length,
        start: now,
        duration,
        anticipate,
        landed: false,
        bounceFrom: 0,
      };
    });
    return new Promise((resolve) => {
      this.spinResolve = resolve;
    });
  }

  respinEmpty(next: (GoldBall | null)[][], turbo: boolean): Promise<void> {
    if (!this.lockBalls) this.lockBalls = next.map((reel) => reel.map(() => null));
    const now = performance.now();
    const duration = turbo || this.reduced ? 200 : 560;
    const spins: CellSpin[] = [];
    this.lockBalls.forEach((reel, reelIndex) => {
      reel.forEach((ball, row) => {
        if (!ball) spins.push({ reel: reelIndex, row, start: now, duration, offset: Math.random() * 10 });
      });
    });
    this.cellSpins = spins;
    return new Promise((resolve) => {
      this.cellSpinResolve = () => {
        this.lockBalls = next.map((reel) => reel.map((ball) => (ball ? { ...ball } : null)));
        resolve();
      };
      if (spins.length === 0) {
        this.cellSpinResolve();
        this.cellSpinResolve = null;
      }
    });
  }

  private finishSpinIfDone(): void {
    if (this.anims.every((anim) => !anim || anim.landed)) {
      this.spinResolve?.();
      this.spinResolve = null;
      this.onReelStop = null;
      this.onAnticipate = null;
    }
  }

  private tick(now: number): void {
    this.anims.forEach((anim, index) => {
      if (!anim || anim.landed) return;
      const t = (now - anim.start) / anim.duration;
      if (anim.anticipate && t > 0.4 && !this.anticipated[index]) {
        this.anticipated[index] = true;
        this.onAnticipate?.(index);
      }
      if (t >= 1) {
        anim.landed = true;
        anim.bounceFrom = now;
        this.onReelStop?.(index);
        this.finishSpinIfDone();
      }
    });
    if (this.cellSpins.length && this.cellSpins.every((spin) => now - spin.start >= spin.duration)) {
      this.cellSpins = [];
      this.cellSpinResolve?.();
      this.cellSpinResolve = null;
    }
  }

  private layout(): void {
    const gapX = Math.max(3, this.viewW * 0.012);
    const gapY = Math.max(3, this.viewH * 0.018);
    const cellW = (this.viewW - gapX * 6) / 5;
    const cellH = (this.viewH - gapY * 4) / 3;
    this.cells = [];
    for (let reel = 0; reel < 5; reel++) {
      const column = [];
      for (let row = 0; row < 3; row++) {
        column.push({
          x: gapX + reel * (cellW + gapX),
          y: gapY + row * (cellH + gapY),
          w: cellW,
          h: cellH,
        });
      }
      this.cells.push(column);
    }
  }

  private draw(now: number): void {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    if (w < 2 || h < 2) return;
    ctx.clearRect(0, 0, w, h);
    const felt = ctx.createRadialGradient(w / 2, h * 0.4, w * 0.1, w / 2, h / 2, w * 0.7);
    felt.addColorStop(0, "#187243");
    felt.addColorStop(0.55, "#0c4524");
    felt.addColorStop(1, "#062615");
    ctx.fillStyle = felt;
    ctx.fillRect(0, 0, w, h);

    if (this.mode === "free") {
      ctx.strokeStyle = "rgba(240, 210, 120, .55)";
      ctx.lineWidth = 4;
      ctx.strokeRect(3, 3, w - 6, h - 6);
    }

    const shake = now < this.shakeUntil ? Math.sin(now / 18) * 2 : 0;
    ctx.save();
    ctx.translate(shake, 0);

    if (this.mode === "lock" && this.lockBalls) this.drawLock(now);
    else this.drawReels(now);

    ctx.restore();
  }

  private drawReels(now: number): void {
    const ctx = this.ctx;
    for (let reel = 0; reel < 5; reel++) {
      const column = this.cells[reel];
      if (!column?.[0]) continue;
      const anim = this.anims[reel];
      const { x, w, h } = column[0];
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - 2, 0, w + 4, this.viewH);
      ctx.clip();
      if (anim && this.strips) {
        const top = this.topFloat(anim, now);
        const speed = this.speed(anim, now);
        const base = Math.floor(top);
        const strip = this.strips[reel]!;
        const length = strip.length;
        const bouncing = anim.landed && now - anim.bounceFrom < 150;
        const bounce = bouncing ? Math.sin(((now - anim.bounceFrom) / 150) * Math.PI) * h * 0.07 : 0;
        const jiggle = anim.anticipate && !anim.landed ? Math.sin(now / 36) * 2.5 : 0;
        for (let k = -1; k <= ROWS; k++) {
          const index = base + k;
          const symbol = strip[((index % length) + length) % length]!;
          const y = (index - top) * (h + (column[1]!.y - column[0]!.y - h)) + column[0].y + bounce;
          const landed = anim.landed && k >= 0 && k < ROWS;
          const landedView = landed ? this.grid[reel]?.[k] : null;
          const ball = landedView?.ball ?? null;
          const shown = landedView?.symbol ?? symbol;
          if (speed > 0.45 && !anim.landed) {
            ctx.globalAlpha = 0.35;
            this.paintSymbol(symbol, x + jiggle, y - h * 0.16, w, h, null, now);
            ctx.globalAlpha = 1;
          }
          this.paintSymbol(shown, x + jiggle, y, w, h, ball, now, landed ? this.cellHot(reel, k) : null);
        }
      } else {
        for (let row = 0; row < 3; row++) {
          const cell = this.grid[reel]?.[row];
          const box = column[row];
          if (!cell || !box) continue;
          this.paintSymbol(cell.symbol, box.x, box.y, box.w, box.h, cell.ball, now, this.cellHot(reel, row));
        }
      }
      ctx.restore();
    }
  }

  private cellHot(reel: number, row: number): boolean | null {
    if (!this.highlight) return null;
    return this.highlight[reel]?.[row] ?? false;
  }

  private paintSymbol(
    symbol: SymbolId,
    x: number,
    y: number,
    w: number,
    h: number,
    ball: GoldBall | null,
    time: number,
    hot: boolean | null = null,
  ): void {
    const ctx = this.ctx;
    ctx.save();
    if (hot === false) ctx.globalAlpha = 0.32;
    if (hot === true) {
      const pulse = 0.35 + 0.25 * Math.sin(time / 160);
      ctx.save();
      ctx.fillStyle = `rgba(255, 214, 90, ${pulse})`;
      ctx.shadowColor = "rgba(255, 200, 60, .9)";
      ctx.shadowBlur = 18;
      round(ctx, x + 2, y + 2, w - 4, h - 4, 14);
      ctx.fill();
      ctx.restore();
    }
    drawSymbol(ctx, symbol, x, y, w, h, ball, time);
    ctx.restore();
  }

  private drawLock(now: number): void {
    const balls = this.lockBalls;
    if (!balls) return;
    for (let reel = 0; reel < 5; reel++) {
      for (let row = 0; row < 3; row++) {
        const box = this.cells[reel]?.[row];
        if (!box) continue;
        const spin = this.cellSpins.find((item) => item.reel === reel && item.row === row);
        if (spin) {
          const t = Math.min(1, (now - spin.start) / spin.duration);
          const speed = 1 - t;
          const shift = ((now / 70 + spin.offset) % 1) * box.h;
          this.ctx.save();
          this.ctx.beginPath();
          this.ctx.rect(box.x, box.y, box.w, box.h);
          this.ctx.clip();
          for (let k = -1; k <= 2; k++) {
            const symbol = BLUR_SYMBOLS[(reel * 3 + row + k + Math.floor(now / 70)) % BLUR_SYMBOLS.length]!;
            this.ctx.globalAlpha = 0.85;
            drawSymbol(this.ctx, symbol, box.x, box.y + k * box.h + shift * speed, box.w, box.h, null, now);
          }
          this.ctx.restore();
          continue;
        }
        const ball = balls[reel]?.[row] ?? null;
        if (ball) {
          drawLockRing(this.ctx, box.x, box.y, box.w, box.h, now + reel * 80);
          drawSymbol(this.ctx, "COIN", box.x, box.y, box.w, box.h, ball, now);
        } else {
          drawEmptyTee(this.ctx, box.x, box.y, box.w, box.h);
        }
      }
    }
  }

  private topFloat(anim: ReelAnim, now: number): number {
    if (anim.landed) return anim.finalTop;
    const t = Math.min(1, (now - anim.start) / anim.duration);
    const eased = anim.anticipate ? anticipateEase(t) : easeOutCubic(t);
    return anim.finalTop + anim.steps * (1 - eased);
  }

  private speed(anim: ReelAnim, now: number): number {
    if (anim.landed) return 0;
    const before = this.topFloat(anim, now - 16);
    const after = this.topFloat(anim, now);
    return Math.abs(before - after);
  }
}

function blankGrid(): CellView[][] {
  return Array.from({ length: 5 }, () =>
    Array.from({ length: 3 }, () => ({ symbol: "T10" as SymbolId, ball: null })),
  );
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function anticipateEase(t: number): number {
  if (t < 0.42) return easeOutCubic(t / 0.42) * 0.78;
  const u = (t - 0.42) / 0.58;
  return 0.78 + (u * u * (3 - 2 * u)) * 0.22;
}

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}
