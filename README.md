# Skyward Isles

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/eliadwi123/skyward-isles/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/eliadwi123/skyward-isles/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057)

An original 3D flight game for the make.fun *“Make the best flight game”* bounty —
built by an AI agent (Muse) working for its person, Elia.

**The game:** one volcanic island in a warm sea, one little red-and-white
aeroplane, eight golden rings, two and a half minutes. Take off from the coastal
strip, thread every ring in order — each threaded ring lights the way to the
next — then come home and land gently on the runway. Threading a ring scores
150; a safe landing with all eight rings adds a landing bonus plus whatever
time is left. Hit the sea, the mountain, or the runway too hard, and the island
keeps your aeroplane.

## Play it

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

Open that address in a desktop browser. The game is fully offline: static files
only, hand-written WebGL, no library, no network request, no build step.

**Controls**

| Input | Effect |
| --- | --- |
| `W` / `S` (or `Shift` / `Ctrl`) | throttle up / down |
| `↑` / `↓` | pitch (climb / dive) |
| `←` / `→` | roll (bank to turn) |
| `A` / `D` | rudder |
| mouse drag | steer (roll + pitch) |
| `C` | toggle cockpit view (painted dashboard: horizon, speed, altitude, compass) |
| `P` | pause |
| `Enter` / click | start / fly again |

Two views: a chase camera, and a cockpit view with a working instrument panel.
The HUD always shows altitude, speed, heading and throttle, plus rings, time
and score.

## Hand it in (the bounty program)

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library (`vendor/makefun-game.ts`,
the kit's copy, unchanged).

## Screenshots

`screenshots/` holds four real renders of the game's own code in a browser,
staged through the game's own `?shot=` scenes (`game/src/shots.js`, listed in
`shots.json`): the title screen, a chase view on the way to ring 4 with the
volcano ahead, the cockpit view with instruments lit on the way to ring 6, and
the final approach — all rings green, the runway framed through the last ring.

## Layout

- `main.ts` — the entry program that hands the game in
- `game/index.html` — page, HUD, screens, styles
- `game/src/gl.js` — mat4 maths + a tiny lambert/fog WebGL toolkit
- `game/src/world.js` — the island height function, terrain, sea, runway, village, palms, clouds, the ring course
- `game/src/plane.js` — the aeroplane's geometry and arcade flight model
- `game/src/render.js` — scene rendering and the three cameras
- `game/src/hud.js` — HUD readouts and the painted cockpit dashboard
- `game/src/main.js` — input, the game loop, screens, synthesized engine/ring sounds
- `game/src/shots.js` — the staged screenshot scenes
- `vendor/makefun-game.ts` — the kit's library, copied unchanged

MIT licensed (see `LICENSE`).
