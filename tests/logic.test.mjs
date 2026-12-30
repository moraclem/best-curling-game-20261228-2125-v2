// Headless logic tests: physics, match rules, called shots, and full
// AI-vs-AI 8-end matches through the same modules the browser runs.
import assert from 'node:assert';
import { SHEET, makeStone, simulateShot, speedForDistance, inHouse } from '../game/src/physics-240hz.js';
import { newMatch, teamToThrow, endComplete, settleEnd, scoreEnd, registerThrow, checkFgzViolation } from '../game/src/match-rules.js';
import { SKIPS, chooseShot } from '../game/src/ai-skips.js';
import { judgeCall, newLedger, recordCallResult } from '../game/src/shot-ledger.js';

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log('ok -', name); };

check('draw weight rests near the tee', () => {
  const { thrown } = simulateShot([], { team: 0, angle: 0, speed: speedForDistance(24.1), spin: 0 });
  assert.ok(Math.abs(thrown.y) < 0.6, `rested at y=${thrown.y}`);
});

check('in-turn curls right, out-turn curls left, curl grows late', () => {
  const inTurn = simulateShot([], { team: 0, angle: 0, speed: speedForDistance(24.1), spin: 1 }).thrown;
  const outTurn = simulateShot([], { team: 0, angle: 0, speed: speedForDistance(24.1), spin: -1 }).thrown;
  assert.ok(inTurn.x > 0.25, `in-turn x=${inTurn.x}`);
  assert.ok(outTurn.x < -0.25, `out-turn x=${outTurn.x}`);
});

check('sweeping extends the slide and bends the line further', () => {
  const plain = simulateShot([], { team: 0, angle: 0, speed: speedForDistance(23), spin: 1 }).thrown;
  const swept = simulateShot([], { team: 0, angle: 0, speed: speedForDistance(23), spin: 1, sweep: 1 }).thrown;
  assert.ok(swept.y > plain.y + 0.8, `swept ${swept.y} vs plain ${plain.y}`);
  assert.ok(swept.x > plain.x + 0.15, `bend ${swept.x} vs ${plain.x}`);
});

check('takeout weight removes a house stone and stays in play', () => {
  const target = makeStone(1, 1, 0, 0);
  const { stones, thrown } = simulateShot([target], {
    team: 0, angle: 0, speed: speedForDistance(24 + 7), spin: 0.2,
  });
  const after = stones.find((s) => s.team === 1);
  assert.ok(!after.alive || !inHouse(after), 'target still counting');
  assert.ok(thrown.alive, 'shooter left the sheet');
});

check('scoring counts only stones closer than the best opponent', () => {
  const stones = [
    makeStone(0, 1, 0.1, 0), makeStone(0, 2, 0.4, 0.2),
    makeStone(1, 1, 0.9, 0), makeStone(0, 3, 1.4, 0),
  ];
  const { team, points } = scoreEnd(stones);
  assert.equal(team, 0);
  assert.equal(points, 2);
});

check('hammer alternates throws and passes to the team scored against', () => {
  const m = newMatch('You', 'AI');
  assert.equal(teamToThrow(m), 1, 'non-hammer leads off');
  registerThrow(m, 1);
  assert.equal(teamToThrow(m), 0, 'hammer throws second, and last');
  m.stones = [makeStone(1, 1, 0.2, 0)];
  m.thrownThisEnd = 16;
  settleEnd(m);
  assert.equal(m.hammer, 0, 'AI scored, player keeps hammer');
  assert.equal(m.totals[1], 1);
});

check('blank end keeps the hammer', () => {
  const m = newMatch('You', 'AI');
  m.hammer = 1;
  m.stones = [];
  m.thrownThisEnd = 16;
  settleEnd(m);
  assert.equal(m.hammer, 1);
});

check('free guard zone violation is detected on the first five stones', () => {
  const m = newMatch('You', 'AI');
  m.thrownThisEnd = 3;
  const guard = makeStone(1, 1, 0, -3);
  const before = [{ ...guard }];
  m.stones = [{ ...guard, alive: false }];
  assert.ok(checkFgzViolation(m, before, 0), 'removal not flagged');
  m.thrownThisEnd = 6;
  assert.equal(checkFgzViolation(m, before, 0), null, 'late removal must be legal');
});

check('called shots judge and pay with streak multiplier', () => {
  const ledger = newLedger();
  const before = [];
  const delivered = makeStone(0, 1, 0.2, 0);
  assert.ok(judgeCall('draw', before, [delivered], delivered, 0));
  const p1 = recordCallResult(ledger, 'draw', true);
  const p2 = recordCallResult(ledger, 'draw', true);
  assert.ok(p2 > p1, 'streak should pay more');
  recordCallResult(ledger, 'draw', false);
  assert.equal(ledger.streak, 0);
});

check('full AI-vs-AI match completes 8 ends with a winner', () => {
  const m = newMatch('Skip A', 'Skip B');
  let guard = 0;
  while (!m.finished && guard++ < 40) {
    while (!endComplete(m)) {
      const team = teamToThrow(m);
      const shot = chooseShot(m, team, SKIPS[team === 0 ? 2 : 4]);
      const { stones } = simulateShot(m.stones, { ...shot, team, id: m.thrownByTeam[team] + 1 });
      m.stones = stones;
      registerThrow(m, team);
    }
    settleEnd(m);
  }
  assert.ok(m.finished, 'match never finished');
  assert.ok(m.scores[0].length >= 8, `only ${m.scores[0].length} ends`);
  assert.notEqual(m.totals[0], m.totals[1]);
  console.log(`   final ${m.totals[0]}-${m.totals[1]} over ${m.scores[0].length} ends, winner team ${m.winner}`);
});

console.log(`\n${passed} tests passed`);
