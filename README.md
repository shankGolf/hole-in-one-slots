# Hole In One Riches

A play-money golf slot for Shane Trahan — Shank. Five reels, three rows, 243 ways, Green Jacket free games, and a Hold & Spin ball lock. Credits stay in this browser. There is no real-money wagering, no payments, and no prizes.

The long-run return is about **94.1%** of credits staked. Two separate million-spin simulations (bets of 50) came back at 94.13% and 94.24%.

## Play

```bash
npm install
npm run dev
```

Open the URL Vite prints. The golf-ball button spins. Tap it again to hurry the reels. Space also spins.

- **Bet** — minus and plus, or the left and right arrow keys. Bets are 10, 20, 50, 100, 200, 500, and 1,000 credits.
- **Auto** — keeps spinning until you stop it or the credits run out.
- **Turbo** — shorter reels and a faster count-up. `T` toggles it.
- **Menu** — paytable, rules, your stats, the sound toggle, and **Refill +25,000 credits**. `M` opens it.

You start with 25,000 credits. Jackpots, the bet, and the credit balance are saved in `localStorage`.

Preview the features without spending credits:

- `/?shot=hold` — Hold & Spin, balls locked, three respins
- `/?shot=free` — Green Jacket free games

## How it plays

Wins pay left to right on adjacent reels. The trophy is wild for the paying symbols (tour bag, driver, cart, pin flag, and A K Q J 10). Golf balls and green jackets do not substitute. Each way multiplies the pay.

**Green Jacket.** Three jackets anywhere award 8 free games, four award 12, and five award 20. More jackets during the feature add games. The clubhouse meter starts at ×2 and climbs by 1 for every trophy, up to ×8. It applies to way wins.

**Hold & Spin.** Six or more golf balls lock with their credit values and start 3 respins. A new ball resets the count to 3. Some balls award MINI (20× bet), MINOR (50× bet), or the MAJOR progressive. Filling all 15 positions also awards the GRAND progressive. MAJOR and GRAND grow by a small slice of every paid spin, then reseed when they pay.

## Math

`npm test` covers way evaluation, wilds, the scatter awards, Hold & Spin respin resets, jackpot pricing, and deterministic rounds.

```bash
npm run sim                  # 1,000,000 spins at bet 50
npm run sim -- 200000 7 50   # spins, seed, bet
```

The script prints RTP by source and the feature hit rates. It exits with an error if the return falls outside 92–96%.

On the million-spin run seeded `20261201`:

| | |
| --- | --- |
| RTP | 94.13% |
| Base-game ways | 43.14% |
| Base-game Hold & Spin | 15.47% |
| Free-game ways | 34.14% |
| Free-game Hold & Spin | 1.39% |
| Any win | 26.7% of spins |
| Green Jacket | 1 in 115 |
| Hold & Spin | 1 in 156 |
| MAJOR | 1 in 27,778 |
| GRAND | 1 in 29,412 |

A second seed (`424242`) landed at 94.24%. Short sessions swing wildly around that average. Nothing here is cash value.

## Build

```bash
npm run build
npm run preview
```

`dist/` is a static site. Asset paths are relative, so it can sit at a domain root or a project subpath.

## Deploy

### GitHub Pages

The workflow in `.github/workflows/pages.yml` builds `dist/` and publishes it when `main` updates. In the repository settings, set Pages to **GitHub Actions**.

To publish by hand:

```bash
npm run build
npx gh-pages -d dist
```

### Google Cloud Storage

```bash
npm run build
gcloud storage buckets create gs://YOUR_BUCKET --location=us-central1 --uniform-bucket-level-access
gcloud storage buckets update gs://YOUR_BUCKET --web-main-page-suffix=index.html --web-error-page=index.html
gcloud storage rsync dist gs://YOUR_BUCKET --recursive
gcloud storage buckets add-iam-policy-binding gs://YOUR_BUCKET \
  --member=allUsers --role=roles/storage.objectViewer
```

The site is then at `https://storage.googleapis.com/YOUR_BUCKET/index.html`.

### Cloud Run

The Dockerfile builds the app and serves it with nginx on port 8080.

```bash
gcloud run deploy hole-in-one-riches --source . --region=us-central1 --allow-unauthenticated
```
