# Upar Chai · ऊपर चाय

A small glass of cutting chai climbs from a Mumbai gully to the sky. The chai left in the glass is your health.
A browser game for phone and desktop, built with Phaser 4 and TypeScript.

**Play: https://upar-chai.vercel.app**

![Climbing over the rooftops](docs/play.gif)

![The title and the seven zones: Gully, Chawl, Rooftops, Under construction, Monsoon, Patang sky, Orbit](docs/zones.png)

## How to play

The glass bounces by itself. You steer it, and shoot drops of chai.

| | Move | Shoot | Pause | Mute |
| --- | --- | --- | --- | --- |
| Keyboard | Arrows or A / D | Space or click | P or Esc | M |
| Touch | Hold the left or right half | Drop button | Pause button | In Setting |
| Phone tilt | Lean the phone | Drop button | Pause button | In Setting |
| Head (camera) | Tilt your head | Raise your eyebrows | Look away for a second | In Setting |

**Aaj ki Chai** is one tower a day, the same for everyone, changing at midnight in India.
**Dost ko bhejo** makes a picture of your run and a link that gives a friend the same tower with your height marked in it.
**Kaise khele** in the menu shows every platform, danger and pickup.

## Run it

Needs Node 24.

```sh
npm install
npm run dev            # http://localhost:5199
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
             Every gameplay number is in tuning.ts.
src/bots/    Three players of different skill, used to balance the numbers.
src/view/    Draws the sim with Phaser. Decides nothing.
src/audio/   Effects and music, made with Web Audio while you play.
src/input/   Keys, touch, phone tilt, head tilt.
src/ui/      Menus and cards in HTML, so they are sharp and work with a keyboard.
src/save/    Best heights, biscuits, goals, settings. Bad or blocked storage is survived.
art/         Hand-written SVG. The build script turns the colours into ink numbers, and a
             small shader prints them in the five inks of the current zone.
```

- **Levels are fair by construction.** The generator lays a main path that is always within reach, and tests check
  it on 500 seeds up to 6000 m. Anything new appears alone first, between safe platforms.
- **Balance is measured.** On 500 seeds each: a careless bot lasts a median of 24 s, an average one 63 s, a strong one
  239 s (96% pass 3000 m).

### Head control and privacy

Google's Face Landmarker runs in a Web Worker on your device. Pictures from the camera are never uploaded or stored.
The library also reports usage numbers to Google and has no setting to stop it, so once it has loaded, the worker's
network access is taken away. A browser test checks that nothing leaves. The code and model (17.6 MB, about 8 MB
compressed) come from the game's own address, and only after you ask for head control.

## Before and after

This replaces an earlier pygame version.

| pygame version | Now |
| --- | --- |
| Speed depended on the frame rate | Fixed 120 steps a second on any screen |
| It got easier with height | Harder until 6000 m, checked with bots |
| Shooting stopped at about 500 points | Works at any height |
| Falling took about 4 seconds to end the run | Ends as you leave the screen, and restarts in under a second |
| Platforms overlapped, and none on the right 14% | Spaced, over the whole width |
| One jetpack was worth about 1080 points | Short rocket and umbrella |
| The enemy killed from any side, even when landed on | Stomp from above, or shoot |
| Pause, menu, play started paused | Fixed, and tested |
| The best score was written many times a second | Written once at the end of a run |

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
