import { Sfx } from "../audio";
import { credits } from "../format";
import {
  BET_LADDER,
  DEFAULT_BET,
  FREE_GAME_MULTIPLIER,
  FREE_SPINS,
  FREE_STRIPS,
  GRAND_SEED_MULT,
  MAJOR_SEED_MULT,
  MINI_MULT,
  MINOR_MULT,
  PAYING_SYMBOLS,
  PINSEEKER_RESPINS,
  PINSEEKER_TRIGGER,
  REFILL_AMOUNT,
  RETRIGGER_SPINS,
  SCATTER_PAY,
  SYMBOL_NAME,
  WAYS,
  BASE_STRIPS,
  type SymbolId,
} from "../math/config";
import {
  anticipationReels,
  cloneMeters,
  coinMask,
  contribute,
  grandValue,
  majorValue,
  miniValue,
  minorValue,
  playRound,
  scatterMask,
  wayPayout,
  winningMask,
  type GoldBall,
  type JackpotMeters,
  type PinseekerResult,
  type SpinScript,
  type WayWin,
} from "../math/engine";
import { randomRNG } from "../math/rng";
import { loadSave, writeSave, type SaveData, type Stats } from "../save";
import { CellView, ReelEngine } from "./reels";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  color: string;
}

type Phase = "idle" | "reels" | "banner" | "count" | "pin" | "pin-collect";

const TIERS = [
  { at: 200, kicker: "Perfect drive", title: "Hole In One", ms: 3200 },
  { at: 100, kicker: "Rare bird", title: "Albatross", ms: 2600 },
  { at: 50, kicker: "Long putt", title: "Eagle", ms: 2200 },
  { at: 25, kicker: "Under par", title: "Birdie", ms: 1800 },
  { at: 15, kicker: "On the green", title: "Nice Shot", ms: 1400 },
] as const;

export class Game {
  private sfx = new Sfx();
  private reels: ReelEngine;
  private fx: HTMLCanvasElement;
  private fxCtx: CanvasRenderingContext2D;
  private rng = randomRNG();
  private save: SaveData;
  private creditsShown = 0;
  private winShown = 0;
  private shownMeters: JackpotMeters;
  private busy = false;
  private auto = false;
  private turbo = false;
  private inFree = false;
  private freeLeft = 0;
  private respinsLeft = 0;
  private phase: Phase = "idle";
  private dumpRest = false;
  private persist = true;
  private waiters: Array<() => void> = [];
  private particles: Particle[] = [];
  private toastTimer = 0;

  constructor() {
    const canvas = document.querySelector<HTMLCanvasElement>("#reels");
    const fx = document.querySelector<HTMLCanvasElement>("#fx");
    if (!canvas || !fx) throw new Error("Cabinet markup is missing");
    const fxCtx = fx.getContext("2d");
    if (!fxCtx) throw new Error("Effects canvas is not available");
    this.fx = fx;
    this.fxCtx = fxCtx;
    this.reels = new ReelEngine(canvas);
    this.save = loadSave();
    if (!BET_LADDER.includes(this.save.bet as (typeof BET_LADDER)[number])) this.save.bet = DEFAULT_BET;
    this.creditsShown = this.save.credits;
    this.shownMeters = cloneMeters(this.save.meters);
    this.sfx.setMuted(this.save.muted);
    this.bind();
    this.reels.start();
    this.reels.setGrid(showcase());
    this.renderChrome();
    this.resize();
    requestAnimationFrame(() => this.fxLoop());
    const shot = new URLSearchParams(location.search).get("shot");
    if (shot) this.applyShot(shot);
  }

  resize(): void {
    this.reels.resize();
    const rect = this.fx.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.fx.width = Math.max(1, Math.floor(rect.width * dpr));
    this.fx.height = Math.max(1, Math.floor(rect.height * dpr));
    this.fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private get bet(): number {
    return this.save.bet;
  }

  private bind(): void {
    const click = (id: string, fn: () => void) => {
      document.getElementById(id)?.addEventListener("click", () => {
        void this.sfx.unlock();
        fn();
      });
    };
    click("btn-spin", () => this.onSpin());
    click("btn-auto", () => this.onAuto());
    click("btn-turbo", () => this.onTurbo());
    click("btn-menu", () => this.openMenu());
    click("btn-credits", () => this.openStats());
    click("bet-minus", () => this.changeBet(-1));
    click("bet-plus", () => this.changeBet(1));
    click("modal-close", () => this.closeModal());
    click("banner", () => this.release());
    document.querySelector("#frame")?.addEventListener("pointerdown", () => {
      void this.sfx.unlock();
      this.onSpin();
    });
    document.getElementById("modal")?.addEventListener("click", (event) => {
      if (event.target === event.currentTarget) this.closeModal();
    });
    window.addEventListener("keydown", (event) => {
      if (event.repeat) return;
      if (event.key === "Escape") {
        this.closeModal();
        this.auto = false;
        this.renderButtons();
        return;
      }
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        void this.sfx.unlock();
        this.onSpin();
      } else if (event.key.toLowerCase() === "t") this.onTurbo();
      else if (event.key.toLowerCase() === "m") this.openMenu();
    });
    window.addEventListener("resize", () => this.resize());
  }

  private onSpin(): void {
    if (!this.modalHidden()) {
      this.closeModal();
      return;
    }
    if (this.busy) {
      this.reels.skip();
      if (this.phase === "pin-collect") this.dumpRest = true;
      this.release();
      return;
    }
    void this.playPaidRound();
  }

  private onAuto(): void {
    this.sfx.click();
    if (this.busy) {
      this.auto = false;
      this.renderButtons();
      return;
    }
    this.auto = !this.auto;
    this.renderButtons();
    if (this.auto) void this.autoLoop();
  }

  private onTurbo(): void {
    this.turbo = !this.turbo;
    this.sfx.click();
    this.renderButtons();
  }

  private changeBet(dir: number): void {
    if (this.busy) return;
    const index = BET_LADDER.indexOf(this.bet as (typeof BET_LADDER)[number]);
    const next = BET_LADDER[index + dir];
    if (!next) return;
    this.save.bet = next;
    this.sfx.click();
    this.shownMeters = cloneMeters(this.save.meters);
    this.renderChrome();
    this.persistSave();
  }

  private async autoLoop(): Promise<void> {
    while (this.auto) {
      if (this.save.credits < this.bet) {
        this.auto = false;
        this.toast("Not enough play credits — refill from the menu.");
        this.renderButtons();
        break;
      }
      await this.playPaidRound();
      if (!this.auto) break;
      await this.wait(this.turbo ? 240 : 480);
    }
  }

  private async playPaidRound(): Promise<void> {
    if (this.busy) return;
    if (this.save.credits < this.bet) {
      this.toast("Not enough play credits.");
      this.openMenu();
      return;
    }
    this.busy = true;
    this.renderButtons();
    const bankroll = this.save.credits;
    const before = cloneMeters(this.save.meters);
    const after = cloneMeters(this.save.meters);
    const round = playRound(this.rng, this.bet, after);
    this.save.credits = Math.min(999_999_999, bankroll - this.bet + round.totalWin);
    this.save.meters = after;
    this.noteStats(round.totalWin, round);
    this.persistSave();

    this.creditsShown = bankroll - this.bet;
    this.winShown = 0;
    this.shownMeters = cloneMeters(before);
    contribute(this.bet, this.shownMeters);
    this.renderChrome();

    try {
      await this.presentSpin(round.paid, false);
      if (round.freeScripts.length) {
        this.inFree = true;
        this.reels.setMode("free");
        document.getElementById("frame")?.classList.add("is-free");
        let left = round.paid.freeSpinsAwarded;
        for (const script of round.freeScripts) {
          this.freeLeft = left;
          this.renderHud();
          await this.presentSpin(script, true);
          left = left - 1 + script.freeSpinsAwarded;
          this.freeLeft = left;
          this.renderHud();
        }
        this.inFree = false;
        this.freeLeft = 0;
        this.reels.setMode("base");
        document.getElementById("frame")?.classList.remove("is-free");
        this.renderHud();
        const featureWin = round.freeLine + round.freeScatter + round.freePin;
        await this.showBanner({
          kicker: "Feature complete",
          title: "Free Games",
          sub: `${credits(featureWin)} won with the Mulligan 2×`,
          ms: this.turbo ? 700 : 1500,
        });
      }
      const tier = winTier(round.totalWin / this.bet);
      if (tier && round.grand === 0) {
        this.burst();
        this.sfx.win(round.totalWin / this.bet);
        await this.showBanner({
          kicker: tier.kicker,
          title: tier.title,
          sub: `${credits(round.totalWin)} play credits`,
          ms: this.turbo ? 800 : tier.ms,
        });
      }
    } finally {
      this.creditsShown = this.save.credits;
      this.winShown = round.totalWin;
      this.shownMeters = cloneMeters(this.save.meters);
      this.renderChrome();
      this.busy = false;
      this.phase = "idle";
      this.renderButtons();
      this.renderHud();
    }
  }

  private noteStats(
    total: number,
    round: {
      freeTrigger: boolean;
      pinTriggers: number;
      mini: number;
      minor: number;
      major: number;
      grand: number;
    },
  ): void {
    const stats: Stats = this.save.stats;
    stats.spins += 1;
    stats.wagered += this.bet;
    stats.won += total;
    stats.biggestWin = Math.max(stats.biggestWin, total);
    if (round.freeTrigger) stats.freeGames += 1;
    stats.pinseekers += round.pinTriggers;
    stats.mini += round.mini;
    stats.minor += round.minor;
    stats.major += round.major;
    stats.grand += round.grand;
  }

  private async presentSpin(spin: SpinScript, inFree: boolean): Promise<void> {
    this.phase = "reels";
    this.dumpRest = false;
    const anticipate = anticipationReels(spin.symbols);
    await this.reels.spinTo({
      strips: inFree ? FREE_STRIPS : BASE_STRIPS,
      stops: spin.stops,
      grid: toCells(spin),
      anticipate,
      turbo: this.turbo,
      onReelStop: (index) => this.sfx.reelStop(index),
      onAnticipate: () => this.sfx.anticipate(),
    });
    const spinPay = spin.lineWin + spin.scatterPay;
    if (spinPay > 0 || spin.pin || spin.freeSpinsAwarded > 0) {
      const mask = winningMask(spin.symbols, spin.wins);
      if (spin.scatterPay > 0 || spin.freeSpinsAwarded > 0) orMask(mask, scatterMask(spin.symbols));
      if (spin.pin) orMask(mask, coinMask(spin.symbols));
      this.reels.setHighlight(mask);
      const best = bestWin(spin.wins);
      if (best) this.callout(best, inFree);
      if (spin.freeSpinsAwarded >= 3 && !inFree) this.sfx.freeGames();
      else if (spinPay > 0) this.sfx.win(spinPay / this.bet);
    }
    if (spinPay > 0) {
      this.phase = "count";
      await this.countUp(spinPay);
      if (!this.turbo) await this.wait(420);
    }
    this.reels.setHighlight(null);
    this.hideCallout();
    if (spin.pin) await this.presentPin(spin);
    if (!inFree && spin.freeSpinsAwarded > 0) {
      this.sfx.freeGames();
      await this.showBanner({
        kicker: `${spin.scatterCount} green jackets`,
        title: "Green Jacket",
        sub: `${spin.freeSpinsAwarded} free games · Mulligan ${FREE_GAME_MULTIPLIER}× on every line`,
        ms: this.turbo ? 800 : 1700,
      });
    } else if (inFree && spin.freeSpinsAwarded > 0) {
      this.sfx.freeGames();
      await this.showBanner({
        kicker: "Another jacket",
        title: `+${spin.freeSpinsAwarded} Games`,
        sub: "Retrigger",
        ms: this.turbo ? 600 : 1200,
      });
    }
    this.phase = "reels";
  }

  private async presentPin(spin: SpinScript): Promise<void> {
    const pin = spin.pin;
    if (!pin) return;
    this.phase = "pin";
    this.reels.shake();
    await this.showBanner({
      kicker: `${spin.coinCount} gold balls`,
      title: "Pinseeker Lock",
      sub: `${PINSEEKER_RESPINS} respins · a new ball resets the count`,
      ms: this.turbo ? 700 : 1500,
    });
    this.reels.showLock(pin.startBalls);
    let current = pin.startBalls.map((reel) => reel.map((ball) => (ball ? { ...ball } : null)));
    this.respinsLeft = PINSEEKER_RESPINS;
    this.renderHud();
    for (const step of pin.steps) {
      this.phase = "pin";
      this.sfx.spin();
      const next = applyLandings(current, step.landed);
      await this.reels.respinEmpty(next, this.turbo);
      current = next;
      if (step.landed.length) this.sfx.coin();
      this.respinsLeft = step.respinsRemaining;
      this.renderHud();
      await this.wait(this.turbo ? 90 : 240);
    }
    this.phase = "pin-collect";
    this.dumpRest = false;
    for (let i = 0; i < pin.events.length; i++) {
      if (this.dumpRest) {
        const rest = pin.events.slice(i).reduce((sum, event) => sum + event.credits, 0);
        await this.countUp(rest, 120);
        break;
      }
      const event = pin.events[i]!;
      if (event.kind === "grand" || event.kind === "major") {
        this.burst();
        this.sfx.jackpot();
        await this.showBanner({
          kicker: event.kind === "grand" ? "All 15 tees filled" : "Gold ball",
          title: event.kind === "grand" ? "Grand" : "Major",
          sub: `${credits(event.credits)} play credits`,
          ms: this.turbo ? 900 : 2200,
        });
      } else if (event.kind === "mini" || event.kind === "minor") {
        this.sfx.coin();
      }
      const key = String(this.bet);
      this.shownMeters.majorExtra[key] = event.majorPool;
      this.shownMeters.grandExtra[key] = event.grandPool;
      this.renderJackpots();
      await this.countUp(event.credits, this.turbo ? 90 : event.kind === "credits" ? 160 : 420);
    }
    this.reels.setMode(this.inFree ? "free" : "base");
    this.reels.setGrid(toCells(spin));
    this.phase = "reels";
    this.renderHud();
  }

  private async countUp(amount: number, ms?: number): Promise<void> {
    if (amount <= 0) return;
    const duration = ms ?? Math.min(1800, this.turbo ? 220 : 320 + (amount / this.bet) * 40);
    const startWin = this.winShown;
    const startCredits = this.creditsShown;
    const t0 = performance.now();
    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        this.winShown = startWin + amount;
        this.creditsShown = startCredits + amount;
        this.renderNumbers();
        this.waiters = this.waiters.filter((fn) => fn !== finish);
        resolve();
      };
      this.waiters.push(finish);
      const frame = (now: number) => {
        if (settled) return;
        const t = Math.min(1, (now - t0) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        this.winShown = Math.round(startWin + amount * eased);
        this.creditsShown = Math.round(startCredits + amount * eased);
        this.renderNumbers();
        if (t < 1) requestAnimationFrame(frame);
        else finish();
      };
      requestAnimationFrame(frame);
    });
  }

  private wait(ms: number): Promise<void> {
    return new Promise((resolve) => {
      let timer = 0;
      const finish = () => {
        window.clearTimeout(timer);
        this.waiters = this.waiters.filter((fn) => fn !== finish);
        resolve();
      };
      timer = window.setTimeout(finish, ms);
      this.waiters.push(finish);
    });
  }

  private release(): void {
    const pending = this.waiters;
    this.waiters = [];
    pending.forEach((fn) => fn());
  }

  private async showBanner(opts: { kicker: string; title: string; sub: string; ms: number }): Promise<void> {
    this.phase = "banner";
    const root = document.getElementById("banner");
    const kicker = document.getElementById("banner-kicker");
    const title = document.getElementById("banner-title");
    const sub = document.getElementById("banner-sub");
    if (!root || !kicker || !title || !sub) return;
    kicker.textContent = opts.kicker;
    title.textContent = opts.title;
    sub.textContent = opts.sub;
    root.classList.remove("hidden");
    await this.wait(opts.ms);
    root.classList.add("hidden");
  }

  private renderChrome(): void {
    this.renderNumbers();
    this.renderJackpots();
    this.renderButtons();
    this.renderHud();
    const low = document.getElementById("btn-credits");
    low?.classList.toggle("is-low", this.save.credits < this.bet && !this.busy);
  }

  private renderNumbers(): void {
    setText("credits", credits(this.creditsShown));
    setText("bet", credits(this.bet));
    setText("win", credits(this.winShown));
  }

  private renderJackpots(): void {
    const meters = this.shownMeters;
    setText("jp-mini", credits(miniValue(this.bet)));
    setText("jp-minor", credits(minorValue(this.bet)));
    setText("jp-major", credits(majorValue(this.bet, meters)));
    setText("jp-grand", credits(grandValue(this.bet, meters)));
  }

  private renderButtons(): void {
    const spin = document.getElementById("btn-spin");
    const label = document.getElementById("spin-label");
    const auto = document.getElementById("btn-auto");
    const turbo = document.getElementById("btn-turbo");
    const stopping = this.busy || this.auto;
    spin?.classList.toggle("is-stop", stopping);
    if (label) label.textContent = stopping ? "Stop" : "Spin";
    spin?.setAttribute("aria-label", stopping ? "Stop" : "Spin");
    auto?.classList.toggle("is-on", this.auto);
    auto?.setAttribute("aria-pressed", String(this.auto));
    turbo?.classList.toggle("is-on", this.turbo);
    turbo?.setAttribute("aria-pressed", String(this.turbo));
    const locked = this.busy;
    (document.getElementById("bet-minus") as HTMLButtonElement | null)?.toggleAttribute("disabled", locked);
    (document.getElementById("bet-plus") as HTMLButtonElement | null)?.toggleAttribute("disabled", locked);
  }

  private renderHud(): void {
    const hud = document.getElementById("feature-hud");
    if (!hud) return;
    const locking = document.body.dataset.shot === "lock" || this.phase === "pin" || this.phase === "pin-collect";
    const freeing = this.inFree || document.body.dataset.shot === "free";
    hud.classList.toggle("hidden", !locking && !freeing);
    if (locking) {
      setText("hud-kicker", "Pinseeker");
      setText("hud-main", `${this.respinsLeft} respins`);
      setText("hud-note", "Balls lock");
      return;
    }
    if (freeing) {
      setText("hud-kicker", "Green Jacket");
      setText("hud-main", `${this.freeLeft} left`);
      setText("hud-note", `Mulligan ${FREE_GAME_MULTIPLIER}×`);
    }
  }

  private callout(win: WayWin, inFree: boolean): void {
    const el = document.getElementById("win-call");
    if (!el) return;
    const mult = inFree ? ` · ${FREE_GAME_MULTIPLIER}×` : "";
    el.textContent = `${SYMBOL_NAME[win.symbol]} ×${win.count} · ${win.ways} way${win.ways === 1 ? "" : "s"}${mult} · ${credits(win.payout)}`;
    el.classList.remove("hidden");
  }

  private hideCallout(): void {
    document.getElementById("win-call")?.classList.add("hidden");
  }

  private openMenu(): void {
    if (this.busy) return;
    this.sfx.click();
    const sound = this.save.muted ? "Sound off" : "Sound on";
    this.openSheet("Menu", `
      <p class="disclaimer"><strong>Play money only.</strong> Hole In One Riches does not accept wagers, payments, or award prizes. Credits live in this browser and can be refilled for free.</p>
      <div class="menu-list">
        <button type="button" id="go-help">How to play &amp; pays</button>
        <button type="button" id="go-stats">Stats</button>
        <button type="button" id="go-sound">${sound}</button>
        <button type="button" id="go-refill" class="refill">Refill ${credits(REFILL_AMOUNT)} credits</button>
      </div>
    `);
    document.getElementById("go-help")?.addEventListener("click", () => this.openHelp());
    document.getElementById("go-stats")?.addEventListener("click", () => this.openStats());
    document.getElementById("go-sound")?.addEventListener("click", () => {
      this.save.muted = !this.save.muted;
      this.sfx.setMuted(this.save.muted);
      this.persistSave();
      this.sfx.click();
      this.openMenu();
    });
    document.getElementById("go-refill")?.addEventListener("click", () => this.refill());
  }

  private openHelp(): void {
    const rows = PAYING_SYMBOLS.map((symbol) => {
      const pays = [3, 4, 5].map((oak) => credits(wayPayout(symbol, oak as 3 | 4 | 5, this.bet))).join("</td><td>");
      return `<tr><td>${SYMBOL_NAME[symbol]}</td><td>${pays}</td></tr>`;
    }).join("");
    this.openSheet("How to play", `
      <p class="disclaimer"><strong>Play money only.</strong> No real-money wagering, no payments, and no prizes. This is an original game made for Shane “Shank” Trahan — it is not affiliated with any casino brand or golf tournament.</p>
      <h3>243 ways</h3>
      <p>Five reels, three rows. Wins pay left to right on adjacent reels, on every row at once. Two symbols on reel one, one on reel two, and three on reel three is 2×1×3 = 6 ways. The trophy wild stands in for every paying symbol. Gold balls and green jackets do not make ways pays.</p>
      <p>Pays below are for <strong>one way</strong> at your bet of ${credits(this.bet)}. More ways multiply the prize.</p>
      <table><thead><tr><th>Symbol</th><th>3</th><th>4</th><th>5</th></tr></thead><tbody>${rows}</tbody></table>
      <h3>Green Jacket free games</h3>
      <p>The green jacket is the scatter. Land ${formatAwards(FREE_SPINS)} anywhere in the base game to start free games. During free games, every ways win is multiplied by ${FREE_GAME_MULTIPLIER} — the Mulligan — and the gold balls use a richer prize mix. Land ${formatAwards(RETRIGGER_SPINS)} jackets during the feature to add games. Jacket pays: 3 pay ${SCATTER_PAY[3]}× bet, 4 pay ${SCATTER_PAY[4]}×, 5 pay ${SCATTER_PAY[5]}×.</p>
      <h3>Pinseeker Lock</h3>
      <p>${PINSEEKER_TRIGGER} or more gold balls anywhere lock in place and start the feature. You get ${PINSEEKER_RESPINS} respins. Only empty tees spin. Every new ball locks and restores the counter to ${PINSEEKER_RESPINS}. When the counter runs out, every locked ball pays its credit value. Balls that show on an ordinary spin are a tease — they pay only inside Pinseeker Lock.</p>
      <h3>Jackpots</h3>
      <p>Mini pays ${MINI_MULT}× your bet (${credits(miniValue(this.bet))} right now). Minor pays ${MINOR_MULT}× (${credits(minorValue(this.bet))}). A ball can also carry Mini, Minor, or the Major. Major starts at ${MAJOR_SEED_MULT}× your bet and Minor's bigger sibling grows by a slice of each paid bet at that stake. Filling all 15 tees awards the Grand, which starts at ${GRAND_SEED_MULT}× bet. Each bet level keeps its own Major and Grand, so changing your bet does not sweep a pool you built at another stake. Current Major ${credits(majorValue(this.bet, this.save.meters))}. Current Grand ${credits(grandValue(this.bet, this.save.meters))}.</p>
      <h3>Controls</h3>
      <p>Spin, or press space. Stop skips the reels, the count-up, or a banner. Auto keeps playing until you press it again or credits run out. Turbo shortens the motion. The pin flag, tour bag, driver, and caddie cart are ordinary high pays. Refill credits any time from the menu.</p>
    `);
  }

  private openStats(): void {
    if (this.busy) return;
    const stats = this.save.stats;
    const back = stats.wagered > 0 ? `${((stats.won / stats.wagered) * 100).toFixed(1)}%` : "—";
    this.openSheet("Stats", `
      <p>These numbers are for this browser only. They are play-money records, not a balance you can cash out.</p>
      <table>
        <tr><td>Paid spins</td><td>${credits(stats.spins)}</td></tr>
        <tr><td>Wagered</td><td>${credits(stats.wagered)}</td></tr>
        <tr><td>Won</td><td>${credits(stats.won)}</td></tr>
        <tr><td>Play-money return</td><td>${back}</td></tr>
        <tr><td>Biggest win</td><td>${credits(stats.biggestWin)}</td></tr>
        <tr><td>Green Jacket features</td><td>${credits(stats.freeGames)}</td></tr>
        <tr><td>Pinseeker Locks</td><td>${credits(stats.pinseekers)}</td></tr>
        <tr><td>Mini balls</td><td>${credits(stats.mini)}</td></tr>
        <tr><td>Minor balls</td><td>${credits(stats.minor)}</td></tr>
        <tr><td>Majors</td><td>${credits(stats.major)}</td></tr>
        <tr><td>Grands</td><td>${credits(stats.grand)}</td></tr>
      </table>
      <div class="menu-list" style="margin-top:14px">
        <button type="button" id="go-refill">Refill ${credits(REFILL_AMOUNT)} credits</button>
      </div>
    `);
    document.getElementById("go-refill")?.addEventListener("click", () => this.refill());
  }

  private refill(): void {
    this.save.credits = Math.min(999_999_999, this.save.credits + REFILL_AMOUNT);
    this.creditsShown = this.save.credits;
    this.persistSave();
    this.renderChrome();
    this.sfx.coin();
    this.closeModal();
    this.toast(`Added ${credits(REFILL_AMOUNT)} play credits.`);
  }

  private openSheet(title: string, html: string): void {
    const modal = document.getElementById("modal");
    const heading = document.getElementById("modal-title");
    const body = document.getElementById("modal-body");
    if (!modal || !heading || !body) return;
    heading.textContent = title;
    body.innerHTML = html;
    modal.classList.remove("hidden");
  }

  private closeModal(): void {
    document.getElementById("modal")?.classList.add("hidden");
  }

  private modalHidden(): boolean {
    return document.getElementById("modal")?.classList.contains("hidden") ?? true;
  }

  private toast(message: string): void {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.remove("hidden");
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => el.classList.add("hidden"), 2800);
  }

  private persistSave(): void {
    if (!this.persist) return;
    writeSave(this.save);
  }

  private burst(): void {
    const rect = this.fx.getBoundingClientRect();
    for (let i = 0; i < 80; i++) {
      this.particles.push({
        x: rect.width * (0.2 + Math.random() * 0.6),
        y: rect.height * 0.35,
        vx: -3 + Math.random() * 6,
        vy: -6 - Math.random() * 4,
        r: 3 + Math.random() * 5,
        life: 1,
        color: Math.random() > 0.25 ? "#f0c14b" : "#fff6d8",
      });
    }
  }

  private fxLoop = (): void => {
    const ctx = this.fxCtx;
    const rect = this.fx.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.18;
      p.life -= 0.012;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    requestAnimationFrame(this.fxLoop);
  };

  private applyShot(shot: string): void {
    this.persist = false;
    this.save.bet = 50;
    this.save.credits = 25_000;
    this.save.meters = { majorExtra: {}, grandExtra: {} };
    this.creditsShown = 25_000;
    this.shownMeters = cloneMeters(this.save.meters);
    document.body.dataset.shot = shot;
    if (shot === "lock") {
      this.respinsLeft = 3;
      this.phase = "pin";
      this.reels.showLock(lockShowcase());
      this.renderChrome();
      return;
    }
    if (shot === "free") {
      this.inFree = true;
      this.freeLeft = 6;
      this.winShown = 2_400;
      document.getElementById("frame")?.classList.add("is-free");
      this.reels.setMode("free");
      const grid = freeShowcase();
      this.reels.setGrid(grid);
      this.reels.setHighlight(grid.map((reel) => reel.map((cell) => cell.symbol === "SCATTER")));
      this.renderChrome();
      return;
    }
    this.winShown = 1_250;
    this.reels.setGrid(showcase());
    this.renderChrome();
  }
}

function showcase(): CellView[][] {
  return [
    [ball("credits", 500), ball("credits", 200), card("Q")],
    [card("WILD"), card("DRIVER"), ball("credits", 75)],
    [card("FLAG"), card("CART"), card("SCATTER")],
    [card("BAG"), ball("credits", 100), ball("credits", 50)],
    [card("A"), card("K"), card("J")],
  ];
}

function freeShowcase(): CellView[][] {
  return [
    [card("SCATTER"), card("A"), card("Q")],
    [card("WILD"), card("BAG"), card("K")],
    [card("DRIVER"), card("SCATTER"), card("FLAG")],
    [ball("credits", 250), card("CART"), card("J")],
    [card("A"), card("SCATTER"), card("T10")],
  ];
}

function lockShowcase(): (GoldBall | null)[][] {
  return [
    [ball("credits", 500).ball, ball("credits", 100).ball, null],
    [ball("mini", 100).ball, null, ball("credits", 1000).ball],
    [null, ball("minor", 250).ball, null],
    [ball("credits", 200).ball, null, ball("credits", 75).ball],
    [null, ball("credits", 50).ball, null],
  ];
}

function ball(kind: GoldBall["kind"], value: number): CellView {
  return { symbol: "COIN", ball: { kind, credits: kind === "major" ? 0 : value } };
}

function card(symbol: SymbolId): CellView {
  return { symbol, ball: null };
}

function toCells(spin: SpinScript): CellView[][] {
  return spin.symbols.map((reel, reelIndex) =>
    reel.map((symbol, row) => ({
      symbol,
      ball: spin.balls[reelIndex]?.[row] ? { ...spin.balls[reelIndex]![row]! } : null,
    })),
  );
}

function applyLandings(
  current: (GoldBall | null)[][],
  landed: { reel: number; row: number; ball: GoldBall }[],
): (GoldBall | null)[][] {
  const next = current.map((reel) => reel.map((cell) => (cell ? { ...cell } : null)));
  for (const hit of landed) next[hit.reel]![hit.row] = { ...hit.ball };
  return next;
}

function orMask(target: boolean[][], extra: boolean[][]): void {
  target.forEach((reel, reelIndex) => {
    reel.forEach((on, row) => {
      reel[row] = on || (extra[reelIndex]?.[row] ?? false);
    });
  });
}

function bestWin(wins: WayWin[]): WayWin | null {
  return wins.reduce<WayWin | null>((best, win) => (!best || win.payout > best.payout ? win : best), null);
}

function winTier(mult: number): (typeof TIERS)[number] | null {
  return TIERS.find((tier) => mult >= tier.at) ?? null;
}

function formatAwards(table: Readonly<Record<number, number>>): string {
  return Object.entries(table)
    .map(([count, games]) => `${count} award ${games}`)
    .join(", ");
}

function setText(id: string, value: string): void {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}
