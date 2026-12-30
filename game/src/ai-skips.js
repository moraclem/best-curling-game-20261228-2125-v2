// The five AI skips. Each one searches candidate deliveries through the
// same 240 Hz physics the player throws on, scores the house each shot
// leaves behind, then bends the choice with its own style: a draw artist
// and a takeout hammer do not pick the same stone from the same sheet.
// Higher skips search wider and throw straighter.

import { SHEET, simulateShot, speedForDistance, inHouse, distanceToTee } from './physics-240hz.js';
import { scoreEnd, stonesLeftInEnd } from './match-rules.js';

export const SKIPS = [
  {
    name: 'Pippa Vale', title: 'The Draw Artist', style: 'draw',
    blurb: 'Paints the button. Rarely hits anything on purpose.',
    skill: 0.35, error: 0.045, search: 26,
    bias: { draw: 2.6, guard: 1.2, takeout: -1.4, freeze: 1.6, raise: 0.2, peel: -2 },
  },
  {
    name: 'Bram Kettler', title: 'The Hammer', style: 'takeout',
    blurb: 'If your stone is in the house, Bram is coming for it.',
    skill: 0.5, error: 0.032, search: 38,
    bias: { draw: -0.6, guard: -1, takeout: 2.8, freeze: -0.4, raise: 0.4, peel: 1.6 },
  },
  {
    name: 'Sable Okonkwo', title: 'Guard and Steal', style: 'guard',
    blurb: 'Builds a wall, then hides behind it and steals ends.',
    skill: 0.65, error: 0.022, search: 52,
    bias: { draw: 0.8, guard: 2.8, takeout: 0.2, freeze: 1.4, raise: 1, peel: -0.6 },
  },
  {
    name: 'Maren Holt', title: 'The Percentage Player', style: 'percentage',
    blurb: 'No hero shots. Every stone buys the next one.',
    skill: 0.8, error: 0.014, search: 72,
    bias: { draw: 1, guard: 1, takeout: 1, freeze: 1, raise: 1, peel: 0.4 },
  },
  {
    name: 'Yuki Amamiya', title: 'The Chaos Shot-Maker', style: 'chaos',
    blurb: 'Sees angles nobody else sees. Makes most of them.',
    skill: 0.95, error: 0.008, search: 96,
    bias: { draw: 1.2, guard: 0.4, takeout: 1.6, freeze: 2.2, raise: 2.4, peel: 1 },
  },
];

// How good a settled sheet is for `team`: points counting now, shot rock
// quality, guards owned, opponent stones buried or exposed.
export function evaluateSheet(stones, team, hammerTeam, stonesLeft) {
  const { team: scoring, points } = scoreEnd(stones);
  let value = 0;
  if (scoring === team) value += points * 3;
  if (scoring === 1 - team) value -= points * 3;
  for (const s of stones) {
    if (!s.alive) continue;
    const d = distanceToTee(s);
    const mine = s.team === team;
    if (inHouse(s)) {
      const closeness = Math.max(0, 2 - d);
      value += mine ? closeness * 1.5 : -closeness * 1.5;
    } else if (s.y > SHEET.hogY && s.y < 0 && Math.abs(s.x) < 1.6) {
      value += mine ? 0.55 : -0.55; // a guard is a promise
    }
  }
  // Hammer is worth more late; last stone converts a tied house, and a
  // buried shot rock behind a guard is worth protecting over a steal.
  if (hammerTeam === team) value += stonesLeft <= 2 ? 0.9 : 0.25;
  return value;
}

function aimAngle(fromX, fromY, toX, toY) {
  return Math.atan2(toX - fromX, toY - fromY);
}

// Candidate deliveries for one turn: draws to spots in the house, guards
// in front, takeouts and freezes on visible stones, raises on our own.
export function candidateShots(match, team, skip) {
  const out = [];
  const hackTo = (y) => speedForDistance(y - SHEET.hackY);
  const draws = [[0, 0.15], [-0.55, -0.35], [0.55, -0.35], [0, -0.85], [-0.9, 0.45], [0.9, 0.45]];
  for (const [x, y] of draws) {
    for (const spin of [1, -1]) {
      out.push({ kind: 'draw', angle: aimAngle(0, SHEET.hackY, x - spin * 0.85, y), speed: hackTo(y + 0.25), spin });
    }
  }
  for (const x of [-0.7, 0, 0.7]) {
    out.push({ kind: 'guard', angle: aimAngle(0, SHEET.hackY, x, -3.4), speed: hackTo(-3.4), spin: x >= 0 ? 1 : -1 });
  }
  for (const s of match.stones) {
    if (!s.alive) continue;
    const dist = s.y - SHEET.hackY;
    if (s.team !== team && inHouse(s)) {
      out.push({ kind: 'takeout', angle: aimAngle(0, SHEET.hackY, s.x, s.y), speed: speedForDistance(dist + 7), spin: 0.35 });
      out.push({ kind: 'freeze', angle: aimAngle(0, SHEET.hackY, s.x, s.y - 0.32), speed: hackTo(s.y - 0.32), spin: s.x >= 0 ? -1 : 1 });
      out.push({ kind: 'peel', angle: aimAngle(0, SHEET.hackY, s.x, s.y), speed: speedForDistance(dist + 13), spin: 0.2 });
    }
    if (s.team === team && !inHouse(s) && s.y > SHEET.hogY) {
      out.push({ kind: 'raise', angle: aimAngle(0, SHEET.hackY, s.x, s.y), speed: speedForDistance(dist + 2.6), spin: 0.5 });
    }
  }
  // Weaker skips only look at part of the menu, in a shuffled order.
  const shuffled = out.map((c) => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map(([, c]) => c);
  return shuffled.slice(0, Math.max(12, skip.search));
}

// Pick a delivery: simulate every candidate on a cloned sheet, keep the
// best house it leaves, then add the skip's throwing error.
export function chooseShot(match, team, skip) {
  const left = stonesLeftInEnd(match);
  let best = null;
  for (const cand of candidateShots(match, team, skip)) {
    const { stones } = simulateShot(match.stones, { ...cand, team, id: 90 });
    let value = evaluateSheet(stones, team, match.hammer, left);
    value += (skip.bias[cand.kind] ?? 0) * 0.35;
    if (skip.style === 'chaos') value += Math.random() * 0.7;
    if (!best || value > best.value) best = { ...cand, value };
  }
  const err = () => (Math.random() * 2 - 1) * skip.error;
  return {
    kind: best.kind,
    angle: best.angle + err() * 0.35,
    speed: best.speed * (1 + err()),
    spin: best.spin,
    expected: best.value,
  };
}
