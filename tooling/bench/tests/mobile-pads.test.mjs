import assert from 'node:assert/strict';
import test from 'node:test';
import { furyRunInput } from '../../../games/fury/src/input.ts';
import { runMobileCareer } from '../../../games/fury/scripts/players/career.mjs';

const views = {
  portrait: {
    width: 390,
    height: 844,
    dpr: 2,
    safe: { left: 0, right: 0, top: 47, bottom: 21 },
  },
  landscape: {
    width: 844,
    height: 390,
    dpr: 2,
    safe: { left: 47, right: 47, top: 0, bottom: 21 },
  },
};

function tapped(edge, view) {
  const active = furyRunInput(
    () => edge.phase === 'demolition',
    'mobile',
    undefined,
    () => edge.level >= 20,
  );
  const pad = active.zones.find((zone) => {
    const [x, y, w, h] = zone.rect(view);
    return edge.x >= x && edge.x < x + w && edge.y >= y && edge.y < y + h;
  });
  return pad?.action;
}

function matches(edge, view) {
  assert.equal(
    tapped(edge, view),
    edge.pad === 'S' ? 'sDown' : edge.pad,
    'Level ' + edge.level + ' at ' + edge.x + ',' + edge.y,
  );
}

function visit(orientation) {
  const view = views[orientation];
  const pads = new Set();
  const first = new Set();
  const seen = new Set();
  const car = new Set();
  const career = runMobileCareer({
    seed: 11,
    participant: 0,
    cohort: 'speedrunner',
    levels: 20,
    tries: 8,
    hz: 60,
    slip: 0,
    // The 240 ms thumb cannot move from HOOF to POWER in 200 ms.
    // Keep that reach and let the player return to kicks after two misses.
    adapt: true,
    orientation,
    onEdge(edge) {
      if (!edge.down) return;
      matches(edge, view);
      if (edge.context === 'demolition') car.add(edge.pad);
      else if (edge.level >= 20) pads.add(edge.pad);
      else first.add(edge.pad);
      if (edge.pad === 'S' && edge.level < 20) seen.add(edge.x);
    },
  });
  assert.equal(career.through, 20);
  assert.equal(career.person.moveMs, 240);
  assert.equal(career.totals.correct, 0);
  assert.equal(career.totals.diversions, 1);
  return { first, seen, car, pads };
}

function controls(centre) {
  return {
    first: new Set(['L', 'R', 'S']),
    car: new Set(['L', 'R']),
    pads: new Set(['L', 'P', 'R', 'S']),
    seen: new Set([centre]),
  };
}

void test('portrait thumbs reach every pad through demolition and the POWER unlock', () =>
  assert.deepEqual(visit('portrait'), controls(195)));
void test('landscape thumbs reach every pad through demolition and the POWER unlock', () =>
  assert.deepEqual(visit('landscape'), controls(422)));
