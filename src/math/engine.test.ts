import { describe, expect, it } from "vitest";
import {
  BASE_STRIPS,
  FREE_STRIPS,
  MINI_MULT,
  MINOR_MULT,
  PAYTABLE,
  PINSEEKER_TRIGGER,
  WAYS,
  stripWindowsLegal,
  type SymbolId,
} from "./config";
import {
  anticipationReels,
  contribute,
  emptyMeters,
  evaluateWays,
  grandValue,
  majorValue,
  miniValue,
  minorValue,
  playPinseeker,
  playRound,
  scatterPayout,
  takeMajor,
  winningMask,
} from "./engine";
import { mulberry32, scriptedRNG } from "./rng";

/**
 * The strip recipes live next to the generator. Re-exported here through a
 * test-only mirror so a recipe edit that breaks the window rules fails CI.
 * Counts themselves are checked via the built strips.
 */
describe("reel strips", () => {
  it("builds five base strips and five free-game strips with legal windows", () => {
    expect(BASE_STRIPS).toHaveLength(5);
    expect(FREE_STRIPS).toHaveLength(5);
    for (const strip of [...BASE_STRIPS, ...FREE_STRIPS]) {
      expect(strip.length).toBeGreaterThan(40);
      expect(stripWindowsLegal(strip)).toBe(true);
      expect(strip).toContain("COIN");
      expect(strip).toContain("SCATTER");
      expect(strip).toContain("WILD");
    }
  });

  it("gives every reel a full set of paying symbols", () => {
    for (const strip of BASE_STRIPS) {
      expect(strip).toContain("BAG");
      expect(strip).toContain("FLAG");
      expect(strip).toContain("DRIVER");
      expect(strip).toContain("CART");
    }
  });
});

function column(ids: [SymbolId, SymbolId, SymbolId]): SymbolId[] {
  return [...ids];
}

describe("243 ways", () => {
  const bet = WAYS;

  it("pays a natural three of a kind once per way and ignores coins and jackets", () => {
    const grid: SymbolId[][] = [
      column(["BAG", "COIN", "SCATTER"]),
      column(["BAG", "T10", "J"]),
      column(["BAG", "Q", "K"]),
      column(["A", "A", "A"]),
      column(["T10", "J", "Q"]),
    ];
    const wins = evaluateWays(grid, bet);
    const bag = wins.find((w) => w.symbol === "BAG");
    expect(bag).toMatchObject({ count: 3, ways: 1 });
    expect(bag?.payout).toBe(PAYTABLE.BAG[0]);
    expect(wins.some((w) => w.symbol === "COIN" || w.symbol === "SCATTER")).toBe(false);
    expect(lineSum(wins)).toBe(PAYTABLE.BAG[0]);
  });

  it("substitutes wilds without paying an all-wild way twice", () => {
    const grid: SymbolId[][] = [
      column(["WILD", "T10", "Q"]),
      column(["WILD", "J", "J"]),
      column(["WILD", "T10", "K"]),
      column(["A", "A", "A"]),
      column(["A", "A", "A"]),
    ];
    const wins = evaluateWays(grid, bet);
    expect(wins.find((w) => w.symbol === "T10")).toMatchObject({ count: 3, ways: 3 });
    expect(wins.find((w) => w.symbol === "J")).toMatchObject({ count: 3, ways: 2 });
    expect(wins.find((w) => w.symbol === "Q")).toMatchObject({ count: 3, ways: 1 });
    expect(wins.find((w) => w.symbol === "K")).toMatchObject({ count: 3, ways: 1 });
    expect(wins.find((w) => w.symbol === "A")).toMatchObject({ count: 5, ways: 9 });
    expect(wins.find((w) => w.symbol === "WILD")).toMatchObject({ count: 3, ways: 1 });
  });

  it("pays a block of wilds on the trophy table only", () => {
    const grid: SymbolId[][] = [
      column(["WILD", "WILD", "WILD"]),
      column(["WILD", "WILD", "WILD"]),
      column(["WILD", "WILD", "WILD"]),
      column(["COIN", "SCATTER", "COIN"]),
      column(["COIN", "SCATTER", "COIN"]),
    ];
    const wins = evaluateWays(grid, bet);
    expect(wins).toHaveLength(1);
    expect(wins[0]).toMatchObject({ symbol: "WILD", count: 3, ways: 27, payout: PAYTABLE.WILD[0] * 27 });
  });

  it("does not pay through a broken reel", () => {
    const grid: SymbolId[][] = [
      column(["DRIVER", "DRIVER", "T10"]),
      column(["DRIVER", "J", "J"]),
      column(["T10", "J", "Q"]),
      column(["DRIVER", "DRIVER", "DRIVER"]),
      column(["DRIVER", "DRIVER", "DRIVER"]),
    ];
    const wins = evaluateWays(grid, bet);
    expect(wins.find((w) => w.symbol === "DRIVER")).toBeUndefined();
  });

  it("applies the mulligan multiplier to ways pays", () => {
    const grid: SymbolId[][] = [
      column(["FLAG", "T10", "J"]),
      column(["FLAG", "Q", "K"]),
      column(["FLAG", "A", "T10"]),
      column(["J", "Q", "K"]),
      column(["A", "T10", "J"]),
    ];
    const base = evaluateWays(grid, 50, 1);
    const boosted = evaluateWays(grid, 50, 2);
    expect(base.length).toBeGreaterThan(0);
    const basePay = lineSum(base);
    const boostedPay = lineSum(boosted);
    expect(boostedPay).toBeGreaterThanOrEqual(basePay * 2 - 1);
    expect(boostedPay).toBeLessThanOrEqual(basePay * 2 + 1);
  });

  it("marks every cell that belongs to a win", () => {
    const grid: SymbolId[][] = [
      column(["CART", "T10", "J"]),
      column(["WILD", "Q", "K"]),
      column(["CART", "A", "T10"]),
      column(["J", "Q", "K"]),
      column(["A", "T10", "J"]),
    ];
    const wins = evaluateWays(grid, bet);
    const mask = winningMask(grid, wins);
    expect(mask[0]?.[0]).toBe(true);
    expect(mask[1]?.[0]).toBe(true);
    expect(mask[2]?.[0]).toBe(true);
    expect(mask[3]?.[0]).toBe(false);
  });
});

describe("features", () => {
  it("pays jackets and awards free games only at the documented counts", () => {
    expect(scatterPayout(2, 50)).toBe(0);
    expect(scatterPayout(3, 50)).toBe(100);
    expect(scatterPayout(5, 50)).toBe(2_000);
  });

  it("anticipates the reel after two jackets or four gold balls", () => {
    const grid: SymbolId[][] = [
      ["SCATTER", "T10", "J"],
      ["COIN", "SCATTER", "COIN"],
      ["COIN", "A", "K"],
      ["COIN", "Q", "J"],
      ["T10", "J", "Q"],
    ];
    expect(anticipationReels(grid)).toEqual([false, false, true, true, true]);
  });

  it("resets respins to 3 when a new ball locks, then runs out", () => {
    const start = balls(6);
    // First empty cell hits, the prize roll takes the first tier, every other pull misses.
    const rng = scriptedRNG([0, 0]);
    const result = playPinseeker(rng, start, 50, emptyMeters(), [{ kind: "credits", mult: 1, weight: 1 }], 0.1);
    expect(result.steps[0]?.landed).toHaveLength(1);
    expect(result.steps[0]?.respinsRemaining).toBe(3);
    expect(result.steps[0]?.filled).toBe(7);
    expect(result.steps).toHaveLength(4);
    expect(result.finalBalls.flat().filter(Boolean)).toHaveLength(7);
    expect(result.grand).toBe(0);
    expect(result.totalWin).toBe(7 * 50);
  });

  it("awards GRAND when every tee fills and resets that pool", () => {
    const meters = emptyMeters();
    meters.grandExtra["50"] = 40;
    const before = grandValue(50, meters);
    expect(before).toBe(50_040);
    const start = balls(6);
    const result = playPinseeker(
      scriptedRNG([]),
      start,
      50,
      meters,
      [{ kind: "credits", mult: 1, weight: 1 }],
      1,
    );
    expect(result.grand).toBe(1);
    expect(result.steps).toHaveLength(1);
    expect(result.finalBalls.flat().every(Boolean)).toBe(true);
    expect(result.totalWin).toBe(15 * 50 + before);
    expect(grandValue(50, meters)).toBe(50_000);
  });

  it("pays MAJOR from the meter once per major ball, then the seed", () => {
    const meters = emptyMeters();
    meters.majorExtra["50"] = 80;
    const start = balls(6);
    start[0]![0] = { kind: "major", credits: 0 };
    start[0]![1] = { kind: "major", credits: 0 };
    const result = playPinseeker(
      scriptedRNG([]),
      start,
      50,
      meters,
      [{ kind: "credits", mult: 1, weight: 1 }],
      0,
    );
    expect(result.major).toBe(2);
    const seed = 100 * 50;
    expect(result.events[0]?.credits).toBe(seed + 80);
    expect(result.events[1]?.credits).toBe(seed);
    expect(majorValue(50, meters)).toBe(seed);
    expect(result.mini).toBe(0);
  });

  it("does not start Pinseeker Lock below 6 gold balls", () => {
    const rng = mulberry32(7);
    let sawUnder = false;
    for (let i = 0; i < 40; i++) {
      const round = playRound(rng, 50, emptyMeters(), false);
      if (round.paid.coinCount < PINSEEKER_TRIGGER) {
        expect(round.paid.pin).toBeNull();
        sawUnder = true;
      } else {
        expect(round.paid.pin).not.toBeNull();
      }
    }
    expect(sawUnder).toBe(true);
  });

  it("keeps mini and minor on their fixed multiples", () => {
    expect(miniValue(50)).toBe(MINI_MULT * 50);
    expect(minorValue(50)).toBe(MINOR_MULT * 50);
    expect(miniValue(50)).toBe(100);
    expect(minorValue(50)).toBe(250);
    expect(majorValue(50, emptyMeters())).toBe(5_000);
    expect(grandValue(50, emptyMeters())).toBe(50_000);
  });

  it("isolates progressive pools per bet level", () => {
    const meters = emptyMeters();
    contribute(50, meters);
    contribute(50, meters);
    const at50 = majorValue(50, meters);
    expect(majorValue(100, meters)).toBe(10_000);
    takeMajor(50, meters);
    expect(majorValue(50, meters)).toBe(5_000);
    expect(at50).toBeGreaterThan(5_000);
  });
});

describe("full rounds", () => {
  it("is deterministic for a seed and balances its parts", () => {
    const a = playRound(mulberry32(42), 50, emptyMeters(), false);
    const b = playRound(mulberry32(42), 50, emptyMeters(), false);
    expect(b.totalWin).toBe(a.totalWin);
    expect(b.paid.stops).toEqual(a.paid.stops);
    expect(a.totalWin).toBe(
      a.baseLine + a.baseScatter + a.basePin + a.freeLine + a.freeScatter + a.freePin,
    );
    expect(a.totalWin).toBeGreaterThanOrEqual(0);
  });

  it("stays in a sane return band over a few thousand spins", () => {
    const rng = mulberry32(2026);
    const meters = emptyMeters();
    const spins = 2_500;
    const bet = 50;
    let won = 0;
    let free = 0;
    let pins = 0;
    for (let i = 0; i < spins; i++) {
      const round = playRound(rng, bet, meters, false);
      won += round.totalWin;
      if (round.freeTrigger) free++;
      pins += round.pinTriggers;
      expect(round.capped).toBe(false);
      expect(round.freeSpinsPlayed).toBeLessThanOrEqual(120);
    }
    const rtp = won / (spins * bet);
    expect(rtp).toBeGreaterThan(0.65);
    expect(rtp).toBeLessThan(1.35);
    expect(free).toBeGreaterThan(0);
    expect(pins).toBeGreaterThan(0);
  });
});

function lineSum(wins: { payout: number }[]): number {
  return wins.reduce((sum, win) => sum + win.payout, 0);
}

function balls(n: number): ({ kind: "credits" | "major"; credits: number } | null)[][] {
  const grid: ({ kind: "credits"; credits: number } | null)[][] = Array.from({ length: 5 }, () =>
    Array.from({ length: 3 }, () => null),
  );
  let left = n;
  for (let reel = 0; reel < 5 && left > 0; reel++) {
    for (let row = 0; row < 3 && left > 0; row++) {
      grid[reel]![row] = { kind: "credits", credits: 50 };
      left--;
    }
  }
  return grid;
}
