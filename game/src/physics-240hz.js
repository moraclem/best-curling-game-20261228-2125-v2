// Fixed-timestep stone physics: 240 Hz integration, curl that grows as a
// stone slows, elastic stone-on-stone collisions, sweeping that both
// stretches the slide and bends the line. Pure functions, no DOM, so the
// AI search and the headless tests run the exact same ice as the player.

export const SHEET = {
  halfWidth: 2.375, // metres from centre line to each side board
  houseRadius: 1.83,
  stoneRadius: 0.145,
  hogY: -6.4, // hog line, metres short of the tee
  backY: 2.6, // stones resting past here are out
  hackY: -24, // delivery point
  teeY: 0,
};

export const PHYSICS_HZ = 240;
export const STEP = 1 / PHYSICS_HZ;

const ICE_FRICTION = 0.92; // m/s^2 of straight-line deceleration
const CURL_GAIN = 0.115; // lateral accel at full curl, scaled by spin
const RESTITUTION = 0.93; // granite on granite keeps most of the energy
const STOP_SPEED = 0.012;

export function makeStone(team, id, x, y) {
  return {
    team, id, x, y,
    vx: 0, vy: 0, spin: 0,
    alive: true, moving: false, touched: false,
    angle: Math.random() * Math.PI * 2,
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s }));
}

export function speedOf(s) {
  return Math.hypot(s.vx, s.vy);
}

// One 240 Hz tick. `sweep` is 0..1 brush pressure on the moving stone:
// it polishes the ice ahead of the stone, so friction drops and the curl
// bites harder, which is what visibly bends a swept line.
export function stepPhysics(stones, sweep = 0, events = null) {
  for (const s of stones) {
    if (!s.alive) continue;
    const sp = speedOf(s);
    if (sp <= STOP_SPEED) {
      if (s.moving) { s.moving = false; s.vx = 0; s.vy = 0; }
      continue;
    }
    s.moving = true;
    const ux = s.vx / sp, uy = s.vy / sp;
    const swept = s.sweepable ? sweep : 0;
    const friction = ICE_FRICTION * (1 - 0.38 * swept);
    // Curl: a rotating stone drifts sideways, harder as it slows down.
    const slowFactor = Math.max(0.42, 1.35 - sp / 3.2);
    const curl = CURL_GAIN * s.spin * slowFactor * (1 + 3.1 * swept);
    // Lateral direction is perpendicular to travel, signed by the turn:
    // an in-turn (spin +1, clockwise from above) curls to the right.
    const lx = uy, ly = -ux;
    s.vx += (-ux * friction + lx * curl) * STEP;
    s.vy += (-uy * friction + ly * curl) * STEP;
    s.x += s.vx * STEP;
    s.y += s.vy * STEP;
    s.angle += s.spin * STEP * 0.9;
    if (speedOf(s) <= STOP_SPEED) { s.vx = 0; s.vy = 0; s.moving = false; }
  }
  collide(stones, events);
  for (const s of stones) {
    if (!s.alive) continue;
    if (Math.abs(s.x) > SHEET.halfWidth + SHEET.stoneRadius || s.y > SHEET.backY) {
      s.alive = false; s.moving = false; s.vx = 0; s.vy = 0;
      if (events) events.push({ type: 'out', stone: s });
    }
  }
}

function collide(stones, events) {
  const minDist = SHEET.stoneRadius * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (!a.alive) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (!b.alive) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= minDist * minDist || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, ny = dy / d;
      // Separate the overlap so stones never interpenetrate on screen.
      const push = (minDist - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      // Equal masses: swap the normal components, scaled by restitution.
      const avn = a.vx * nx + a.vy * ny;
      const bvn = b.vx * nx + b.vy * ny;
      const rel = avn - bvn;
      if (rel <= 0) continue;
      const impulse = rel * (1 + RESTITUTION) / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      a.touched = true; b.touched = true;
      if (speedOf(a) > STOP_SPEED) a.moving = true;
      if (speedOf(b) > STOP_SPEED) b.moving = true;
      if (events) events.push({ type: 'click', a, b, force: rel });
    }
  }
}

export function anyMoving(stones) {
  return stones.some((s) => s.alive && speedOf(s) > STOP_SPEED);
}

// Run a delivery to rest on a cloned sheet. Used by the AI search, the
// aim preview and the tests. Returns the settled clone plus diagnostics.
export function simulateShot(stones, delivery, maxSeconds = 16) {
  const sim = cloneStones(stones);
  const thrown = makeStone(delivery.team, delivery.id ?? 99, 0, SHEET.hackY);
  thrown.vx = Math.sin(delivery.angle) * delivery.speed;
  thrown.vy = Math.cos(delivery.angle) * delivery.speed;
  thrown.spin = delivery.spin;
  thrown.sweepable = true;
  sim.push(thrown);
  const events = [];
  const trail = [];
  const ticks = Math.floor(maxSeconds * PHYSICS_HZ);
  for (let t = 0; t < ticks; t++) {
    stepPhysics(sim, delivery.sweep ?? 0, events);
    if (t % 12 === 0 && thrown.alive) trail.push({ x: thrown.x, y: thrown.y });
    if (!anyMoving(sim)) break;
  }
  return { stones: sim, thrown, events, trail };
}

// Speed that carries a stone from the hack to a target distance on clean
// ice, from v = sqrt(2 a d). The delivery slider is labelled in these
// weight bands so the weight a player sets matches the shot they called.
export function speedForDistance(distance) {
  return Math.sqrt(2 * ICE_FRICTION * Math.max(0, distance));
}

export const WEIGHT_BANDS = [
  { name: 'GUARD', toY: -4.6, color: '#7fd4c1' },
  { name: 'DRAW', toY: 0.1, color: '#ffd166' },
  { name: 'HACK', toY: 1.9, color: '#f4a261' },
  { name: 'TAKEOUT', toY: 6.5, color: '#ef476f' },
  { name: 'PEEL', toY: 12, color: '#c77dff' },
];

export function weightBandFor(speed) {
  const restY = SHEET.hackY + (speed * speed) / (2 * ICE_FRICTION);
  for (const band of WEIGHT_BANDS) if (restY <= band.toY) return band;
  return WEIGHT_BANDS[WEIGHT_BANDS.length - 1];
}

export function distanceToTee(s) {
  return Math.hypot(s.x, s.y - SHEET.teeY);
}

export function inHouse(s) {
  return s.alive && distanceToTee(s) - SHEET.stoneRadius <= SHEET.houseRadius;
}

export function inFreeGuardZone(s) {
  return s.alive && !inHouse(s) && s.y > SHEET.hogY && s.y < SHEET.teeY
    && Math.abs(s.x) <= SHEET.houseRadius;
}
