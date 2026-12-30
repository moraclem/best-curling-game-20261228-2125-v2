// Match rules for a full regulation game: 8 ends, 16 stones an end,
// hammer to the team that did not score, blank ends keep the hammer,
// free-guard-zone protection on the first five stones, an extra end
// when the score is tied after eight.

import { SHEET, inHouse, inFreeGuardZone, distanceToTee, cloneStones } from './physics-240hz.js';

export const ENDS = 8;
export const STONES_PER_TEAM = 8;
export const FGZ_PROTECTED_STONES = 5; // first five stones of the end

export function newMatch(playerName, aiName) {
  return {
    teams: [
      { name: playerName, short: 'YOU', color: '#e63946', handle: '#ff5964' },
      { name: aiName, short: 'AI', color: '#f2b705', handle: '#ffd23f' },
    ],
    end: 1,
    hammer: 0, // team index holding last stone; player starts with it
    scores: [[], []], // per-end points, by team
    totals: [0, 0],
    stones: [],
    thrownThisEnd: 0,
    thrownByTeam: [0, 0],
    finished: false,
    winner: null,
    extraEnd: false,
  };
}

// Stones alternate; the hammer team throws last, so it throws the even
// stones of the end (2nd, 4th, ... 16th) and the other team leads off.
export function teamToThrow(match) {
  const lead = 1 - match.hammer;
  return match.thrownThisEnd % 2 === 0 ? lead : match.hammer;
}

export function stonesLeftInEnd(match) {
  return STONES_PER_TEAM * 2 - match.thrownThisEnd;
}

export function endComplete(match) {
  return match.thrownThisEnd >= STONES_PER_TEAM * 2;
}

// Score the house: only one team scores, one point per stone closer to
// the tee than the opponent's best.
export function scoreEnd(stones) {
  const counting = stones.filter(inHouse)
    .sort((a, b) => distanceToTee(a) - distanceToTee(b));
  if (counting.length === 0) return { team: null, points: 0, counting: [] };
  const team = counting[0].team;
  let points = 0;
  for (const s of counting) {
    if (s.team !== team) break;
    points++;
  }
  return { team, points, counting: counting.slice(0, points) };
}

// Who is shot rock right now, and how many they are counting.
export function liveCount(stones) {
  const { team, points } = scoreEnd(stones);
  return { team, points };
}

export function settleEnd(match) {
  const { team, points } = scoreEnd(match.stones);
  match.scores[0].push(team === 0 ? points : 0);
  match.scores[1].push(team === 1 ? points : 0);
  if (team !== null) {
    match.totals[team] += points;
    match.hammer = 1 - team; // scored against you: you get last stone
  }
  // Blank end: hammer stays where it was.
  const regulationDone = match.end >= ENDS && !match.extraEnd;
  if (regulationDone && match.totals[0] === match.totals[1]) {
    match.extraEnd = true;
    match.end = ENDS + 1;
    match.stones = [];
    match.thrownThisEnd = 0;
    match.thrownByTeam = [0, 0];
    return { team, points, extraEnd: true, finished: false };
  }
  if (match.end >= ENDS) {
    match.finished = true;
    match.winner = match.totals[0] > match.totals[1] ? 0 : 1;
    return { team, points, extraEnd: false, finished: true };
  }
  match.end += 1;
  match.stones = [];
  match.thrownThisEnd = 0;
  match.thrownByTeam = [0, 0];
  return { team, points, extraEnd: false, finished: false };
}

// Free guard zone: while the first five stones are being thrown, an
// opponent guard sitting in the zone may not be removed from play. A
// violating shot is taken back: stones return to where they were and
// the delivered stone is removed.
export function fgzProtectedStones(match, throwingTeam) {
  if (match.thrownThisEnd >= FGZ_PROTECTED_STONES) return [];
  return match.stones.filter((s) => s.team !== throwingTeam && inFreeGuardZone(s));
}

export function snapshotStones(match) {
  return cloneStones(match.stones);
}

export function checkFgzViolation(match, before, throwingTeam) {
  // thrownThisEnd counts stones already thrown before this delivery, so
  // the sixth stone (thrownThisEnd 5) may legally remove a guard.
  if (match.thrownThisEnd >= FGZ_PROTECTED_STONES) return null;
  for (const old of before) {
    if (old.team === throwingTeam || !inFreeGuardZone(old)) continue;
    const now = match.stones.find((s) => s.id === old.id && s.team === old.team);
    if (!now || !now.alive) return old;
  }
  return null;
}

export function restoreAfterViolation(match, before, deliveredId, throwingTeam) {
  match.stones = cloneStones(before);
  return { removedStone: deliveredId, team: throwingTeam };
}

// A delivered stone that stops short of the hog line without touching
// anything is hogged and comes off. One that clipped a stone stays.
export function applyHogRule(match, delivered) {
  if (!delivered || !delivered.alive) return false;
  if (delivered.y + SHEET.stoneRadius < SHEET.hogY && !delivered.touched) {
    delivered.alive = false;
    return true;
  }
  return false;
}

export function registerThrow(match, team) {
  match.thrownThisEnd += 1;
  match.thrownByTeam[team] += 1;
}
