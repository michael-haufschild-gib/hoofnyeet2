import assert from 'node:assert/strict';
import test from 'node:test';
import { type HostMaker, keptSlot, type SlotState } from '../src/host-slot.ts';

/** A container the slot made: numbered from 1 in the order made. */
interface Box {
  readonly n: number;
}

/** A host that counts its disposals. */
class TestHost {
  disposals = 0;
  readonly box: Box;

  constructor(box: Box) {
    this.box = box;
  }

  dispose(): void {
    this.disposals += 1;
  }
}

/** A promise and the functions that settle it. */
function settleable<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (reason: unknown) => void = () => {};
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

/** Lets every queued microtask run, the slot's end-of-turn release among them. */
async function turn(): Promise<void> {
  for (let i = 0; i < 4; i += 1) await Promise.resolve();
}

/** A slot of its own (no HMR data), with every container it made and every state it went through. */
function page() {
  const boxes: Box[] = [];
  const slot = keptSlot<Box, TestHost>(null, () => {
    const box = { n: boxes.length + 1 };
    boxes.push(box);
    return box;
  });
  const states: SlotState<TestHost>['kind'][] = [];
  slot.subscribe(() => states.push(slot.get().kind));
  return { slot, boxes, states };
}

/** A create that makes a TestHost in its container at once, and the containers it was given. */
function maker(): { create: HostMaker<Box, TestHost>; given: Box[] } {
  const given: Box[] = [];
  return {
    given,
    create: (box) => {
      given.push(box);
      return Promise.resolve(new TestHost(box));
    },
  };
}

/** A page whose slot one holder holds, its host made: the holder's release and the host. */
async function heldPage() {
  const made = page();
  const making = maker();
  const release = made.slot.hold(making.create);
  await turn();
  return { ...made, ...making, release, host: readyHost(made.slot.get()) };
}

/** A page whose one holder let go, a turn ago, while its create still runs: settle `pending` to end the boot. */
async function abandonedBoot() {
  const made = page();
  const pending = settleable<TestHost | 'unsupported'>();
  const release = made.slot.hold(() => pending.promise);
  release();
  await turn();
  return { ...made, pending };
}

/** The ready host of `state`; throws for any other state. */
function readyHost(state: SlotState<TestHost>): TestHost {
  if (state.kind !== 'ready') throw new Error(`the slot is ${state.kind}`);
  return state.host;
}

void test('two holders share one host: only the first create runs, in the container the slot made, and the state goes booting then ready', async () => {
  const { slot, boxes, states } = page();
  const first = maker();
  const second = maker();
  slot.hold(first.create);
  slot.hold(second.create);
  await turn();
  const host = readyHost(slot.get());
  assert.deepEqual(first.given, [{ n: 1 }]);
  assert.deepEqual(second.given, []);
  assert.equal(host.box, boxes[0]);
  assert.equal(slot.containerOf(host), boxes[0]);
  assert.deepEqual(states, ['booting', 'ready']);
});

void test('a holder letting go and holding again within the turn, as StrictMode and Fast Refresh remount, keeps the host: no dispose and no second create', async () => {
  const { slot, states, create, given, release, host } = await heldPage();
  release();
  slot.hold(create);
  await turn();
  assert.equal(readyHost(slot.get()), host);
  assert.equal(host.disposals, 0);
  assert.equal(given.length, 1);
  assert.deepEqual(states, ['booting', 'ready']);
});

void test('the last holder letting go disposes the host after the turn, once even if it lets go twice, and a later hold makes a new host in a new container', async () => {
  const { slot, states, create, given, release, host } = await heldPage();
  release();
  release();
  assert.equal(readyHost(slot.get()), host);
  await turn();
  assert.equal(host.disposals, 1);
  assert.equal(slot.get().kind, 'idle');
  assert.equal(slot.containerOf(host), null);
  slot.hold(create);
  await turn();
  assert.deepEqual(given, [{ n: 1 }, { n: 2 }]);
  assert.equal(readyHost(slot.get()).box.n, 2);
  assert.equal(host.disposals, 1);
  assert.deepEqual(states, ['booting', 'ready', 'idle', 'booting', 'ready']);
});

void test('a host that finishes booting after every holder let go is disposed as soon as it is made, and the slot goes back to idle', async () => {
  const { slot, states, pending } = await abandonedBoot();
  assert.equal(slot.get().kind, 'booting');
  const late = new TestHost({ n: 1 });
  pending.resolve(late);
  await turn();
  assert.equal(late.disposals, 1);
  assert.equal(slot.get().kind, 'idle');
  assert.deepEqual(states, ['booting', 'idle']);
});

void test('a holder that comes back while the host boots gets it when it is made, though the first holder let go', async () => {
  const { slot } = page();
  const pending = settleable<TestHost | 'unsupported'>();
  const release = slot.hold(() => pending.promise);
  release();
  slot.hold(() => Promise.reject(new Error('a second create must not run')));
  const made = new TestHost({ n: 1 });
  pending.resolve(made);
  await turn();
  assert.equal(readyHost(slot.get()), made);
  assert.equal(made.disposals, 0);
});

void test('a create that rejects after every holder let go, as when a screen unmounts while the host boots, leaves the slot idle, so the next holder makes the host again instead of reading a failure nothing clears', async () => {
  const { slot, states, pending } = await abandonedBoot();
  pending.reject(new Error('the GPU process crashed'));
  await turn();
  assert.equal(slot.get().kind, 'idle');
  const { create, given } = maker();
  slot.hold(create);
  await turn();
  assert.deepEqual(given, [{ n: 2 }]);
  assert.equal(readyHost(slot.get()).box.n, 2);
  assert.deepEqual(states, ['booting', 'idle', 'booting', 'ready']);
});

void test('a page without WebGL2 reads unsupported to its holders and has no container; once they let go the next hold asks create again', async () => {
  const { slot } = page();
  let asked = 0;
  const create = () => {
    asked += 1;
    return Promise.resolve<'unsupported'>('unsupported');
  };
  const release = slot.hold(create);
  await turn();
  assert.equal(slot.get().kind, 'unsupported');
  release();
  await turn();
  assert.equal(slot.get().kind, 'idle');
  slot.hold(create);
  await turn();
  assert.equal(asked, 2);
});

void test('a create that rejects with a string, or throws an Error at once, fails the slot with an Error the holders read until they all let go', async () => {
  const { slot } = page();
  const release = slot.hold(() => Promise.reject('no GPU adapter'));
  await turn();
  const failed = slot.get();
  assert.equal(failed.kind, 'failed');
  assert.equal(
    failed.kind === 'failed' ? failed.error.message : '',
    "making the page's host failed: no GPU adapter",
  );
  release();
  await turn();
  assert.equal(slot.get().kind, 'idle');
  const thrown = new TypeError('createHost is not a function');
  slot.hold(() => {
    throw thrown;
  });
  await turn();
  const again = slot.get();
  assert.equal(again.kind === 'failed' ? again.error : null, thrown);
});

void test('keptSlot finds the slot it kept in HMR data, so a re-run of the page module gets the host it made, and gives a fresh slot without data', async () => {
  const data = {};
  const { create, given } = maker();
  const first = keptSlot<Box, TestHost>(data, () => ({ n: 1 }));
  first.hold(create);
  await turn();
  const host = readyHost(first.get());
  let remade = 0;
  const rerun = keptSlot<Box, TestHost>(data, () => {
    remade += 1;
    return { n: 2 };
  });
  assert.equal(rerun, first);
  assert.equal(readyHost(rerun.get()), host);
  assert.deepEqual(rerun.containerOf(host), { n: 1 });
  assert.equal(remade, 0);
  assert.equal(given.length, 1);
  const lone = keptSlot<Box, TestHost>(null, () => ({ n: 3 }));
  assert.notEqual(
    lone,
    keptSlot<Box, TestHost>(undefined, () => ({ n: 4 })),
  );
  assert.equal(lone.get().kind, 'idle');
  const junk = { 'kiln:page-host': { get: 'not a slot' } };
  assert.equal(
    keptSlot<Box, TestHost>(junk, () => ({ n: 5 })).get().kind,
    'idle',
  );
  assert.equal(
    typeof Reflect.get(Reflect.get(junk, 'kiln:page-host'), 'hold'),
    'function',
  );
});
