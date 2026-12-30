// Called shots and the replay ledger. Before each of your stones you
// call the shot — draw, guard, takeout, freeze, raise or peel — against
// a gold target zone. Making the call banks contract points at a risk
// multiplier; a streak of made calls pays more. Every stone thrown by
// either skip lands in the ledger, and the last shot's ghost trail can
// be replayed over the sheet.

import { inHouse, inFreeGuardZone, distanceToTee } from './physics-240hz.js';

export const CALLS = {
  draw: { label: 'DRAW', risk: 1, blurb: 'Rest in the house' },
  guard: { label: 'GUARD', risk: 1.2, blurb: 'Rest in the zone' },
  takeout: { label: 'TAKEOUT', risk: 1.8, blurb: 'Remove shot rock, stay' },
  freeze: { label: 'FREEZE', risk: 2.4, blurb: 'Stop touching their stone' },
  raise: { label: 'RAISE', risk: 2.2, blurb: 'Tap your own stone into counting' },
  peel: { label: 'PEEL', risk: 2.6, blurb: 'Both stones leave the sheet' },
};

export function newLedger() {
  return { rows: [], contract: 0, streak: 0, bestStreak: 0, made: 0, called: 0 };
}

// Judge a called shot after the stones settle. `before`/`after` are the
// stone lists around the delivery; `delivered` is the thrown stone.
export function judgeCall(call, before, after, delivered, team) {
  if (!call || !delivered) return false;
  const oppBefore = before.filter((s) => s.team !== team && inHouse(s))
    .sort((a, b) => distanceToTee(a) - distanceToTee(b))[0];
  const oppAfter = oppBefore
    ? after.find((s) => s.id === oppBefore.id && s.team === oppBefore.team)
    : null;
  switch (call) {
    case 'draw': return inHouse(delivered);
    case 'guard': return inFreeGuardZone(delivered);
    case 'takeout':
      return !!oppBefore && (!oppAfter || !oppAfter.alive || !inHouse(oppAfter)) && delivered.alive;
    case 'peel':
      return !!oppBefore && (!oppAfter || !oppAfter.alive) && !delivered.alive;
    case 'freeze': {
      if (!oppAfter || !delivered.alive) return false;
      // Touching distance is 0.29 m centre to centre; allow a hand's
      // breadth of daylight and the freeze still counts as made.
      return Math.hypot(delivered.x - oppAfter.x, delivered.y - oppAfter.y) < 0.44;
    }
    case 'raise': {
      const ownBefore = before.filter((s) => s.team === team && s.alive);
      return ownBefore.some((old) => {
        const now = after.find((s) => s.id === old.id && s.team === old.team);
        return now && inHouse(now) && distanceToTee(now) < distanceToTee(old) - 0.15;
      });
    }
    default: return false;
  }
}

export function recordCallResult(ledger, call, made) {
  ledger.called += 1;
  if (!made) { ledger.streak = 0; return 0; }
  ledger.made += 1;
  ledger.streak += 1;
  ledger.bestStreak = Math.max(ledger.bestStreak, ledger.streak);
  const points = Math.round(10 * CALLS[call].risk * (1 + 0.25 * (ledger.streak - 1)));
  ledger.contract += points;
  return points;
}

export function logShot(ledger, row) {
  ledger.rows.push(row);
  if (ledger.rows.length > 220) ledger.rows.shift();
}

export function describeResult(before, after, delivered, team) {
  if (!delivered || !delivered.alive) return 'through the house';
  if (inHouse(delivered)) return `counting, ${distanceToTee(delivered).toFixed(2)} m from tee`;
  if (inFreeGuardZone(delivered)) return 'guard up';
  const removed = before.filter((s) => s.team !== team && s.alive)
    .some((old) => {
      const now = after.find((s) => s.id === old.id && s.team === old.team);
      return !now || !now.alive;
    });
  if (removed) return 'stone removed';
  return 'rests wide';
}
