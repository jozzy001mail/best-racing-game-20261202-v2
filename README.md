# best-racing-game-20261202-v2

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/jozzy001mail/best-racing-game-20261202-v2/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/jozzy001mail/best-racing-game-20261202-v2/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Turbo Drift GP — a top-down 2D browser racing game: 3 laps around Harbour Loop against 3 AI rivals (VEX, NOVA, ORBIT), with a 3-2-1-GO countdown, a live speed / lap / position HUD, lap times, a minimap, off-track slowdown, and a results board. No build step, no network — plain HTML, CSS and JavaScript on canvas.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. Arrow keys or WASD to drive, P to pause, R to restart, Space to start.

## How it plays

- **Harbour Loop** — a closed spline circuit with a hairpin, a chicane and a long start/finish straight, drawn with kerbs, a checkered start line, trees, tyre stacks and a grandstand.
- **The race** — 4 cars on the grid, 3 laps. Overtake the rivals, stay on the asphalt (the grass slows you down), and be first across the line after lap 3.
- **The rivals** — each follows the racing line at its own pace and eases off for tight corners; VEX is the quickest.
- **The HUD** — speed in km/h, lap counter, live position, race / best / last lap times, and a minimap with every car.

## Files

- `game/index.html` + `game/src/*.js` — the whole game (track spline, car physics, AI, HUD).
- `main.ts` — the make.fun entrypoint: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `screenshots/` — 4 real renders of the game (title, countdown, mid-race, results).
- `shots.json` — the `?shot=` states that produce those screenshots.

---

<sub>Entered on [make.fun](https://make.fun/?ref=112z8vbj&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
