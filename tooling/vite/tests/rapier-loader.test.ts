import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { bindRapierContacts, loadRapierWasm } from '../rapier-loader';

function idleBudget(t: TestContext) {
  let pending: IdleRequestCallback | undefined;
  const cancelled: number[] = [];
  const budgets: number[] = [];
  const request = (
    callback: IdleRequestCallback,
    options?: IdleRequestOptions,
  ) => {
    assert.equal(pending, undefined);
    budgets.push(options?.timeout ?? 0);
    pending = callback;
    return budgets.length;
  };
  const cancel = (ticket: number) => {
    assert.equal(ticket, budgets.length);
    pending = undefined;
    cancelled.push(ticket);
  };
  for (const [name, value] of Object.entries({
    requestIdleCallback: request,
    cancelIdleCallback: cancel,
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  return {
    cancelled,
    budgets,
    dispatch(timeRemaining = 10, didTimeout = false) {
      const callback = pending;
      pending = undefined;
      callback?.({ timeRemaining: () => timeRemaining, didTimeout });
    },
  };
}

function recordContactWorker(
  t: TestContext,
  failure: 'blocked' | 'clone' | null = null,
) {
  const idle = idleBudget(t);
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'Worker', previous);
    else Reflect.deleteProperty(globalThis, 'Worker');
  });
  const started: string[] = [];
  const messages: unknown[] = [];
  let stopped = 0;
  class ProbeWorker {
    constructor(url: string) {
      started.push(url);
      if (failure === 'blocked') throw new Error('Worker unavailable');
    }
    postMessage(value: unknown) {
      messages.push(value);
      if (failure === 'clone') throw new Error('Module clone unavailable');
    }
    terminate() {
      stopped += 1;
    }
  }
  Object.defineProperty(globalThis, 'Worker', {
    configurable: true,
    value: ProbeWorker,
  });
  return { started, messages, stopped: () => stopped, ...idle };
}

// A complete module without exports, small enough to check module identity.
async function engine(t: TestContext) {
  const download = t.mock.method(globalThis, 'fetch', () =>
    Promise.resolve(
      new Response(Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0), {
        headers: { 'Content-Type': 'application/wasm' },
      }),
    ),
  );
  const warm = bindRapierContacts(import.meta, async () =>
    assert.fail('ran contact on page'),
  );
  const result = await loadRapierWasm(
    'physics.wasm',
    (source, imports) => {
      if (!(source instanceof Response))
        assert.fail('page skipped the download');
      return WebAssembly.instantiateStreaming(source, imports);
    },
    {},
  );
  return { warm, result, download };
}

void test('the level explicitly sends one compiled module to its own entry URL and can cancel twice', async (t) => {
  const probe = recordContactWorker(t);
  const { warm, result, download } = await engine(t);
  assert.deepEqual(probe.started, []);
  const cancel = warm();
  assert.deepEqual(probe.started, []);
  probe.dispatch();
  assert.deepEqual(probe.started, [import.meta.url]);
  assert.equal(probe.messages.length, 1);
  assert.equal(probe.messages[0], result.module);
  assert.equal(warm(), null);
  cancel?.();
  cancel?.();
  assert.equal(probe.stopped(), 1);
  assert.equal(download.mock.callCount(), 1);
});

async function failedWorker(t: TestContext, failure: 'blocked' | 'clone') {
  const probe = recordContactWorker(t, failure);
  const { warm, result, download } = await engine(t);
  const cancel = warm();
  probe.dispatch();
  cancel?.();
  assert.equal(warm(), null);
  assert.equal(probe.started.length, 1);
  assert.equal(result.instance instanceof WebAssembly.Instance, true);
  assert.equal(download.mock.callCount(), 1);
  return probe;
}

void test('an uncloneable module ends the worker and leaves the engine loaded without a second download', async (t) => {
  const probe = await failedWorker(t, 'clone');
  assert.equal(probe.messages.length, 1);
  assert.equal(probe.stopped(), 1);
});

void test('a security policy blocking workers leaves the engine loaded with no retry and no pending cleanup', async (t) => {
  const probe = await failedWorker(t, 'blocked');
  assert.equal(probe.messages.length, 0);
  assert.equal(probe.stopped(), 0);
});

void test('a silent contact worker times out at 1500 ms and ignores subsequent level disposal', async (t) => {
  const probe = recordContactWorker(t);
  const { warm } = await engine(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const cancel = warm();
  probe.dispatch();
  t.mock.timers.tick(1499);
  assert.equal(probe.stopped(), 0);
  t.mock.timers.tick(1);
  assert.equal(probe.stopped(), 1);
  cancel?.();
  assert.equal(probe.stopped(), 1);
});

void test('a level that ends before the first idle turn cancels its one queued contact and starts no worker', async (t) => {
  const probe = recordContactWorker(t);
  const { warm } = await engine(t);
  const cancel = warm();
  cancel?.();
  cancel?.();
  probe.dispatch();
  assert.deepEqual(probe.cancelled, [1]);
  assert.deepEqual(probe.started, []);
});

async function timedWorker(t: TestContext) {
  const probe = recordContactWorker(t);
  const { warm } = await engine(t);
  let time = 0;
  t.mock.method(performance, 'now', () => time);
  const cancel = warm();
  return {
    probe,
    cancel,
    at: (ms: number) => {
      time = ms;
    },
  };
}

void test('after a 0.2 ms opening the next idle turn gets only the remaining 350 ms and starts one worker', async (t) => {
  const { probe, cancel, at } = await timedWorker(t);
  at(150);
  probe.dispatch(0.2);
  assert.deepEqual(probe.started, []);
  assert.deepEqual(probe.budgets, [500, 350]);
  probe.dispatch(10);
  assert.deepEqual(probe.started, [import.meta.url]);
  cancel?.();
  assert.equal(probe.stopped(), 1);
  assert.deepEqual(probe.cancelled, []);
});

void test('a level ending between short idle turns cancels the newest ticket once and starts no worker', async (t) => {
  const probe = recordContactWorker(t);
  const { warm } = await engine(t);
  const cancel = warm();
  probe.dispatch(0);
  cancel?.();
  cancel?.();
  probe.dispatch();
  assert.deepEqual(probe.cancelled, [2]);
  assert.deepEqual(probe.started, []);
});

void test('steady contention drops the worker after eight short turns and leaves physics usable', async (t) => {
  const probe = recordContactWorker(t);
  const { warm, result } = await engine(t);
  const cancel = warm();
  for (let turn = 0; turn < 12; turn++) probe.dispatch(0.1);
  probe.dispatch();
  cancel?.();
  assert.equal(probe.budgets.length, 8);
  assert.deepEqual(probe.started, []);
  assert.deepEqual(probe.cancelled, []);
  assert.equal(result.instance instanceof WebAssembly.Instance, true);
});

void test('the idle deadline expiring during an opening drops the worker despite a free second turn', async (t) => {
  const { probe, cancel, at } = await timedWorker(t);
  at(440);
  probe.dispatch(0);
  at(510);
  probe.dispatch(20);
  cancel?.();
  assert.deepEqual(probe.budgets, [500, 60]);
  assert.deepEqual(probe.started, []);
  assert.deepEqual(probe.cancelled, []);
});

void test('an idle callback marked as timed out starts no worker or additional callback', async (t) => {
  const probe = recordContactWorker(t);
  const { warm } = await engine(t);
  const cancel = warm();
  probe.dispatch(10, true);
  cancel?.();
  assert.deepEqual(probe.budgets, [500]);
  assert.deepEqual(probe.started, []);
  assert.deepEqual(probe.cancelled, []);
});

void test('a failed opening before dispatch leaves one compiled module for Retry without fetching it again', async (t) => {
  const probe = recordContactWorker(t);
  const { warm, result, download } = await engine(t);
  const cancel = warm();
  assert.equal(warm(), null);
  cancel?.();
  const retry = warm();
  cancel?.();
  assert.equal(warm(), null);
  probe.dispatch();
  retry?.();
  assert.deepEqual(probe.cancelled, [1]);
  assert.deepEqual(probe.started, [import.meta.url]);
  assert.equal(probe.messages[0], result.module);
  assert.equal(warm(), null);
  assert.equal(probe.stopped(), 1);
  assert.equal(download.mock.callCount(), 1);
});
