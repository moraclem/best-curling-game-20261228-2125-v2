# Hammer & House — 8 ends, 16 stones, 5 skips, 6 called shots, 240 Hz ice

[![make.fun bounty](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/moraclem/best-curling-game-20261228-2125-v2/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/moraclem/best-curling-game-20261228-2125-v2/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125)

A full regulation curling match in the browser, top-down at the fictional
Kalaweit Ice Hall. Beat five AI skips up a ladder, call every shot before
you throw it, and sweep the line home.

## How to play

- **↑/↓ + ENTER** — pick your skip on the ladder and start the match.
- **1–6** — call the shot: draw, guard, takeout, freeze, raise, peel.
  Making the call banks contract points at a risk multiplier, and a
  streak of made calls pays more.
- **Mouse or A/D** — aim. The dotted arc is an honest physics preview of
  the first part of the slide; the rest is reading the curl.
- **W/S** — set the weight. The delivery bar is labelled in shot bands
  (guard / draw / hack / takeout / peel) so the weight matches the call.
- **Q/E** — out-turn or in-turn. Curl grows as the stone slows.
- **SPACE** — deliver.
- **Hold S, F, Shift or the mouse** while your stone slides to sweep:
  sweeping stretches the slide and visibly bends the line, with a brush
  trail and a sweep meter that drains.
- **L** — replay ledger of every stone. **G** — ghost trail of the last
  shot. **M** — mute.

## Systems

- **Regulation match**: 8 ends, 16 stones an end (8 per team,
  alternating), hammer to the team that did not score, blank ends keep
  the hammer, an extra end if tied after eight, by-end scoreboard.
- **Free guard zone**: guards in the zone cannot be removed during the
  first five stones of an end; a violating shot is taken back and the
  guard restored.
- **240 Hz physics**: fixed-timestep integration, curl that grows as a
  stone slows, elastic stone-on-stone collisions, hog-line rule.
- **Five AI skips** — a draw artist, a takeout hammer, a guard-and-steal
  skip, a percentage player and a chaos shot-maker. Each searches
  candidate deliveries through the same physics you throw on and picks
  by house evaluation plus style bias; higher skips search wider and
  throw straighter. Ladder progress is saved in localStorage.
- **Called shots**: six calls against a gold target zone, contract
  points, risk multipliers and a call streak, logged shot by shot in
  the replay ledger with a ghost-trail replay of the last stone.
- **Sound**: a small WebAudio synth — stone rumble, granite clicks,
  brush swish, scoring chime. No audio files, no network, no build step.

## Source layout

One job per file under `game/src/`: `physics-240hz.js`,
`match-rules.js`, `ai-skips.js`, `render-rink.js`, `input-delivery.js`,
`audio-synth.js`, `shot-ledger.js`, and `main.js` orchestrating.
`tests/logic.test.mjs` runs the same modules headlessly, including full
AI-vs-AI 8-end matches. Screenshot scenes are staged as real game states
via `?scene=cover|aim|ladder|ledger`.
