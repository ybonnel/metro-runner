import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, command, createRun, RULES } from '../src/runner.js';

function course(...entities) {
  const run = createRun(() => .4);
  Object.assign(run, { phase: 'playing', entities, spawnAt: Infinity });
  return run;
}

function tick(run, seconds) {
  const events = [];
  for (let i = 0; i < seconds * 120; i++) events.push(...advance(run, 1 / 120));
  return events;
}

test('a fresh run has three lanes, coins and an opening route; a paused run never advances', () => {
  const run = createRun(() => .4);
  assert.equal(run.phase, 'ready');
  assert.ok(run.entities.some(entity => entity.kind === 'coin'));
  assert.ok(run.entities.every(entity => [-1, 0, 1].includes(entity.lane)));
  assert.equal(command(run, 'right'), false);
  run.phase = 'paused';
  assert.deepEqual(tick(run, .25), []);
  assert.equal(run.distance, 0);
});

test('empty track increases distance, score and speed; invalid inputs do not change it', () => {
  const run = course();
  assert.deepEqual(advance(run, 0), []);
  assert.deepEqual(advance(run, NaN), []);
  assert.equal(command(run, 'unknown'), false);
  assert.equal(run.distance, 0);
  assert.deepEqual(tick(run, 1), []);
  assert.ok(run.distance > RULES.initialSpeed);
  assert.ok(run.speed > RULES.initialSpeed);
  assert.equal(run.score, Math.floor(run.distance * 2.4));
});

test('lane movement is smooth, clamped, and rewards a close pass', () => {
  const run = course({ kind: 'barrier', lane: 0, at: 5 });
  assert.ok(command(run, 'left'));
  assert.equal(command(run, 'left'), false);
  tick(run, .1);
  assert.ok(run.x < 0 && run.x > -RULES.laneWidth);
  assert.deepEqual(tick(run, .5), ['near']);
  assert.equal(run.combo, 1);
});

test('jump clears a low barrier and a down command accelerates landing', () => {
  const run = course({ kind: 'barrier', lane: 0, at: 4 });
  assert.ok(command(run, 'jump'));
  assert.deepEqual(tick(run, .43), []);
  assert.ok(run.y > RULES.barrierTop);
  assert.equal(command(run, 'jump'), false);
  assert.ok(command(run, 'down'));
  assert.ok(run.vy < -15);
  tick(run, .2);
  assert.equal(run.y, 0);
});

test('at the higher top speed a timed jump still clears a barrier and lane changes clear trains', () => {
  const at = 1600;
  const jump = course({ kind: 'barrier', lane: 0, at });
  jump.distance = at - 12;
  assert.ok(command(jump, 'jump'));
  assert.deepEqual(tick(jump, .48), []);
  assert.equal(jump.speed, RULES.maxSpeed);

  const dodge = course({ kind: 'train', lane: 0, at });
  dodge.distance = at - 15;
  assert.ok(command(dodge, 'right'));
  assert.deepEqual(tick(dodge, .65), ['near']);
  assert.equal(dodge.phase, 'playing');
});

test('a high hazard requires a slide and a crash stops the run', () => {
  const crash = course({ kind: 'gantry', lane: 0, at: 4 });
  assert.deepEqual(tick(crash, .6), ['crash']);
  assert.equal(crash.phase, 'over');
  const slide = course({ kind: 'gantry', lane: 0, at: 4 });
  assert.ok(command(slide, 'down'));
  assert.deepEqual(tick(slide, .6), []);
  assert.equal(slide.phase, 'playing');
});

test('a ramp leads onto the train roof and the runner falls back to the track afterward', () => {
  const run = course(
    { kind: 'ramp', lane: 0, at: 6 },
    { kind: 'train', lane: 0, at: 10 + RULES.trainLength / 2, roofAccess: true },
  );
  assert.deepEqual(tick(run, 1.4), []);
  assert.equal(run.y, RULES.roof);
  assert.deepEqual(tick(run, 2), []);
  assert.equal(run.y, 0);
});

test('a moving train closes distance and crashes into an unprotected runner', () => {
  const train = { kind: 'moving', lane: 0, at: 28 };
  const run = course(train);
  tick(run, .4);
  assert.ok(train.at < 28);
  assert.deepEqual(tick(run, .8), ['crash']);
});

test('magnet pulls a coin from another lane and shield consumes a single collision', () => {
  const run = course(
    { kind: 'magnet', lane: 0, at: 1, x: 0, y: .9 },
    { kind: 'coin', lane: -1, at: 5, x: -RULES.laneWidth, y: .9 },
    { kind: 'shield', lane: 0, at: 8, x: 0, y: .9 },
    { kind: 'barrier', lane: 0, at: 10 },
    { kind: 'barrier', lane: 0, at: 24 },
  );
  assert.deepEqual(tick(run, 1.2), ['magnet', 'coin', 'shield', 'block']);
  assert.equal(run.coins, 1);
  assert.equal(run.shield, 0);
  assert.deepEqual(tick(run, 1.2), ['crash']);
});

test('No Coin ends on the first coin even with a shield, without awarding points', () => {
  const run = createRun(() => .4, 'nocoin');
  run.phase = 'playing';
  run.shield = 12;
  assert.deepEqual(tick(run, 1), ['coin-hit']);
  assert.equal(run.phase, 'over');
  assert.equal(run.coins, 0);
  assert.equal(run.points, 0);
  assert.ok(run.shield > 0);
  const finishTime = run.elapsed;
  assert.ok(finishTime > 0 && finishTime < 1);
  assert.deepEqual(tick(run, 1), []);
  assert.equal(run.elapsed, finishTime);
});

test('the No Coin clock only counts valid playing steps and is reset for a new run', () => {
  const run = createRun(() => .4, 'nocoin');
  assert.deepEqual(advance(run, .25), []);
  assert.equal(run.elapsed, 0);
  run.entities = [];
  run.spawnAt = Infinity;
  run.phase = 'playing';
  for (const dt of [0, -1, NaN, Infinity, .5]) assert.deepEqual(advance(run, dt), []);
  assert.equal(run.elapsed, .5);
  run.phase = 'paused';
  assert.deepEqual(advance(run, .75), []);
  assert.equal(run.elapsed, .5);
  run.phase = 'playing';
  assert.deepEqual(advance(run, .25), []);
  assert.equal(run.elapsed, .75);
  assert.equal(createRun(() => .4, 'nocoin').elapsed, 0);
});

test('No Coin patterns spawn no magnets and never place coins in every lane at once', () => {
  for (const lane of [.1, .4, .8]) {
    for (const other of [.2, .8]) {
      let calls = 0;
      const random = () => calls++ % 2 === 0 ? lane : other;
      const run = createRun(random, 'nocoin');
      const opening = [...run.entities];
      Object.assign(run, { phase: 'playing', distance: 2100 });
      advance(run, 1 / 120);
      const entities = [...opening, ...run.entities];
      assert.ok(entities.some(entity => entity.kind === 'shield'));
      assert.ok(!entities.some(entity => entity.kind === 'magnet'));
      const coins = entities.filter(entity => entity.kind === 'coin');
      assert.ok(coins.some(coin => coin.at > 2100));
      for (const coin of coins) {
        const lanes = new Set(coins.filter(other => other.at >= coin.at && other.at < coin.at + 1.36)
          .map(other => other.lane));
        assert.ok(lanes.size < 3, `all lanes have coins at ${coin.at} m`);
      }
    }
  }
});
