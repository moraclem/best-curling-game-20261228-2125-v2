// Hammer & House — match orchestration. Owns the game state, runs the
// 240 Hz physics on a fixed-step accumulator, hands turns between the
// player and the AI skip, settles ends, and stages the screenshot
// scenes (?scene=cover|aim|ladder|ledger) as real game states.

import { SHEET, STEP, makeStone, stepPhysics, anyMoving, simulateShot, speedForDistance, inHouse, distanceToTee } from './physics-240hz.js';
import { newMatch, teamToThrow, endComplete, settleEnd, checkFgzViolation, restoreAfterViolation, applyHogRule, registerThrow, liveCount } from './match-rules.js';
import { SKIPS, chooseShot } from './ai-skips.js';
import { CALLS, newLedger, judgeCall, recordCallResult, logShot, describeResult } from './shot-ledger.js';
import { newAudio, playClick, setRumble, playSwish, playChime, toggleMute } from './audio-synth.js';
import { attachInput, isSweepHeld } from './input-delivery.js';
import { VIEW, drawPlay, drawLadder, drawLedgerScreen, worldToScreen } from './render-rink.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

function loadProgress() {
  try {
    const raw = localStorage.getItem('hammer-house-progress');
    if (raw) return JSON.parse(raw);
  } catch { /* private mode: ladder just starts fresh */ }
  return { unlocked: 0, beaten: [false, false, false, false, false] };
}
function saveProgress() {
  try { localStorage.setItem('hammer-house-progress', JSON.stringify(state.progress)); } catch { /* ignore */ }
}

const state = {
  screen: 'ladder',
  progress: loadProgress(),
  skipIndex: 0,
  skips: SKIPS,
  match: null,
  ledger: newLedger(),
  audio: newAudio(),
  phase: 'aim', // aim | sliding | ai-wait | banner
  aimX: -0.8,
  power: speedForDistance(24.2),
  spin: 1,
  call: 'draw',
  callZone: null,
  preview: null,
  delivered: null,
  beforeShot: null,
  brushTrail: [],
  ghostTrail: [],
  showGhost: false,
  sweepTeam: 0,
  sweeping: false,
  sweepMeter: 1,
  cameraY: -0.7,
  message: '',
  banner: null,
  bannerUntil: 0,
  aiAt: 0,
  accumulator: 0,
  lastTime: 0,
  turnLabel: '',
  shotTrail: [],
  aiSweep: 0,
};
state.skip = SKIPS[0];
Object.defineProperty(state, 'unlocked', { get: () => state.progress.unlocked });
Object.defineProperty(state, 'beaten', { get: () => state.progress.beaten });

function startMatch(skipIndex) {
  state.skipIndex = skipIndex;
  state.skip = SKIPS[skipIndex];
  state.match = newMatch('You · Lagoon', state.skip.name);
  state.ledger = newLedger();
  state.screen = 'play';
  state.brushTrail = [];
  state.ghostTrail = [];
  state.message = `${state.skip.name} shakes your hand. You hold hammer in end 1.`;
  beginTurn();
}

function currentTeam() {
  return teamToThrow(state.match);
}

function callZoneFor(call) {
  const m = state.match;
  const opp = m.stones.filter((s) => s.team === 1 && inHouse(s))
    .sort((a, b) => distanceToTee(a) - distanceToTee(b))[0];
  const own = m.stones.filter((s) => s.team === 0 && s.alive && !inHouse(s))
    .sort((a, b) => distanceToTee(a) - distanceToTee(b))[0];
  switch (call) {
    case 'draw': return { x: 0, y: 0, r: SHEET.houseRadius };
    case 'guard': return { x: 0, y: -3.1, r: 1.25 };
    case 'raise': return own ? { x: own.x, y: own.y, r: 0.6 } : { x: 0, y: -2.4, r: 0.8 };
    default: return opp ? { x: opp.x, y: opp.y, r: 0.5 } : { x: 0, y: 0, r: 0.9 };
  }
}

function beginTurn() {
  const m = state.match;
  state.delivered = null;
  state.sweepMeter = 1;
  state.sweeping = false;
  if (m.finished) { state.phase = 'banner'; return; }
  const team = currentTeam();
  state.turnLabel = team === 0 ? 'your stone — call it, then throw' : `${state.skip.name} to throw`;
  if (team === 0) {
    state.phase = 'aim';
    state.callZone = callZoneFor(state.call);
    state.cameraY = -0.7;
  } else {
    state.phase = 'ai-wait';
    state.aiAt = performance.now() + 1000;
    state.callZone = null;
  }
}

function deliver(team, angle, speed, spin, kindLabel) {
  const m = state.match;
  state.beforeShot = m.stones.map((s) => ({ ...s }));
  const stone = makeStone(team, m.thrownByTeam[team] + 1, 0, SHEET.hackY);
  stone.vx = Math.sin(angle) * speed;
  stone.vy = Math.cos(angle) * speed;
  stone.spin = spin;
  stone.sweepable = true;
  stone.kindLabel = kindLabel;
  m.stones.push(stone);
  state.delivered = stone;
  state.sweepTeam = team;
  state.brushTrail = [];
  state.shotTrail = [];
  state.phase = 'sliding';
  state.preview = null;
}

function playerDeliver() {
  const angle = Math.atan2(state.aimX, 0 - SHEET.hackY);
  deliver(0, angle, state.power, state.spin, CALLS[state.call].label.toLowerCase());
}

function aiDeliver() {
  const shot = chooseShot(state.match, 1, state.skip);
  state.aiSweep = (shot.kind === 'draw' || shot.kind === 'guard') ? 0.65 : 0;
  state.message = `${state.skip.name} calls ${shot.kind}…`;
  deliver(1, shot.angle, shot.speed, shot.spin, shot.kind);
}

function settleShot() {
  const m = state.match;
  const stone = state.delivered;
  const team = stone.team;
  state.ghostTrail = state.shotTrail.slice();
  const violation = checkFgzViolation(m, state.beforeShot, team);
  let note = '';
  if (violation) {
    restoreAfterViolation(m, state.beforeShot, stone.id, team);
    note = 'Free-guard-zone violation — stone taken back, guard restored.';
    state.message = note;
  } else if (applyHogRule(m, stone)) {
    note = 'Hogged — short of the hog line, stone removed.';
    state.message = note;
  }
  const result = note || describeResult(state.beforeShot, m.stones, stone, team);
  let points = 0;
  if (team === 0 && !violation) {
    const made = judgeCall(state.call, state.beforeShot, m.stones, stone, 0);
    points = recordCallResult(state.ledger, state.call, made);
    state.message = made
      ? `Call made: ${CALLS[state.call].label} +${points} contract pts${state.ledger.streak > 1 ? ` (streak ${state.ledger.streak})` : ''}.`
      : `Call missed: ${CALLS[state.call].label}. ${result}.`;
    playChime(state.audio, made);
  }
  logShot(state.ledger, {
    end: m.end, stone: m.thrownThisEnd + 1, team,
    who: team === 0 ? 'You' : state.skip.name,
    call: team === 0 ? CALLS[state.call].label : null,
    kind: stone.kindLabel, result, points,
  });
  registerThrow(m, team);
  setRumble(state.audio, 0);
  state.sweeping = false;

  if (endComplete(m)) {
    const settled = settleEnd(m);
    const live = settled.team === null
      ? 'Blank end — hammer stays put.'
      : `${m.teams[settled.team].name} scores ${settled.points}.`;
    if (settled.finished) {
      const youWon = settled && m.winner === 0;
      if (youWon && state.skipIndex < SKIPS.length - 1) {
        state.progress.beaten[state.skipIndex] = true;
        state.progress.unlocked = Math.max(state.progress.unlocked, state.skipIndex + 1);
        saveProgress();
      }
      showBanner(
        youWon ? `You beat ${state.skip.name}!` : `${state.skip.name} takes the match`,
        `Final ${m.totals[0]}–${m.totals[1]} · contract ${state.ledger.contract} pts · ENTER for the ladder`,
        999999,
      );
      state.phase = 'banner';
    } else {
      showBanner(
        settled.extraEnd ? 'Tied — extra end!' : `End ${m.end - 1} settled`,
        `${live} Score ${m.totals[0]}–${m.totals[1]} · hammer: ${m.teams[m.hammer].name}`,
        2600,
      );
      state.phase = 'banner';
      state.bannerThen = () => { state.banner = null; beginTurn(); };
    }
    playChime(state.audio, settled.team === 0);
    return;
  }
  const live = liveCount(m.stones);
  if (live.team !== null) {
    state.turnLabel = `${m.teams[live.team].name} counting ${live.points}`;
  }
  beginTurn();
}

function showBanner(title, sub, ms) {
  state.banner = { title, sub };
  state.bannerUntil = performance.now() + ms;
}

function updatePreview() {
  if (state.phase !== 'aim') { state.preview = null; return; }
  const angle = Math.atan2(state.aimX, 0 - SHEET.hackY);
  const { trail } = simulateShot(state.match.stones, {
    team: 0, id: 97, angle, speed: state.power, spin: state.spin,
  });
  // Honest preview for the first part of the slide, then it fades out:
  // the rest is reading the ice and sweeping.
  state.preview = trail.filter((p) => p.y < -4.8);
}

function stepGame(dtMs) {
  const now = performance.now();
  if (state.screen !== 'play') return;
  if (state.phase === 'banner' && state.banner && now > state.bannerUntil && state.bannerThen) {
    const fn = state.bannerThen;
    state.bannerThen = null;
    fn();
  }
  if (state.phase === 'ai-wait' && now >= state.aiAt) aiDeliver();
  if (state.phase === 'aim') updatePreview();
  if (state.phase !== 'sliding') return;

  const team = state.delivered.team;
  const timeScale = team === 0 ? 1.7 : 3.1;
  state.accumulator += Math.min(dtMs, 100) / 1000 * timeScale;
  const wantSweep = team === 0
    ? (isSweepHeld(handlers) && state.sweepMeter > 0)
    : state.aiSweep > 0;
  state.sweeping = wantSweep && state.delivered.alive;
  if (state.sweeping && team === 0) {
    state.sweepMeter = Math.max(0, state.sweepMeter - dtMs / 1000 * 0.22);
    if (Math.random() < 0.3) playSwish(state.audio);
  } else if (team === 0) {
    state.sweepMeter = Math.min(1, state.sweepMeter + dtMs / 1000 * 0.08);
  }
  const sweep = state.sweeping ? (team === 0 ? 1 : state.aiSweep) : 0;
  const events = [];
  let guard = 0;
  while (state.accumulator >= STEP && guard < 240) {
    stepPhysics(state.match.stones, sweep, events);
    state.accumulator -= STEP;
    guard++;
  }
  for (const e of events) if (e.type === 'click') playClick(state.audio, e.force);
  const d = state.delivered;
  if (d.alive) {
    state.shotTrail.push({ x: d.x, y: d.y });
    if (state.sweeping) {
      state.brushTrail.push({ x: d.x, y: d.y + 0.55 });
      if (state.brushTrail.length > 90) state.brushTrail.shift();
    }
    setRumble(state.audio, Math.hypot(d.vx, d.vy));
    // Camera follows the stone, then settles on the house.
    const target = Math.max(-13, Math.min(-0.7, d.y + 1.2));
    state.cameraY += (target - state.cameraY) * 0.06;
  }
  if (!anyMoving(state.match.stones)) settleShot();
}

const handlers = {
  held: new Set(), mouseDown: false,
  onMouseMove(x, y) {
    if (state.screen === 'play' && state.phase === 'aim') {
      state.aimX = Math.max(-2.2, Math.min(2.2, (x - VIEW.rinkX) / VIEW.scale));
    }
  },
  onMouseDown(down) { handlers.mouseDown = down; },
  onAction(action, pressed) {
    if (!pressed) return;
    if (action === 'mute') { toggleMute(state.audio); return; }
    if (state.screen === 'ladder') {
      if (action === 'weight-up' && state.skipIndex > 0) state.skipIndex--;
      if (action === 'weight-down' && state.skipIndex < state.progress.unlocked) state.skipIndex++;
      if (action === 'confirm' || action === 'deliver') startMatch(state.skipIndex);
      return;
    }
    if (state.screen === 'ledger') {
      if (action === 'ledger' || action === 'back') state.screen = 'play';
      if (action === 'ghost') state.showGhost = !state.showGhost;
      return;
    }
    // play screen
    if (action === 'ledger') { state.screen = 'ledger'; return; }
    if (action === 'ghost') { state.showGhost = !state.showGhost; return; }
    if (state.phase === 'banner' && state.match.finished && (action === 'confirm' || action === 'deliver')) {
      state.banner = null;
      state.screen = 'ladder';
      return;
    }
    if (state.phase !== 'aim') return;
    const calls = Object.keys(CALLS);
    if (action.startsWith('call-')) {
      state.call = calls[Number(action.slice(5))];
      state.callZone = callZoneFor(state.call);
    }
    if (action === 'aim-left') state.aimX = Math.max(-2.2, state.aimX - 0.12);
    if (action === 'aim-right') state.aimX = Math.min(2.2, state.aimX + 0.12);
    if (action === 'weight-up') state.power = Math.min(9.5, state.power + 0.12);
    if (action === 'weight-down') state.power = Math.max(3.4, state.power - 0.12);
    if (action === 'turn-in') state.spin = 1;
    if (action === 'turn-out') state.spin = -1;
    if (action === 'deliver') playerDeliver();
  },
};
attachInput(canvas, handlers);

// Held-key aiming/weight for smooth control.
function pollHeld(dtMs) {
  if (state.screen !== 'play' || state.phase !== 'aim') return;
  const h = handlers.held;
  if (h.has('aim-left')) state.aimX = Math.max(-2.2, state.aimX - dtMs * 0.0016);
  if (h.has('aim-right')) state.aimX = Math.min(2.2, state.aimX + dtMs * 0.0016);
  if (h.has('weight-up')) state.power = Math.min(9.5, state.power + dtMs * 0.0011);
}

function frame(t) {
  const dt = state.lastTime ? t - state.lastTime : 16;
  state.lastTime = t;
  pollHeld(dt);
  stepGame(dt);
  if (state.screen === 'ladder') drawLadder(ctx, state);
  else if (state.screen === 'ledger') drawLedgerScreen(ctx, state);
  else drawPlay(ctx, state);
  requestAnimationFrame(frame);
}

// --- Screenshot scenes: real states staged through the same code paths.
function placeStone(team, id, x, y, angle) {
  const s = makeStone(team, id, x, y);
  s.angle = angle;
  state.match.stones.push(s);
  return s;
}

function stageCover() {
  startMatch(3); // Maren Holt, the percentage player
  const m = state.match;
  m.end = 7;
  m.scores = [[2, 0, 1, 0, 2, 0], [0, 1, 0, 2, 0, 2]];
  m.totals = [5, 5];
  m.hammer = 0;
  m.thrownThisEnd = 11;
  m.thrownByTeam = [5, 6];
  placeStone(1, 1, -0.85, -3.1, 0.4); // her guard
  placeStone(0, 1, 0.72, -2.55, 2.1); // your guard
  placeStone(1, 2, -0.32, -0.55, 1.2);
  placeStone(0, 2, 0.18, -0.18, 5.4); // shot rock, yours
  placeStone(1, 3, 0.52, 0.34, 3.0);
  placeStone(0, 3, -0.78, 0.62, 0.9);
  placeStone(1, 4, 1.05, -0.95, 4.4);
  placeStone(0, 4, -1.25, -1.15, 2.8);
  placeStone(1, 5, 0.05, 1.15, 1.7);
  placeStone(0, 5, 1.35, 0.75, 6.0);
  placeStone(1, 6, -0.15, -1.55, 0.2);
  state.call = 'takeout';
  state.callZone = callZoneFor('takeout');
  state.power = speedForDistance(31);
  state.aimX = 0.1;
  state.spin = 1;
  // The brush trail of the stone that just curled in behind the guard.
  state.brushTrail = [];
  for (let i = 0; i <= 26; i++) {
    const t = i / 26;
    state.brushTrail.push({
      x: -1.15 + t * 1.05 + Math.sin(t * 2.4) * 0.16,
      y: -6.1 + t * 4.35,
    });
  }
  state.sweepTeam = 0;
  state.sweeping = true;
  state.sweepMeter = 0.62;
  state.message = 'Call made: DRAW +18 contract pts (streak 3).';
  state.ledger.contract = 142;
  state.ledger.made = 9; state.ledger.called = 13;
  state.ledger.streak = 3; state.ledger.bestStreak = 4;
  const rows = [
    [6, 14, 1, 'Maren Holt', null, 'draw', 'counting, 0.44 m from tee', 0],
    [6, 15, 0, 'You', 'FREEZE', 'freeze', 'counting, 0.21 m from tee', 36],
    [6, 16, 1, 'Maren Holt', null, 'takeout', 'stone removed', 0],
    [7, 8, 0, 'You', 'GUARD', 'guard', 'guard up', 12],
    [7, 9, 1, 'Maren Holt', null, 'draw', 'counting, 0.87 m from tee', 0],
    [7, 10, 0, 'You', 'DRAW', 'draw', 'counting, 0.18 m from tee', 18],
    [7, 11, 1, 'Maren Holt', null, 'guard', 'guard up', 0],
  ];
  for (const [end, stone, team, who, call, kind, result, points] of rows) {
    logShot(state.ledger, { end, stone, team, who, call, kind, result, points });
  }
  state.phase = 'aim';
  state.turnLabel = 'your stone — hammer in hand, tied 5–5';
  state.cameraY = -0.85;
}

function stageAim() {
  startMatch(1);
  const m = state.match;
  m.end = 2;
  m.scores = [[1], [0]];
  m.totals = [1, 0];
  m.hammer = 1;
  m.thrownThisEnd = 4;
  m.thrownByTeam = [2, 2];
  placeStone(1, 1, -0.5, -3.3, 0.7);
  placeStone(0, 1, 0.45, -0.5, 2.4);
  placeStone(1, 2, -0.2, 0.55, 4.1);
  placeStone(0, 2, 0.95, -2.7, 5.2);
  state.call = 'draw';
  state.callZone = callZoneFor('draw');
  state.power = speedForDistance(24.4);
  state.aimX = -0.85;
  state.spin = 1;
  state.phase = 'aim';
  state.turnLabel = 'your stone — draw around her guard';
  state.cameraY = -3.55;
  state.message = 'In-turn curls right as it slows. Sweep to bend it further.';
  state.ledger.contract = 34;
  state.ledger.made = 3; state.ledger.called = 4;
  state.ledger.streak = 2; state.ledger.bestStreak = 2;
  logShot(state.ledger, { end: 2, stone: 3, team: 1, who: 'Bram Kettler', call: null, kind: 'takeout', result: 'stone removed', points: 0 });
  logShot(state.ledger, { end: 2, stone: 4, team: 0, who: 'You', call: 'GUARD', kind: 'guard', result: 'guard up', points: 12 });
}

function stageLedger() {
  stageCover();
  const earlier = [
    [5, 9, 0, 'You', 'TAKEOUT', 'takeout', 'stone removed', 18],
    [5, 10, 1, 'Maren Holt', null, 'freeze', 'counting, 0.31 m from tee', 0],
    [5, 11, 0, 'You', 'DRAW', 'draw', 'counting, 0.52 m from tee', 10],
    [5, 12, 1, 'Maren Holt', null, 'guard', 'guard up', 0],
    [5, 13, 0, 'You', 'RAISE', 'raise', 'counting, 0.44 m from tee', 22],
    [5, 14, 1, 'Maren Holt', null, 'takeout', 'stone removed', 0],
    [5, 15, 0, 'You', 'GUARD', 'guard', 'guard up', 12],
    [5, 16, 1, 'Maren Holt', null, 'draw', 'counting, 0.16 m from tee', 0],
    [6, 5, 1, 'Maren Holt', null, 'guard', 'guard up', 0],
    [6, 6, 0, 'You', 'PEEL', 'peel', 'through the house', 0],
    [6, 7, 1, 'Maren Holt', null, 'draw', 'counting, 0.63 m from tee', 0],
    [6, 8, 0, 'You', 'FREEZE', 'freeze', 'counting, 0.38 m from tee', 24],
    [6, 9, 1, 'Maren Holt', null, 'raise', 'rests wide', 0],
    [6, 10, 0, 'You', 'DRAW', 'draw', 'counting, 0.29 m from tee', 10],
    [6, 11, 1, 'Maren Holt', null, 'takeout', 'stone removed', 0],
    [6, 12, 0, 'You', 'GUARD', 'guard', 'guard up', 12],
    [6, 13, 1, 'Maren Holt', null, 'freeze', 'counting, 0.57 m from tee', 0],
  ];
  const rows = earlier.map(([end, stone, team, who, call, kind, result, points]) =>
    ({ end, stone, team, who, call, kind, result, points }));
  state.ledger.rows = rows.concat(state.ledger.rows);
  state.screen = 'ledger';
}

const scene = params.get('scene');
if (scene === 'cover') stageCover();
else if (scene === 'aim') stageAim();
else if (scene === 'ledger') stageLedger();
else if (scene === 'ladder') {
  state.progress = { unlocked: 2, beaten: [true, true, false, false, false] };
  state.skipIndex = 2;
  state.screen = 'ladder';
} else {
  state.skipIndex = Math.min(state.progress.unlocked, SKIPS.length - 1);
}
requestAnimationFrame(frame);
