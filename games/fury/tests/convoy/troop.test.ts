import assert from 'node:assert/strict';
import test from 'node:test';
import { WAVES } from '../../src/sim/content/realms';
import { createFury } from '../../src/sim/sim';
import type { Note } from '../../src/sim/types/types';
import { bossBout } from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';

function bill(stop: number, wave: number, seed: number) {
  const resume = {
    seed,
    stop,
    tries: 0,
    perks: [],
    tally: createFury({ seed }).tally,
  };
  const s = createFury({ seed, resume });
  s.phase = 'lull';
  s.since = -0.4;
  s.wave = wave;
  stepOnce(s);
  assert.equal(s.phase, 'wave');
  return s;
}

function count(note: Note) {
  return note.riders ?? 0;
}

void test('the first six levels, sideshows and boss escorts keep their cast while later waves carry larger gangs', () => {
  const chapters = Array.from({ length: 5 }, () => ({ total: 0, max: 0 }));
  for (let stop = 0; stop < 60; stop++) {
    const boss = bossBout(stop);
    assert.equal(boss.s.chart.filter(count).length, 0);
    for (let wave = 0; wave < WAVES; wave++) {
      const s = bill(stop, wave, 11);
      const mounted = s.chart.filter(count);
      if (stop < 6) assert.equal(mounted.length, 0);
      for (const note of mounted) {
        assert.ok(['grunt', 'runner', 'tank'].includes(note.kind));
        assert.equal(note.cloak, false);
        assert.equal(note.link, undefined);
        assert.equal(note.lift, undefined);
        const n = count(note);
        assert.ok(n >= 1 && n <= 6);
        const chapter = chapters[Math.floor(stop / 12)];
        if (!chapter) assert.fail('Missing lap');
        chapter.total += n;
        chapter.max = Math.max(chapter.max, n);
      }
    }
  }
  assert.deepEqual(
    chapters.map((c) => c.max),
    [3, 4, 5, 6, 6],
  );
  for (let i = 1; i < chapters.length; i++)
    assert.ok((chapters[i]?.total ?? 0) > (chapters[i - 1]?.total ?? 0));
});

void test('Again reproduces the passengers exactly and the crew rides in with its leader', () => {
  const a = bill(39, 1, 611);
  const b = bill(39, 1, 611);
  assert.deepEqual(a.chart, b.chart);
  const riders = a.chart.find(count);
  if (!riders) assert.fail('No crew on the bill');
  for (let tick = 0; tick < 2000 && a.chart.includes(riders); tick++)
    stepOnce(a);
  const born = a.enemies.find(
    (e) =>
      e.actor === riders.actor && e.at === riders.at && e.side === riders.side,
  );
  if (!born) assert.fail('No leader on entry');
  assert.equal(born.born, a.time);
  assert.equal(born.riders, riders.riders);
  assert.ok(born.d >= 540);
});
