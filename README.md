# Hole In One Riches

An original play-money golf slot for Shane “Shank” Trahan. Five reels, three rows, 243 ways. Green jackets start free games. Six gold balls start **Pinseeker Lock**, a hold-and-respin feature. Mini, Minor, Major, and Grand jackpots sit on the cabinet.

This is not a casino product. There is no real-money wagering, no payments, and no prizes. Credits live in this browser (`localStorage`) and can be refilled from the menu.

Art, names, and sounds are original. Nothing here uses another slot maker’s logos, symbols, audio, or trademarks, and there are no real golf-tournament marks.

## Play

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173). It is built for phones first and also fills a desktop window. Space or Enter spins. Tap the reels to spin. **Stop** skips a spin, a count-up, or a banner.

| Control | What it does |
| --- | --- |
| Bet − / + | Changes the stake. Each bet level keeps its own Major and Grand meters. |
| Auto | Keeps spinning until you press it again or credits run out. |
| Turbo | Shortens the reels, the count-up, and the banners. |
| Menu | Rules and pays, stats, sound, and **Refill 25,000** play credits. |

You start with 25,000 credits and a bet of 50, so the jackpots open at Mini 100, Minor 250, Major 5,000, and Grand 50,000.

### How a round works

- **243 ways.** Wins pay left to right. The trophy is wild. Gold balls and green jackets do not make ways pays.
- **Green Jacket.** Three, four, or five jackets award 8, 12, or 20 free games and can retrigger. During free games every ways win pays the **Mulligan 2×**, and gold balls use a richer prize mix.
- **Pinseeker Lock.** Six or more gold balls lock in place. You get 3 respins. A new ball resets the counter to 3. At the end, every locked ball pays. Balls can show Mini, Minor, or Major. Filling all 15 tees awards Grand.
- Major and Grand are progressives on play credits. A slice of each paid bet is added to that bet level’s meters. Mini and Minor are fixed multiples of the bet (2× and 5×).

## Checks

```bash
npm test          # reel rules, ways pays, features, a short RTP band
npm run sim       # 1,000,000 paid spins at 50 credits
npm run build     # static site in dist/
```

`npm run sim` prints paid RTP, the return from ways, jackets, Pinseeker Lock, and free games, plus feature hit rates. It exits with an error if paid RTP is outside **92%–96%**. The model is tuned at a 50-credit bet; a million-spin run lands near **94%**.

Useful flags: `npm run sim -- --spins=20000 --bet=50 --seed=1 --no-check`.

## Deploy

The production build is a static folder. `vite.config.ts` sets `base: "./"`, so the site works at a domain root or a project subpath. Fonts are bundled. There is no backend.

### GitHub Pages

1. On the repository, open **Settings → Pages → Build and deployment** and choose **GitHub Actions**.
2. Push to `main`. [`.github/workflows/pages.yml`](.github/workflows/pages.yml) runs the tests, builds `dist/`, and publishes it.
3. The site URL is the one Pages prints, typically `https://<user>.github.io/<repo>/`.

To publish a build by hand, run `npm run build` and upload the contents of `dist/`.

### Google Cloud

Cloud Storage can host the same folder.

```bash
npm run build
gcloud storage buckets create gs://YOUR_BUCKET --location=US --uniform-bucket-level-access
gcloud storage rsync dist gs://YOUR_BUCKET --recursive
gcloud storage buckets update gs://YOUR_BUCKET \
  --web-main-page-suffix=index.html \
  --web-error-page=index.html
gcloud storage buckets add-iam-policy-binding gs://YOUR_BUCKET \
  --member=allUsers --role=roles/storage.objectViewer
```

The site is then at `https://storage.googleapis.com/YOUR_BUCKET/index.html`. For a custom domain, put a Cloud CDN or an HTTPS load balancer in front of the bucket. Firebase Hosting is the same idea: `firebase init hosting`, set the public directory to `dist`, then `firebase deploy`.

Preview a build locally with `npx serve dist`.

## Screenshots

Base game, phone and desktop:

![Hole In One Riches on a phone](docs/screenshots/base-game-phone.png)

![Hole In One Riches base game](docs/screenshots/base-game.png)

Pinseeker Lock (the hold-and-respin bonus):

![Pinseeker Lock](docs/screenshots/pinseeker-lock.png)

Green Jacket free games, with the Mulligan 2×:

![Green Jacket free games](docs/screenshots/green-jacket-free-games.png)

`?shot=base`, `?shot=lock`, and `?shot=free` open those cabinets for screenshots. Shot mode does not write the saved bankroll.

## Project layout

- `src/math` — strips, paytable, 243-ways evaluation, Pinseeker Lock, free games, jackpots
- `src/sim/simulate.ts` — the million-spin report
- `src/ui` — canvas reels, original symbol art, cabinet
- `src/audio.ts` — synthesized sounds (no samples)
- `src/save.ts` — credits, stats, and meters in `localStorage`
