import assert from 'node:assert/strict';
import test from 'node:test';
import { signal, type DeepReadonly } from '../../../../packages/core/src/index';
import type { SettleWhy } from '../../../../packages/host/src/index';
import {
  InputChords,
  type ActionMap,
} from '../../../../packages/platform/src/index';
import { FURY_INPUT, furyRunInput } from '../../src/input';
import {
  localPowerGame,
  type LocalAction,
  powerFor,
  stepLocalPower,
} from '../../src/local-power';
import { bankFuryRun } from '../../src/progress';
import { FACTORY_KEYS } from '../../src/save/keyboard';
import { defaultFurySave, type FurySave } from '../../src/save/save';
import { furySim } from '../../src/sim/def';
import { specialCharge, specialReady } from '../../src/sim/combat/charge';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import { specialCost } from '../../src/sim/types/special';
import { practiceKey } from '../../src/ui/moves/rehearsal';
import { lessonWave, marchingSheep } from '../combat/entrants';

function setup(host = 'localhost') {
  const kit = {};
  const keys = signal(FACTORY_KEYS);
  const state = lessonWave(20);
  marchingSheep(state, 40, -1);
  state.tally.score = 1250;
  const original = {
    sim: furySim,
    input: furyRunInput(() => false, 'desktop', keys),
    settle: (save: FurySave, s: DeepReadonly<FuryState>, why: SettleWhy) => {
      assert.equal(s, state);
      return bankFuryRun(save, state, why === 'death');
    },
  };
  const game = localPowerGame(original, kit, host);
  return { kit, keys, original, game, state };
}

function controls(kit: object) {
  const mode = powerFor(kit);
  if (!mode) assert.fail('Missing debug controls');
  return mode;
}

void test('only a loopback run gets a toggle and it starts disabled for each new run', () => {
  for (const remote of [
    '10.1.1.2',
    'localhost.example.net',
    'notlocalhost',
    '',
  ]) {
    const { kit, original, game } = setup(remote);
    assert.equal(game, original);
    assert.equal(powerFor(kit), undefined);
  }
  for (const hostname of [
    'localhost',
    '127.0.0.1',
    '[::1]',
    'fury.localhost',
  ]) {
    const { kit, game } = setup(hostname);
    const mode = controls(kit);
    assert.equal(mode.mode.get(), 'off');
    assert.equal(game.input.keys?.KeyS, 'P');
    mode.toggle();
    assert.equal(mode.mode.get(), 'on');
    const fresh = setup(hostname);
    assert.equal(controls(fresh.kit).mode.get(), 'off');
  }
});

void test('a local Free Play session keeps its unsaved settlement before and after opting into one-tap POWER', () => {
  const { original, state } = setup();
  const kit = {};
  const free: typeof original = { ...original, settle: (save) => save };
  const game = localPowerGame(free, kit, 'localhost');
  const mode = controls(kit);
  const saved = {
    ...defaultFurySave(),
    daily: { day: '2026-12-19', score: 3251 },
  };
  for (const expected of ['off', 'on', 'spent']) {
    assert.equal(mode.mode.get(), expected);
    assert.equal(
      game.input.keys?.KeyS,
      expected === 'on' ? '__furyOneTap' : 'P',
    );
    assert.equal(game.settle(saved, state, 'level'), saved);
    assert.equal(game.settle(saved, state, 'death'), saved);
    mode.toggle();
  }
  assert.deepEqual(saved, {
    ...defaultFurySave(),
    daily: { day: '2026-12-19', score: 3251 },
  });
});

void test('the keyboard, on-screen POWER and gamepad share one down while Practice and the other controls stay normal', () => {
  const { kit, keys, game, original } = setup();
  const mode = controls(kit);
  const input: ActionMap<LocalAction> = game.input;
  const initiallyKnown = input.chords?.pairs.flatMap((pair) => pair[2]);
  mode.toggle();
  assert.equal(input.keys?.KeyS, '__furyOneTap');
  assert.equal(input.keys?.ArrowDown, '__furyOneTap');
  assert.equal(initiallyKnown?.includes('__furyOneTap'), true);
  keys.set({ ...FACTORY_KEYS, P: [{ code: 'KeyQ', label: 'Ä' }] });
  assert.equal(input.keys?.KeyS, undefined);
  assert.equal(input.keys?.KeyQ, '__furyOneTap');
  assert.equal(practiceKey('KeyQ', original.input.keys), 'P');
  assert.deepEqual(
    input.zones?.map((z) => z.action),
    ['L', 'R', 'sDown', '__furyOneTap', 'L', 'R', 'L', 'R'],
  );
  assert.deepEqual(input.zones?.[3], {
    ...original.input.zones?.[3],
    action: '__furyOneTap',
  });
  assert.equal(input.zones?.[3]?.mousePrimary, true);
  assert.deepEqual(input.mouse, { ...FURY_INPUT.mouse, wheel: '__furyOneTap' });
  assert.deepEqual(input.pad, { ...FURY_INPUT.pad, 6: '__furyOneTap' });
  mode.toggle();
  assert.deepEqual(input.keys, original.input.keys);
  assert.deepEqual(input.pad, FURY_INPUT.pad);
  assert.deepEqual(input.zones, original.input.zones);
});

function overlap(first: 'KeyW' | 'KeyS', split: boolean, guard: boolean) {
  const { kit, game, state } = setup();
  controls(kit).toggle();
  const input: ActionMap<LocalAction> = game.input;
  if (!input.chords) assert.fail('No real chord map');
  const chord = new InputChords(input.chords);
  const second = first === 'KeyS' ? 'KeyW' : 'KeyS';
  const a = input.keys?.[first];
  const b = input.keys?.[second];
  if (!a || !b) assert.fail('Missing key');
  const play = (...actions: LocalAction[]) => {
    const events: FuryEvent[] = [];
    stepLocalPower(state, actions, events);
    return events;
  };
  if (guard) {
    play('__furyOneTap');
    for (let i = 0; state.meter.special && i < 300; i++) play();
    assert.equal(
      state.meter.guard?.footwork?.side === 1 ||
        state.meter.guard?.footwork?.side === -1,
      true,
    );
  }
  const down = chord.press(first, a, 100);
  const pair = chord.press(second, b, 109);
  if (split) {
    play(down);
    play(pair);
  } else play(down, pair);
  for (const id of [first, second]) {
    const up = chord.release(id);
    if (up) play(up);
  }
  for (let i = 0; i < (guard ? 122 : 3); i++) play();
  assert.equal(state.tally.lastSpecial, undefined);
  assert.equal(specialCharge(state), specialCost(state.stop));
  return state.meter.special?.footwork !== undefined && specialReady(state);
}

void test('POWER plus SPECIAL in either order starts the debug act with the gold bank still ready', () => {
  for (const split of [true, false])
    for (const guard of [true, false])
      for (const key of ['KeyW', 'KeyS'] as const)
        assert.equal(
          overlap(key, split, guard),
          true,
          key + ':' + String(split) + ':' + String(guard),
        );
});

void test('toggling debug on permanently isolates that run from banking through repeat, death, travel and Flee', () => {
  const { kit, game, state } = setup();
  const mode = controls(kit);
  const saved = defaultFurySave();
  saved.daily = { day: '2026-12-19', score: 3251 };
  const original = structuredClone(saved);
  assert.equal(game.settle(saved, state, 'level').best, 1250);
  mode.toggle();
  for (const expected of ['on', 'spent', 'on']) {
    assert.equal(mode.mode.get(), expected);
    assert.equal(mode.unranked, true);
    for (const why of ['level', 'death', 'hidden', 'quit'] as const) {
      assert.equal(game.settle(saved, state, why), saved);
      assert.equal(
        game.settle(saved, furySim.create({ seed: 11 }, []), why),
        saved,
      );
    }
    mode.toggle();
  }
  assert.deepEqual(saved, original);
});

void test('logged local downs cannot be settled as earned score even if the toggle was never touched', () => {
  const { game, state } = setup();
  const save = defaultFurySave();
  stepLocalPower(state, ['__furyOneTap'], []);
  assert.equal(game.settle(save, state, 'level'), save);
});

void test('the local pause switch publishes an unsaved mode after returning to ordinary POWER', () => {
  const { kit } = setup();
  const power = controls(kit);
  const seen = [power.mode.get()];
  const release = power.mode.subscribe((mode) => seen.push(mode));
  assert.equal(powerFor({}), undefined);
  power.toggle();
  power.toggle();
  release();
  assert.deepEqual(seen, ['off', 'on', 'spent']);
  assert.equal(power.unranked, true);
});

void test('demolition started in a local run follows the same permanent record lock even after a mid-round toggle', () => {
  const { kit } = setup();
  const power = controls(kit);
  const round = { target: 'trabant', lap: 0, ticks: 0, damage: 0 } as const;
  power.watch(round);
  assert.equal(powerFor(round)?.unranked, false);
  power.toggle();
  power.toggle();
  assert.equal(powerFor(round)?.unranked, true);
  assert.equal(powerFor({ ...round }), undefined);
});
