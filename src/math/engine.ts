import {
  BASE_PRIZES,
  BASE_STRIPS,
  BET_LADDER,
  FREE_GAME_MULTIPLIER,
  FREE_PRIZES,
  FREE_SPINS,
  FREE_STRIPS,
  GRAND_CONTRIB,
  GRAND_SEED_MULT,
  MAJOR_CONTRIB,
  MAJOR_SEED_MULT,
  MAX_FREE_SPINS,
  MINI_MULT,
  MINOR_MULT,
  PAYING_SYMBOLS,
  PAYTABLE,
  PINSEEKER_COIN_CHANCE,
  PINSEEKER_COIN_CHANCE_FREE,
  PINSEEKER_RESPINS,
  PINSEEKER_TRIGGER,
  RETRIGGER_SPINS,
  ROWS,
  SCATTER_PAY,
  WAYS,
  type PrizeKind,
  type PrizeTier,
  type SymbolId,
} from "./config";
import { int, type RNG } from "./rng";

export interface GoldBall {
  kind: PrizeKind;
  /**
   * Credit value for credits / mini / minor, resolved when the ball lands.
   * Major stays 0 until the Pinseeker Lock is collected, because it pays
   * whatever the progressive meter shows at that moment.
   */
  credits: number;
}

export interface WayWin {
  symbol: SymbolId;
  /** How many adjacent reels, from the left. 3, 4, or 5. */
  count: number;
  ways: number;
  payout: number;
}

export interface JackpotMeters {
  /** Extra credits above the seed, keyed by bet size. */
  majorExtra: Record<string, number>;
  grandExtra: Record<string, number>;
}

export function emptyMeters(): JackpotMeters {
  return { majorExtra: {}, grandExtra: {} };
}

export function cloneMeters(m: JackpotMeters): JackpotMeters {
  return {
    majorExtra: { ...m.majorExtra },
    grandExtra: { ...m.grandExtra },
  };
}

function betKey(bet: number): string {
  return String(bet);
}

export function miniValue(bet: number): number {
  return MINI_MULT * bet;
}

export function minorValue(bet: number): number {
  return MINOR_MULT * bet;
}

export function majorValue(bet: number, meters: JackpotMeters): number {
  return Math.round(MAJOR_SEED_MULT * bet + (meters.majorExtra[betKey(bet)] ?? 0));
}

export function grandValue(bet: number, meters: JackpotMeters): number {
  return Math.round(GRAND_SEED_MULT * bet + (meters.grandExtra[betKey(bet)] ?? 0));
}

/** Called once per paid spin, before the spin resolves. */
export function contribute(bet: number, meters: JackpotMeters): void {
  const key = betKey(bet);
  meters.majorExtra[key] = (meters.majorExtra[key] ?? 0) + bet * MAJOR_CONTRIB;
  meters.grandExtra[key] = (meters.grandExtra[key] ?? 0) + bet * GRAND_CONTRIB;
}

export function takeMajor(bet: number, meters: JackpotMeters): number {
  const award = majorValue(bet, meters);
  meters.majorExtra[betKey(bet)] = 0;
  return award;
}

export function takeGrand(bet: number, meters: JackpotMeters): number {
  const award = grandValue(bet, meters);
  meters.grandExtra[betKey(bet)] = 0;
  return award;
}

export function weightedTier(rng: RNG, table: readonly PrizeTier[]): PrizeTier {
  let total = 0;
  for (const tier of table) total += tier.weight;
  let r = rng.next() * total;
  for (const tier of table) {
    r -= tier.weight;
    if (r < 0) return tier;
  }
  return table[table.length - 1]!;
}

export function ballFromTier(tier: PrizeTier, bet: number): GoldBall {
  if (tier.kind === "major") return { kind: "major", credits: 0 };
  if (tier.kind === "mini") return { kind: "mini", credits: miniValue(bet) };
  if (tier.kind === "minor") return { kind: "minor", credits: minorValue(bet) };
  return { kind: "credits", credits: Math.round(tier.mult * bet) };
}

export function gridFromStops(strips: SymbolId[][], stops: number[]): SymbolId[][] {
  return stops.map((stop, reel) => {
    const strip = strips[reel]!;
    const n = strip.length;
    return [0, 1, 2].map((row) => strip[(stop + row) % n]!);
  });
}

export function countSymbol(grid: SymbolId[][], symbol: SymbolId): number {
  let n = 0;
  for (const reel of grid) for (const cell of reel) if (cell === symbol) n++;
  return n;
}

/**
 * 243-ways evaluation.
 * Wilds substitute for paying symbols. A way made only of wilds is paid on
 * the trophy table, not again on every other symbol.
 */
export function evaluateWays(grid: SymbolId[][], bet: number, multiplier = 1): WayWin[] {
  const wins: WayWin[] = [];
  const rows = grid[0]?.length ?? ROWS;
  for (const sym of PAYING_SYMBOLS) {
    const counts: number[] = [];
    const wildCounts: number[] = [];
    for (let reel = 0; reel < grid.length; reel++) {
      let matches = 0;
      let wilds = 0;
      const column = grid[reel]!;
      for (let row = 0; row < rows; row++) {
        const cell = column[row];
        if (cell === "WILD") wilds++;
        if (sym === "WILD") {
          if (cell === "WILD") matches++;
        } else if (cell === sym || cell === "WILD") {
          matches++;
        }
      }
      if (matches === 0) break;
      counts.push(matches);
      wildCounts.push(wilds);
    }
    if (counts.length < 3) continue;
    let ways = 1;
    for (const c of counts) ways *= c;
    if (sym !== "WILD") {
      let pure = 1;
      let pureOk = true;
      for (const w of wildCounts) {
        if (w === 0) {
          pureOk = false;
          break;
        }
        pure *= w;
      }
      if (pureOk) ways -= pure;
    }
    if (ways <= 0) continue;
    const coins = PAYTABLE[sym][counts.length - 3];
    const payout = Math.round((coins * ways * bet * multiplier) / WAYS);
    if (payout <= 0) continue;
    wins.push({ symbol: sym, count: counts.length, ways, payout });
  }
  return wins;
}

export function lineWinTotal(wins: WayWin[]): number {
  let total = 0;
  for (const win of wins) total += win.payout;
  return total;
}

export function scatterPayout(count: number, bet: number): number {
  const mult = SCATTER_PAY[count] ?? 0;
  if (mult <= 0) return 0;
  return Math.round(mult * bet);
}

export function freeSpinsAwarded(count: number, inFreeGames: boolean): number {
  if (inFreeGames) return RETRIGGER_SPINS[count] ?? 0;
  return FREE_SPINS[count] ?? 0;
}

/** Reels that should slow down because a feature is one good stop away. */
export function anticipationReels(symbols: SymbolId[][]): boolean[] {
  const flags = symbols.map(() => false);
  let scatters = 0;
  let coins = 0;
  for (let reel = 0; reel < symbols.length; reel++) {
    if (reel > 0 && (scatters >= 2 || coins >= 4)) flags[reel] = true;
    for (const cell of symbols[reel]!) {
      if (cell === "SCATTER") scatters++;
      if (cell === "COIN") coins++;
    }
  }
  return flags;
}

export function winningMask(symbols: SymbolId[][], wins: WayWin[]): boolean[][] {
  const mask = symbols.map((reel) => reel.map(() => false));
  for (const win of wins) {
    for (let reel = 0; reel < win.count; reel++) {
      const column = symbols[reel]!;
      for (let row = 0; row < column.length; row++) {
        const cell = column[row];
        if (cell === win.symbol || (win.symbol !== "WILD" && cell === "WILD") || (win.symbol === "WILD" && cell === "WILD")) {
          mask[reel]![row] = true;
        }
      }
    }
  }
  return mask;
}

export function scatterMask(symbols: SymbolId[][]): boolean[][] {
  return symbols.map((reel) => reel.map((cell) => cell === "SCATTER"));
}

export function coinMask(symbols: SymbolId[][]): boolean[][] {
  return symbols.map((reel) => reel.map((cell) => cell === "COIN"));
}

function emptyBalls(symbols: SymbolId[][]): (GoldBall | null)[][] {
  return symbols.map((reel) => reel.map(() => null));
}

export function assignBalls(
  symbols: SymbolId[][],
  rng: RNG,
  table: readonly PrizeTier[],
  bet: number,
): (GoldBall | null)[][] {
  return symbols.map((reel) =>
    reel.map((cell) => (cell === "COIN" ? ballFromTier(weightedTier(rng, table), bet) : null)),
  );
}

export interface PinStep {
  landed: { reel: number; row: number; ball: GoldBall }[];
  respinsRemaining: number;
  filled: number;
}

export interface CollectionEvent {
  reel: number;
  row: number;
  kind: PrizeKind | "grand";
  credits: number;
  majorPool: number;
  grandPool: number;
}

export interface PinseekerResult {
  startBalls: (GoldBall | null)[][];
  steps: PinStep[];
  finalBalls: (GoldBall | null)[][];
  events: CollectionEvent[];
  totalWin: number;
  mini: number;
  minor: number;
  major: number;
  grand: number;
}

function cloneBalls(balls: (GoldBall | null)[][]): (GoldBall | null)[][] {
  return balls.map((reel) => reel.map((ball) => (ball ? { ...ball } : null)));
}

function filledCount(balls: (GoldBall | null)[][]): number {
  let n = 0;
  for (const reel of balls) for (const ball of reel) if (ball) n++;
  return n;
}

/**
 * Pinseeker Lock.
 * Gold balls already on the screen stay put. Every empty tee gets an
 * independent chance to catch a new ball. The respin counter starts at 3
 * and snaps back to 3 whenever at least one new ball locks. Filling all
 * 15 tees awards the GRAND and ends the feature.
 */
export function playPinseeker(
  rng: RNG,
  starting: (GoldBall | null)[][],
  bet: number,
  meters: JackpotMeters,
  table: readonly PrizeTier[],
  coinChance: number,
  recordSteps = true,
): PinseekerResult {
  const locked = cloneBalls(starting);
  const reels = locked.length;
  const rows = locked[0]?.length ?? ROWS;
  const steps: PinStep[] = [];
  let respins = filledCount(locked) >= reels * rows ? 0 : PINSEEKER_RESPINS;

  while (respins > 0) {
    respins -= 1;
    const landed: PinStep["landed"] = [];
    for (let reel = 0; reel < reels; reel++) {
      for (let row = 0; row < rows; row++) {
        if (locked[reel]![row]) continue;
        if (rng.next() < coinChance) {
          const ball = ballFromTier(weightedTier(rng, table), bet);
          locked[reel]![row] = ball;
          landed.push({ reel, row, ball: { ...ball } });
        }
      }
    }
    if (landed.length > 0) respins = PINSEEKER_RESPINS;
    const filled = filledCount(locked);
    if (filled >= reels * rows) respins = 0;
    if (recordSteps) {
      steps.push({
        landed: landed.map((entry) => ({ ...entry, ball: { ...entry.ball } })),
        respinsRemaining: respins,
        filled,
      });
    }
    if (filled >= reels * rows) break;
  }

  const events: CollectionEvent[] = [];
  let totalWin = 0;
  let mini = 0;
  let minor = 0;
  let major = 0;
  let grand = 0;
  for (let reel = 0; reel < reels; reel++) {
    for (let row = 0; row < rows; row++) {
      const ball = locked[reel]![row];
      if (!ball) continue;
      let credits = ball.credits;
      if (ball.kind === "major") {
        credits = takeMajor(bet, meters);
        major++;
      } else if (ball.kind === "mini") mini++;
      else if (ball.kind === "minor") minor++;
      totalWin += credits;
      events.push({
        reel,
        row,
        kind: ball.kind,
        credits,
        majorPool: meters.majorExtra[betKey(bet)] ?? 0,
        grandPool: meters.grandExtra[betKey(bet)] ?? 0,
      });
    }
  }
  if (filledCount(locked) >= reels * rows) {
    const credits = takeGrand(bet, meters);
    grand = 1;
    totalWin += credits;
    events.push({
      reel: -1,
      row: -1,
      kind: "grand",
      credits,
      majorPool: meters.majorExtra[betKey(bet)] ?? 0,
      grandPool: meters.grandExtra[betKey(bet)] ?? 0,
    });
  }

  return {
    startBalls: cloneBalls(starting),
    steps,
    finalBalls: cloneBalls(locked),
    events,
    totalWin,
    mini,
    minor,
    major,
    grand,
  };
}

export interface SpinScript {
  stops: number[];
  symbols: SymbolId[][];
  balls: (GoldBall | null)[][];
  wins: WayWin[];
  lineWin: number;
  scatterCount: number;
  scatterPay: number;
  freeSpinsAwarded: number;
  coinCount: number;
  pin: PinseekerResult | null;
}

export interface RoundResult {
  bet: number;
  totalWin: number;
  baseLine: number;
  baseScatter: number;
  basePin: number;
  freeLine: number;
  freeScatter: number;
  freePin: number;
  pinTriggers: number;
  freeTrigger: boolean;
  freeSpinsPlayed: number;
  retriggerSpins: number;
  capped: boolean;
  mini: number;
  minor: number;
  major: number;
  grand: number;
  paid: SpinScript;
  freeScripts: SpinScript[];
}

function spinOnce(
  rng: RNG,
  strips: SymbolId[][],
  bet: number,
  meters: JackpotMeters,
  multiplier: number,
  table: readonly PrizeTier[],
  inFreeGames: boolean,
  coinChance: number,
  recordSteps: boolean,
): SpinScript {
  const stops = strips.map((strip) => int(rng, strip.length));
  const symbols = gridFromStops(strips, stops);
  const balls = assignBalls(symbols, rng, table, bet);
  const wins = evaluateWays(symbols, bet, multiplier);
  const lineWin = lineWinTotal(wins);
  const scatterCount = countSymbol(symbols, "SCATTER");
  const scatterPay = scatterPayout(scatterCount, bet);
  const awarded = freeSpinsAwarded(scatterCount, inFreeGames);
  const coinCount = countSymbol(symbols, "COIN");
  let pin: PinseekerResult | null = null;
  if (coinCount >= PINSEEKER_TRIGGER) {
    pin = playPinseeker(rng, balls, bet, meters, table, coinChance, recordSteps);
  }
  return {
    stops,
    symbols,
    balls,
    wins,
    lineWin,
    scatterCount,
    scatterPay,
    freeSpinsAwarded: awarded,
    coinCount,
    pin,
  };
}

function tallyPin(script: SpinScript, bucket: { mini: number; minor: number; major: number; grand: number }): number {
  if (!script.pin) return 0;
  bucket.mini += script.pin.mini;
  bucket.minor += script.pin.minor;
  bucket.major += script.pin.major;
  bucket.grand += script.pin.grand;
  return script.pin.totalWin;
}

/**
 * One paid spin plus every feature it awards.
 * `meters` is mutated: the contribution lands first, then any jackpots paid
 * during Pinseeker Lock reset that bet level's pool.
 */
export function playRound(
  rng: RNG,
  bet: number,
  meters: JackpotMeters,
  recordSteps = true,
): RoundResult {
  if (!BET_LADDER.includes(bet as (typeof BET_LADDER)[number]) && bet <= 0) {
    throw new Error(`Bet must be positive (got ${bet})`);
  }
  contribute(bet, meters);
  const hits = { mini: 0, minor: 0, major: 0, grand: 0 };
  const paid = spinOnce(
    rng,
    BASE_STRIPS,
    bet,
    meters,
    1,
    BASE_PRIZES,
    false,
    PINSEEKER_COIN_CHANCE,
    recordSteps,
  );
  const baseLine = paid.lineWin;
  const baseScatter = paid.scatterPay;
  const basePin = tallyPin(paid, hits);
  let freeLeft = paid.freeSpinsAwarded;
  let freeSpinsPlayed = 0;
  let retriggerSpins = 0;
  let freeLine = 0;
  let freeScatter = 0;
  let freePin = 0;
  let capped = false;
  const freeScripts: SpinScript[] = [];
  while (freeLeft > 0) {
    if (freeSpinsPlayed >= MAX_FREE_SPINS) {
      capped = true;
      break;
    }
    freeLeft -= 1;
    freeSpinsPlayed += 1;
    const freeSpin = spinOnce(
      rng,
      FREE_STRIPS,
      bet,
      meters,
      FREE_GAME_MULTIPLIER,
      FREE_PRIZES,
      true,
      PINSEEKER_COIN_CHANCE_FREE,
      recordSteps,
    );
    freeScripts.push(freeSpin);
    freeLine += freeSpin.lineWin;
    freeScatter += freeSpin.scatterPay;
    freePin += tallyPin(freeSpin, hits);
    if (freeSpin.freeSpinsAwarded > 0) {
      retriggerSpins += freeSpin.freeSpinsAwarded;
      freeLeft += freeSpin.freeSpinsAwarded;
    }
  }
  const totalWin = baseLine + baseScatter + basePin + freeLine + freeScatter + freePin;
  return {
    bet,
    totalWin,
    baseLine,
    baseScatter,
    basePin,
    freeLine,
    freeScatter,
    freePin,
    pinTriggers: (paid.pin ? 1 : 0) + freeScripts.filter((s) => s.pin).length,
    freeTrigger: paid.freeSpinsAwarded > 0,
    freeSpinsPlayed,
    retriggerSpins,
    capped,
    mini: hits.mini,
    minor: hits.minor,
    major: hits.major,
    grand: hits.grand,
    paid,
    freeScripts,
  };
}

/** Credit value shown on a ball during a spin (major shows as a name, not a number). */
export function ballCreditLabel(ball: GoldBall): string {
  if (ball.kind === "mini") return "MINI";
  if (ball.kind === "minor") return "MINOR";
  if (ball.kind === "major") return "MAJOR";
  return String(ball.credits);
}

export function wayPayout(symbol: SymbolId, oak: 3 | 4 | 5, bet: number, ways = 1, multiplier = 1): number {
  const coins = PAYTABLE[symbol][oak - 3];
  return Math.round((coins * ways * bet * multiplier) / WAYS);
}

export function emptyGrid(): SymbolId[][] {
  return Array.from({ length: 5 }, () => Array.from({ length: 3 }, () => "T10" as SymbolId));
}

export { emptyBalls };
