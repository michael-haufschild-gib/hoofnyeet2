import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MobileThermal } from '../src/thermal.ts';

function probe() {
  const heat = new MobileThermal();
  const changes = [];
  const calls = [];
  const snapshot = Promise.withResolvers();
  const started = Promise.withResolvers();
  heat.state.subscribe((value) => changes.push(value));
  let emit;
  const bridge = {
    async addListener(name, receive) {
      calls.push(name);
      emit = receive;
      return {
        async remove() {
          calls.push('remove');
        },
      };
    },
    start() {
      calls.push('start');
      started.resolve();
      return snapshot.promise;
    },
    async stop() {
      calls.push('stop');
    },
  };
  const read = (sequence, state, saving = false) =>
    emit({ sequence, state, saving });
  return {
    heat,
    calls,
    changes,
    snapshot,
    started: started.promise,
    bridge,
    read,
  };
}

void test('late thermal snapshot cannot replace a newer event or duplicate foreground reading', async () => {
  const { heat, calls, changes, bridge, snapshot, read } = probe();
  assert.equal(heat.state.get(), 'unknown');
  const opening = heat.open(bridge);
  await heat.open(bridge);
  assert.deepEqual(calls, ['thermalChange', 'start']);
  read(2, 'serious');
  snapshot.resolve({ sequence: 1, state: 'nominal' });
  await opening;
  read(2, 'unknown');
  read(3, 'serious');
  read(4, 'moderate');
  read(5, 'fair');
  read(6, 'nominal');
  assert.equal(heat.state.get(), 'nominal');
  assert.deepEqual(changes, ['serious', 'moderate', 'fair', 'nominal']);
  await heat.close();
});

void test('a stale opening reply keeps the current power mode and heat reading independent', async () => {
  const { heat, bridge, snapshot, read } = probe();
  const opening = heat.open(bridge);
  read(2, 'nominal', true);
  snapshot.resolve({ sequence: 1, state: 'critical', saving: false });
  await opening;
  assert.equal(heat.state.get(), 'nominal');
  assert.equal(heat.powerSaving.get(), true);
  read(3, 'critical', true);
  read(3, 'fair', false);
  assert.equal(heat.powerSaving.get(), true);
  assert.equal(heat.state.get(), 'critical');
  read(4, 'unknown', true);
  assert.equal(heat.powerSaving.get(), true);
  read(5, 'nominal', 'false');
  assert.equal(heat.powerSaving.get(), false);
  await heat.close();
  read(6, 'nominal', true);
  assert.equal(heat.powerSaving.get(), false);
});

void test('a hot launch publishes immediately and malformed thermal readings never invent a state', async () => {
  const { heat, changes, bridge, snapshot, read } = probe();
  snapshot.resolve({ sequence: 1, state: 'critical' });
  await heat.open(bridge);
  assert.equal(heat.state.get(), 'critical');
  read(2.2, 'fair');
  read(2, 'future');
  read(3, 'unknown');
  read(4, 'nominal');
  assert.deepEqual(changes, ['critical', 'unknown', 'nominal']);
  await heat.close();
});

void test('closing an installed page during registration detaches late listener without starting observation', async () => {
  const { heat, calls, changes, bridge, read } = probe();
  const opening = heat.open(bridge);
  await heat.close();
  await opening;
  read(1, 'critical');
  assert.deepEqual(calls, ['thermalChange', 'remove']);
  assert.deepEqual(changes, []);
});

void test('closing while a thermal snapshot is pending ignores replies and detaches both owners once', async () => {
  const { heat, calls, changes, bridge, snapshot, started, read } = probe();
  const opening = heat.open(bridge);
  await started;
  await heat.close();
  await heat.close();
  read(4, 'critical');
  snapshot.resolve({ sequence: 3, state: 'serious' });
  await opening;
  assert.deepEqual(calls, ['thermalChange', 'start', 'remove', 'stop']);
  assert.deepEqual(changes, []);
});

void test('an unavailable native status or listener leaves the installed game at unknown', async () => {
  const { heat, calls, bridge, snapshot, started, read } = probe();
  const opening = heat.open(bridge);
  await started;
  snapshot.reject(new Error('unavailable'));
  await opening;
  read(2, 'critical');
  assert.equal(heat.state.get(), 'unknown');
  assert.deepEqual(calls, ['thermalChange', 'start', 'remove', 'stop']);
  const other = new MobileThermal();
  await other.open({
    ...bridge,
    async addListener() {
      throw new Error('missing plugin');
    },
  });
  assert.equal(other.state.get(), 'unknown');
  assert.deepEqual(calls, ['thermalChange', 'start', 'remove', 'stop']);
});
