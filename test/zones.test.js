import test from 'node:test';
import assert from 'node:assert/strict';
import { segmentLength, zoneBlend, zoneIndex, zoneLength, zones } from '../src/zones.js';

test('track chunks line up with each named zone, and the four-zone circuit repeats', () => {
  assert.equal(zoneLength % segmentLength, 0);
  assert.deepEqual(zones.map(zone => zone.name), ['Triage Est', 'Tunnel Central', 'Viaduc du Fleuve', 'Gare Nocturne']);
  for (let i = 0; i < zones.length; i++) {
    assert.equal(zoneIndex(i * zoneLength), i);
    assert.equal(zoneIndex((i + 1) * zoneLength - .001), i);
  }
  assert.equal(zoneIndex(4 * zoneLength), 0);
});

test('lighting blends continuously on both sides of each boundary, including the lap reset', () => {
  for (let i = 1; i <= zones.length; i++) {
    const boundary = i * zoneLength;
    assert.deepEqual(zoneBlend(boundary), { from: i - 1, to: i % zones.length, mix: .5 });
    const before = zoneBlend(boundary - .001);
    const after = zoneBlend(boundary + .001);
    assert.equal(before.from, after.from);
    assert.equal(before.to, after.to);
    assert.ok(before.mix < .5 && after.mix > .5 && after.mix - before.mix < .001);
  }
});

test('a new or reset run starts in daylight; the middle of a zone does not blend', () => {
  assert.equal(zoneIndex(-28), 0);
  assert.deepEqual(zoneBlend(0), { from: 0, to: 0, mix: 0 });
  assert.deepEqual(zoneBlend(zoneLength * 2.5), { from: 2, to: 2, mix: 0 });
});
