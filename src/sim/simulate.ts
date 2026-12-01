import { MAJOR_CONTRIB, GRAND_CONTRIB, PINSEEKER_TRIGGER } from "../math/config";
import { emptyMeters, playRound } from "../math/engine";
import { mulberry32 } from "../math/rng";

declare const process: {
  argv: string[];
  exitCode?: number;
};

/**
 * Monte Carlo for Hole In One Riches.
 *
 *   npm run sim
 *   npm run sim -- --spins=20000 --bet=50 --seed=1
 *
 * Reports the return actually paid to the player. Progressive extras still
 * sitting on the meters are listed separately; over a long run they are a
 * small slice of stake because the pools reset when MAJOR or GRAND hit.
 */

const args = process.argv.slice(2);
function flag(name: string, fallback: number): number {
  const hit = args.find((arg) => arg.startsWith(`--${name}=`));
  return hit ? Number(hit.split("=")[1]) : fallback;
}

const spins = flag("spins", 1_000_000);
const bet = flag("bet", 50);
const seed = flag("seed", 1);
const check = !args.includes("--no-check");

if (!Number.isFinite(spins) || spins <= 0) {
  throw new Error(`Bad --spins value`);
}
if (!Number.isFinite(bet) || bet <= 0) {
  throw new Error(`Bad --bet value`);
}

const rng = mulberry32(seed >>> 0);
const meters = emptyMeters();

let won = 0;
let baseLine = 0;
let baseScatter = 0;
let basePin = 0;
let freeLine = 0;
let freeScatter = 0;
let freePin = 0;
let anyWin = 0;
let baseLineHits = 0;
let freeTriggers = 0;
let pinTriggers = 0;
let paidPinTriggers = 0;
let freeSpins = 0;
let retriggerSpins = 0;
let capped = 0;
let mini = 0;
let minor = 0;
let major = 0;
let grand = 0;
let maxWin = 0;
const startCoins = new Map<number, number>();

const started = Date.now();
const step = Math.max(1, Math.floor(spins / 10));

for (let i = 1; i <= spins; i++) {
  const round = playRound(rng, bet, meters, false);
  won += round.totalWin;
  baseLine += round.baseLine;
  baseScatter += round.baseScatter;
  basePin += round.basePin;
  freeLine += round.freeLine;
  freeScatter += round.freeScatter;
  freePin += round.freePin;
  if (round.totalWin > 0) anyWin++;
  if (round.baseLine > 0) baseLineHits++;
  if (round.freeTrigger) freeTriggers++;
  pinTriggers += round.pinTriggers;
  if (round.paid.pin) paidPinTriggers++;
  freeSpins += round.freeSpinsPlayed;
  retriggerSpins += round.retriggerSpins;
  if (round.capped) capped++;
  mini += round.mini;
  minor += round.minor;
  major += round.major;
  grand += round.grand;
  if (round.totalWin > maxWin) maxWin = round.totalWin;
  if (round.paid.coinCount >= PINSEEKER_TRIGGER) {
    startCoins.set(round.paid.coinCount, (startCoins.get(round.paid.coinCount) ?? 0) + 1);
  }
  if (i % step === 0) {
    const rtp = (won / (i * bet)) * 100;
    console.log(`  ${i.toLocaleString("en-US")} spins  RTP ${rtp.toFixed(2)}%`);
  }
}

const wagered = spins * bet;
const elapsed = (Date.now() - started) / 1000;
const poolLeft =
  (meters.majorExtra[String(bet)] ?? 0) + (meters.grandExtra[String(bet)] ?? 0);
const paidRtp = won / wagered;
const accruedRtp = (won + poolLeft) / wagered;

function pct(part: number): string {
  return `${((part / wagered) * 100).toFixed(2)}%`;
}
function oneIn(hits: number): string {
  if (hits <= 0) return "none in this run";
  return `1 in ${Math.round(spins / hits).toLocaleString("en-US")}`;
}

console.log("");
console.log("Hole In One Riches");
console.log(`${spins.toLocaleString("en-US")} paid spins @ ${bet} credits   seed ${seed}   ${elapsed.toFixed(1)}s`);
console.log("");
console.log(`Paid RTP                 ${(paidRtp * 100).toFixed(3)}%`);
console.log(`RTP incl. meters left    ${(accruedRtp * 100).toFixed(3)}%`);
console.log(`  Base ways              ${pct(baseLine)}`);
console.log(`  Jacket pays            ${pct(baseScatter + freeScatter)}`);
console.log(`  Pinseeker Lock         ${pct(basePin + freePin)}`);
console.log(`    from the base game   ${pct(basePin)}`);
console.log(`    during free games    ${pct(freePin)}`);
console.log(`  Free-game ways         ${pct(freeLine)}`);
console.log("");
console.log(`Any win                  ${((anyWin / spins) * 100).toFixed(2)}%`);
console.log(`Base ways hit            ${((baseLineHits / spins) * 100).toFixed(2)}%`);
console.log(`Green Jacket free games  ${oneIn(freeTriggers)}   (${freeTriggers.toLocaleString("en-US")})`);
console.log(`  free spins played      ${freeSpins.toLocaleString("en-US")}   retrigger awards ${retriggerSpins.toLocaleString("en-US")}`);
console.log(`Pinseeker Lock           ${oneIn(pinTriggers)}   (${pinTriggers.toLocaleString("en-US")} including free games)`);
console.log(`  triggered on a paid spin  ${oneIn(paidPinTriggers)}`);
console.log(`MINI balls collected     ${mini.toLocaleString("en-US")}`);
console.log(`MINOR balls collected    ${minor.toLocaleString("en-US")}`);
console.log(`MAJOR jackpots           ${oneIn(major)}   (${major.toLocaleString("en-US")})`);
console.log(`GRAND jackpots           ${oneIn(grand)}   (${grand.toLocaleString("en-US")})`);
console.log(`Biggest win              ${maxWin.toLocaleString("en-US")} credits  (${(maxWin / bet).toFixed(1)}× bet)`);
console.log(`Meters still accrued     ${poolLeft.toFixed(0)} credits  (${((poolLeft / wagered) * 100).toFixed(3)}% of stake)`);
console.log(`Contribution schedule    MAJOR ${(MAJOR_CONTRIB * 100).toFixed(2)}%   GRAND ${(GRAND_CONTRIB * 100).toFixed(2)}%`);
if (capped > 0) console.log(`Free-game cap hits       ${capped}`);
if (startCoins.size) {
  const parts = [...startCoins.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([coins, hits]) => `${coins}:${hits}`)
    .join("  ");
  console.log(`Paid triggers by ball count  ${parts}`);
}

if (check && (paidRtp < 0.92 || paidRtp > 0.96)) {
  console.error(`\nPaid RTP ${(paidRtp * 100).toFixed(3)}% is outside 92%–96%.`);
  process.exitCode = 1;
}
