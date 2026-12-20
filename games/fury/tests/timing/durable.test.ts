import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  encodeSave,
  signal,
  stateHash,
} from '../../../../packages/core/src/index';
import { openStore } from '../../../../packages/platform/src/index';
import { FakePlatform } from '../../../../packages/testkit/src/index';
import {
  bankFuryRun,
  bankFuryTime,
  holdsFuryCheckpoint,
  recoverFurySave,
  watchFuryTime,
} from '../../src/progress';
import { defaultFurySave, FURY_SAVE, type FurySave } from '../../src/save/save';
import { furyClock } from '../../src/sim/clock';
import { createFury } from '../../src/sim/sim';
import type { Checkpoint, FuryState } from '../../src/sim/types/types';
import { standStill, stepOnce } from '../support/fury-bot';

const seed = 11;
const key = FURY_SAVE.key;
const old = readFileSync(
  new URL('../fixtures/fury-save-v17.json', import.meta.url),
  'utf8',
);

function page(text: string) {
  const { kv, lifecycle } = new FakePlatform({ stored: { [key]: text } });
  const store = openStore(FURY_SAVE, kv, lifecycle);
  const save = signal(store.read());
  const kit: { parked?: Checkpoint } = {};
  const stop = watchFuryTime(save, kit);
  const release = store.external((value) => save.set(value));
  function bank(edit: (before: FurySave) => FurySave) {
    const status = store.commit(edit, recoverFurySave);
    save.set(store.read());
    return status;
  }
  return {
    kv,
    save,
    kit,
    snapshot: () => kv.get(key) ?? '',
    charge: (s: FuryState) =>
      bank((v) => bankFuryTime(v, s, null, undefined, kit.parked)),
    died: (s: FuryState) =>
      bank((v) => bankFuryRun(v, s, null, true, undefined, kit.parked)),
    close: () => {
      lifecycle.emit('pagehide');
      store.close();
      release();
      stop();
    },
  };
}

function firstDeath() {
  const s = createFury({ seed });
  standStill(s);
  const save = bankFuryRun(defaultFurySave(), s, null, true);
  assert.equal(save.run?.tries, 1);
  return { text: encodeSave(FURY_SAVE, save), ticks: s.step };
}

function advance(s: FuryState, ticks: number) {
  for (let i = 0; i < ticks; i++) stepOnce(s);
}

void test('closing on a death, on Pause Start Over or during Again banks only the ticks actually played', () => {
  const { text, ticks } = firstDeath();
  const first = page(text);
  const s = createFury({ seed, resume: first.save.get().run, retry: 'death' });
  assert.equal(furyClock(s).runTicks, ticks);
  advance(s, 240);
  const hash = stateHash(s);
  assert.equal(first.charge(s), 'ok');
  assert.equal(stateHash(s), hash);
  const paused = first.snapshot();
  first.close();
  const second = page(paused);
  const next = createFury({ seed, resume: second.save.get().run });
  assert.equal(next.goTick, 264);
  assert.equal(furyClock(next).levelTicks, ticks + 240);
  advance(next, 317);
  second.charge(next);
  second.close();
  const third = page(second.snapshot());
  const opened = createFury({ seed, resume: third.save.get().run });
  assert.deepEqual(furyClock(opened), {
    runTicks: ticks + 557,
    levelTicks: ticks + 557,
    partial: false,
  });
  assert.equal(opened.goTick, undefined);
  assert.equal(opened.checkpoint.tries, 1);
  assert.equal(opened.checkpoint.tally.deaths, 1);
  third.close();
});

void test('a hidden level and two paused restarts keep their live tab after a peer setting edit and a declined write', () => {
  const { text, ticks } = firstDeath();
  const p = page(text);
  const s = createFury({ seed, resume: p.save.get().run });
  advance(s, 90);
  p.charge(s);
  const first = p.snapshot();
  const holds = (now: FuryState) =>
    holdsFuryCheckpoint(
      p.save.get().run,
      now.checkpoint,
      undefined,
      false,
      p.kit.parked,
    );
  assert.equal(holds(s), true);
  p.charge(s);
  assert.equal(p.snapshot(), first);
  const again = createFury({
    seed,
    resume: s.checkpoint,
    restarted: furyClock(s),
  });
  advance(again, 79);
  p.kv.writes = 'quota';
  assert.equal(p.charge(again), 'quota');
  assert.equal(p.snapshot(), first);
  assert.equal(holds(again), true);
  p.kv.writes = 'ok';
  const peer = JSON.parse(first).data;
  p.kv.external(key, encodeSave(FURY_SAVE, { ...peer, music: false }));
  assert.equal(p.save.get().music, false);
  assert.equal(holds(again), true);
  const last = createFury({
    seed,
    resume: again.checkpoint,
    restarted: furyClock(again),
  });
  standStill(last);
  assert.equal(p.died(last), 'ok');
  assert.deepEqual(p.save.get().run?.clock, {
    runTicks: ticks + 169 + last.step,
    levelTicks: ticks + 169 + last.step,
    partial: false,
  });
  assert.equal(p.save.get().run?.tries, 2);
  assert.equal(p.save.get().music, false);
  p.close();
});

void test('a peer abandoning the same number of ticks to the same bank cannot adopt the local attempt', () => {
  const { text } = firstDeath();
  const p = page(text);
  const prior = p.save.get();
  const s = createFury({ seed, resume: prior.run });
  advance(s, 125);
  const peer = bankFuryTime(prior, s, null);
  p.kv.external(key, encodeSave(FURY_SAVE, peer));
  assert.equal(p.kit.parked, undefined);
  assert.equal(
    holdsFuryCheckpoint(
      p.save.get().run,
      s.checkpoint,
      undefined,
      false,
      p.kit.parked,
    ),
    false,
  );
  advance(s, 45);
  p.charge(s);
  standStill(s);
  p.died(s);
  assert.deepEqual(p.save.get(), peer);
  p.close();
});

void test('a migrated campaign gains a partial clock on the first hide and keeps it after an uninterrupted local death', () => {
  const p = page(old);
  const s = createFury({ seed, resume: p.save.get().run });
  assert.equal(furyClock(s).partial, true);
  advance(s, 177);
  p.charge(s);
  assert.deepEqual(p.save.get().run?.clock, {
    runTicks: 177,
    levelTicks: 177,
    partial: true,
  });
  assert.equal(
    holdsFuryCheckpoint(
      p.save.get().run,
      s.checkpoint,
      undefined,
      false,
      p.kit.parked,
    ),
    true,
  );
  standStill(s);
  p.died(s);
  assert.deepEqual(p.save.get().run?.clock, {
    runTicks: s.step,
    levelTicks: s.step,
    partial: true,
  });
  assert.equal(p.save.get().run?.tries, 2);
  p.close();
});
