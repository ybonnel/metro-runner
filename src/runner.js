export const RULES = Object.freeze({
  laneWidth: 3.45, roof: 3, rampLength: 8, trainLength: 13.5, movingLength: 16.5,
  barrierTop: .88, gantryBottom: 1.09, initialSpeed: 13.5, maxSpeed: 38,
});

const gravity = 30;
const lengths = {
  train: RULES.trainLength / 2, moving: RULES.movingLength / 2, barrier: .23, gantry: .17,
};
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const trackX = lane => lane * RULES.laneWidth;
const obstacle = (kind, lane, at, extra) => ({ kind, lane, at, ...extra });
const pickup = (kind, lane, at, y = .96) => ({ kind, lane, at, y, x: trackX(lane) });

function coins(state, lane, at, count, spacing = 2, path = () => .92) {
  for (let i = 0; i < count; i++) state.entities.push(pickup('coin', lane, at + i * spacing, path(i)));
}

function roofPath(state, lane, at) {
  const end = at + RULES.rampLength;
  state.entities.push(obstacle('ramp', lane, at + RULES.rampLength / 2));
  state.entities.push(obstacle('train', lane, end + RULES.trainLength / 2, { roofAccess: true }));
  coins(state, lane, at + 1, 4, 2, i => .92 + (1 + i * 2) / RULES.rampLength * RULES.roof);
  coins(state, lane, end + 1.6, 6, 2, () => RULES.roof + .92);
}

function opening(state) {
  coins(state, 0, 9, 9, 2.7);
  state.entities.push(obstacle('train', 1, 25), obstacle('barrier', 0, 45),
    obstacle('gantry', -1, 84), obstacle('moving', 1, 137));
  coins(state, 0, 40, 5, 2.5, i => .91 + Math.sin(i * Math.PI / 4) * 1.28);
  coins(state, -1, 74, 5, 2.4);
  roofPath(state, 1, 58);
  state.entities.push(pickup('shield', 0, 94));
}

function extend(state) {
  while (state.spawnAt < state.distance + 164) {
    const at = state.spawnAt;
    const lane = Math.floor(state.random() * 3) - 1;
    const other = (lane + (state.random() < .5 ? 1 : 2) + 1) % 3 - 1;
    const pattern = state.pattern++ % 6;
    if (pattern === 0) {
      state.entities.push(obstacle('barrier', lane, at + 9), obstacle('train', other, at + 17));
      coins(state, lane, at + 2, 6, 2.8, i => .9 + Math.sin(i * Math.PI / 5) * 1.23);
    } else if (pattern === 1) {
      roofPath(state, lane, at);
      coins(state, other, at + 5, 6);
    } else if (pattern === 2) {
      state.entities.push(obstacle('gantry', lane, at + 12), obstacle('barrier', other, at + 25));
      coins(state, lane, at + 1, 5);
      if (state.mode !== 'nocoin') state.entities.push(pickup('magnet', other, at + 7));
    } else if (pattern === 3) {
      state.entities.push(obstacle('moving', lane, at + 37));
      coins(state, other, at + 2, 9);
    } else if (pattern === 4) {
      state.entities.push(obstacle('train', lane, at + 10), obstacle('gantry', other, at + 24));
      coins(state, 0, at + 23, 4);
    } else {
      state.entities.push(obstacle('barrier', lane, at + 9), obstacle('barrier', other, at + 24));
      coins(state, lane, at + 4, 6, 2, i => .9 + Math.sin(i * Math.PI / 5) * 1.23);
      state.entities.push(pickup('shield', 0, at + 31));
    }
    state.spawnAt += pattern === 1 ? 51 : 45;
  }
}

export function createRun(random = Math.random, mode = 'classic') {
  const state = {
    random, mode, phase: 'ready', elapsed: 0, distance: 0, speed: RULES.initialSpeed,
    lane: 0, x: 0, y: 0, floor: 0, vy: 0, slide: 0, lean: 0,
    score: 0, coins: 0, points: 0, combo: 0, comboTime: 0,
    magnet: 0, shield: 0, invulnerable: 0, spawnAt: 111, pattern: 0, entities: [],
  };
  opening(state);
  extend(state);
  return state;
}

export function command(state, action) {
  if (state.phase !== 'playing') return false;
  if (action === 'left' || action === 'right') {
    const next = clamp(state.lane + (action === 'left' ? -1 : 1), -1, 1);
    if (next === state.lane) return false;
    state.lane = next;
    return true;
  }
  if (action === 'jump' && state.y <= state.floor + .045 && state.vy <= 0) {
    state.slide = 0;
    state.vy = 9.65;
    return true;
  }
  if (action === 'down') {
    if (state.y > state.floor + .045 || state.vy > 0) state.vy = -19;
    else state.slide = .83;
    return true;
  }
  return false;
}

function terrain(state) {
  let floor = 0;
  for (const entity of state.entities) {
    if (Math.abs(state.x - trackX(entity.lane)) > 1.16) continue;
    const ahead = state.distance - entity.at;
    if (entity.kind === 'ramp' && Math.abs(ahead) <= RULES.rampLength / 2) {
      floor = Math.max(floor, (ahead / RULES.rampLength + .5) * RULES.roof);
    } else if (entity.kind === 'train' && Math.abs(ahead) <= lengths.train && state.y >= RULES.roof - .24) {
      floor = RULES.roof;
    }
  }
  return floor;
}

function reward(state, entity, event, events) {
  entity.hidden = true;
  if (event === 'coin') {
    state.coins++;
    state.points += 15;
  } else if (event === 'magnet') {
    state.magnet = 10;
  } else {
    state.shield = 12;
  }
  events.push(event);
}

export function advance(state, dt) {
  const events = [];
  if (state.phase !== 'playing' || !Number.isFinite(dt) || dt <= 0) return events;
  state.elapsed += dt;
  state.speed = Math.min(RULES.maxSpeed, RULES.initialSpeed + state.distance * .021);
  const previousDistance = state.distance;
  const previousX = state.x;
  state.distance += state.speed * dt;
  state.x += (trackX(state.lane) - state.x) * (1 - Math.exp(-16 * dt));
  state.lean += (clamp((state.x - previousX) / dt / 17, -1, 1) - state.lean) * (1 - Math.exp(-11 * dt));
  for (const timer of ['slide', 'shield', 'magnet', 'comboTime', 'invulnerable']) {
    state[timer] = Math.max(0, state[timer] - dt);
  }
  if (!state.comboTime) state.combo = 0;

  const previousFloor = state.floor;
  state.floor = terrain(state);
  if (state.vy <= 0 && state.y < state.floor + .05) {
    state.y = state.floor;
    state.vy = 0;
  } else if (state.vy !== 0 || state.y > state.floor + .002 || previousFloor > state.floor) {
    state.y += state.vy * dt - gravity * dt * dt / 2;
    state.vy -= gravity * dt;
    if (state.y <= state.floor) {
      state.y = state.floor;
      state.vy = 0;
    }
  }

  for (const entity of state.entities) {
    if (entity.hidden) continue;
    const previousAt = entity.at;
    if (entity.kind === 'moving' && entity.at - state.distance < 85) entity.at -= (5 + state.speed * .18) * dt;
    const dz = entity.at - state.distance, previousZ = previousAt - previousDistance;
    const dx = Math.abs(state.x - (entity.x ?? trackX(entity.lane)));
    const half = lengths[entity.kind];
    if (half !== undefined) {
      const train = entity.kind === 'train' || entity.kind === 'moving';
      const safeHeight = train ? RULES.roof - .04 : entity.kind === 'barrier' ? RULES.barrierTop + .03 : 2.15;
      const overlap = dx < (train ? 1.35 : 1.17) && dz <= half + .29 && previousZ >= -half - .29;
      const mounting = entity.roofAccess && state.floor > RULES.roof - .25 && dz > half;
      const under = entity.kind === 'gantry' && state.slide > 0 && state.y < .11;
      if (overlap && state.y < safeHeight && !mounting && !under && !entity.absorbed && !state.invulnerable) {
        if (state.shield > 0) {
          state.shield = 0;
          state.invulnerable = .85;
          entity.absorbed = true;
          events.push('block');
        } else {
          state.phase = 'over';
          events.push('crash');
          break;
        }
      }
      if (!entity.passed && dz < -half - .33) {
        entity.passed = true;
        if (!entity.absorbed && dx >= 1.17 && dx < 3.64 && state.y < 3.25) {
          state.combo = Math.min(8, state.combo + 1);
          state.comboTime = 4;
          state.points += 25 * state.combo;
          events.push('near');
        }
      }
    } else if (entity.kind !== 'ramp') {
      if (entity.kind === 'coin' && state.magnet > 0 && Math.abs(dz) < 8 && Math.abs(entity.y - state.y) < 4.5) {
        const pull = 1 - Math.exp(-8 * dt);
        entity.x += (state.x - entity.x) * pull;
        entity.y += (state.y + .87 - entity.y) * pull;
        entity.at += (state.distance - entity.at) * pull;
      }
      if (Math.abs(entity.at - state.distance) < .68 && Math.abs(state.x - entity.x) < .71 &&
          Math.abs(state.y + (state.slide > 0 ? .46 : .9) - entity.y) < .86) {
        if (entity.kind === 'coin' && state.mode === 'nocoin') {
          entity.hidden = true;
          state.phase = 'over';
          events.push('coin-hit');
          break;
        }
        reward(state, entity, entity.kind, events);
      }
    }
  }
  state.score = Math.floor(state.distance * 2.4) + state.points;
  state.entities = state.entities.filter(entity => !entity.hidden && entity.at >= state.distance - 20);
  if (state.phase === 'playing') extend(state);
  return events;
}
