# GLIMB

You are Glim, a small living flame in a dark, forgotten tower. Climb, light every lantern on the way, and bring the
light back to the sky. The flame is also your health: every hit makes it smaller.

A browser game for phone and desktop, built with Phaser 4 and TypeScript.

**[Play it now: glimb-game.vercel.app](https://glimb-game.vercel.app)**

![Climbing through The Clockwork](docs/play.gif)

![The title and the zones of the tower](docs/zones.png)

## Play it locally

Needs Node 24.

```sh
npm install
npm run dev            # then open http://localhost:5199
```

## How to play

Glim bounces by itself. You steer, and shoot sparks. Falling off the bottom ends the climb, and so does the third hit.

| | Move | Shoot | Pause | Mute |
| --- | --- | --- | --- | --- |
| Keyboard | Arrows or A / D | Space or click | P or Esc | M |
| Touch | Hold the left or right half | Spark button | Pause button | In Settings |
| Phone tilt | Lean the phone | Spark button | Pause button | In Settings |
| Head (camera) | Tilt your head | Raise your eyebrows | Look away for a second | In Settings |

- **Warm light is good, hot pink is danger.** Pink marks eyes, warning lines, and the edges of harmful water and ice.
- **Lanterns** light up when you land and stay lit. They are only for looks: they never change the score or the difficulty.
- **Daily Tower** is one tower a day, the same for everyone. It changes at midnight in India.
- **Challenge a friend** makes a picture of your climb, and a link to the same tower with your height marked in it.
- **How to play** in the menu shows every platform, danger and pickup.

The tower has seven zones: The Cellar, The Library, The Clockwork, The Belfry, The Storm, The Aurora and The Stars.

## Work on it

```sh
npm run build          # into dist/
npm test               # rules, level generator, saving, head control maths
npm run e2e            # the real game in Chromium, a phone-sized Chromium and WebKit
npm run bots           # 1500 bot runs, for balance
npm run release-check  # load size, frame rate and memory of a real build (needs Chrome; run e2e once first)
```

`npm run art` packs the SVGs again after a change. `/sounds.html` on the dev server plays every sound by itself.

## How it is built

```
src/sim/     The game itself: plain TypeScript, no Phaser, no clock, no Math.random.
             120 steps a second. The same seed and inputs give the same run, always.
             Every gameplay number is in tuning.ts, every drawn size in footprint.ts.
src/bots/    Three players of different skill, used to balance the numbers.
src/view/    Draws the sim with Phaser. Decides nothing.
src/audio/   Effects and music, made with Web Audio while you play.
src/input/   Keys, touch, phone tilt, head tilt.
src/ui/      Menus and cards in HTML, so they are sharp and work with a keyboard.
src/save/    Best heights, fireflies, goals, settings. Bad or blocked storage is survived.
art/         SVG written for this game. Glim itself has no picture: view/flame.ts draws it from moving shapes.
```

## What was hard

- **Fair levels from a seed.** The generator lays a main path that is always within reach. Anything new appears alone
  first, between safe platforms. Tests check this on 500 seeds up to 6000 m.
- **Nothing ever overlaps.** Everything is placed in order of importance: main path, enemies, pickups, spare platforms,
  fireflies. Each layer sees all that came before, including the whole travel of moving things, and gives way to it.
  A test compares every pair of objects on those 500 seeds and allows no overlap at all.
- **Balance.** Three bots of different skill play 500 towers each. Their median climbs last 25 s, 62 s and 249 s, and
  94% of the strong ones pass 3000 m.
- **Dark, but fair.** Light is only beauty. Everything you can touch is brighter than the wall behind it, at any flame size.

### Head control and privacy

Google's Face Landmarker runs in a Web Worker on your device. Pictures from the camera are never uploaded or stored.
The library also reports usage numbers to Google and has no setting to stop it, so once it has loaded, the worker's
network access is taken away. A browser test checks that nothing leaves. The code and model (17.6 MB, about 8 MB
compressed) come from the game's own address, and only after you ask for head control.

## What it does not do

- **No online leaderboard.** Scores are counted in the browser, so anyone could send a made-up one. A fair leaderboard
  would need a server that replays runs. Challenge links do the friendly version without one, and can be faked too.
- No accounts, ads, payments or multiplayer.
- Head control has been tested with a drawn face, not with many real people, lights and cameras. It is hidden where
  the camera is not allowed, such as inside some embedded pages and on plain `http`.
- Tilt also needs `https` on most phones.
- It needs WebGL and a connection: there is no offline mode.

## Publishing

The build uses relative paths, so the same `dist/` works anywhere.

- **Vercel:** import the repository; it recognises Vite. Set `VITE_SITE_URL` to the final address (no slash at the
  end) so link previews find their picture. The free plan is for non-commercial use only.
- **itch.io:** zip the *contents* of `dist/`, upload as an HTML game, 450 x 800 or fullscreen.

Credits and licenses are in [CREDITS.md](CREDITS.md).
