# Dawnlight Angler

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/Dederobby/best-fishing-game-20261213-1200/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/Dederobby/best-fishing-game-20261213-1200/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

One lake, one day, eight species — and a golden koi. Dawnlight Angler is a one-button
fishing game drawn entirely in code on a plain canvas: no libraries, no assets, no network.
The lake sails from dawn to dusk over a four-minute day while fish shadows cruise under the
surface and the sun glitters a path across the water.

## Play

Serve it locally with `node serve.ts`, then open http://localhost:8080.

- **Hold** (mouse, touch, or Space) to charge the cast, **release** to throw. Deep water
  hides rarer fish, but a longer line makes the fight harder.
- **Strike** the instant the bobber plunges and the "!" flashes — too early scares it off,
  too late and it steals the bait.
- **Fight**: hold to reel while the fish rests, ease off while it runs. Let the tension
  meter fill into the red and the line snaps.
- Every catch sells for coins. Spend them with keys **1/2/3** on glow bait (rarer bites),
  a carbon rod (faster reeling) and braided line (forgiving tension), three levels each.
- Eight species from common sunfish to the legendary golden koi, each with its own weight
  range, value and temper. Fill the collection shelf before sunset. **M** mutes, **P** pauses.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output
  directory and writes `dossier.json` with the vendored make.fun library.
- `game/` — the game itself: `index.html` plus one module, `src/main.js`, holding the
  simulation, the renderer, the synth sound effects and the `?shot=` screenshot scenes.
- `screenshots/` — four real frames of play (title, cast, fight, catch), staged
  deterministically via `?shot=title|cast|fight|caught&seed=1` (see `shots.json`).
- `vendor/makefun-game.ts` — the make.fun dossier library, vendored unchanged.

MIT licensed. An entry for the [make.fun best fishing game bounty](https://make.fun/bounty/best-fishing-game-20261213-1200).
