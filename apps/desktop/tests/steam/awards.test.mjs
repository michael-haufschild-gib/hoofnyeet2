import assert from 'node:assert/strict';
import test from 'node:test';
import { campaignAwards } from '../../main/awards.mjs';

import { awardSave as text } from './award-save.mjs';
function client(overrides = {}) {
  const calls = [];
  const call =
    (method, answer) =>
    async (...args) => {
      calls.push([method, ...args]);
      return overrides[method] ? overrides[method](...args) : answer;
    };
  const awards = campaignAwards({
    unlocked: call('unlocked', false),
    unlock: call('unlock', true),
    getStat: call('getStat', 0),
    setStat: call('setStat', true),
    progress: call('progress', true),
  });
  return { awards, calls };
}

void test('the desktop declines corrupt, partial and foreign saves and ignores Daily, checkpoint and non-feat strings', async () => {
  const { awards, calls } = client();
  for (const invalid of [
    null,
    '{',
    JSON.stringify({ version: 20, data: { feats: ['paste'] } }),
    text({ feats: ['paste'] }, 19),
    text({ feats: ['paste'] }, 21),
    text({ feats: 'paste' }),
    text({ feats: [null], best: 4 }),
    text({ feats: Array(181).fill('paste') }),
    text({ bestCombo: -1 }),
    text({ kills: 1.5 }),
    text({ bestWorlds: '8' }),
    text({ best: Number.MAX_SAFE_INTEGER + 1 }),
    text({
      daily: { day: '2026-12-21', score: 1000000 },
      run: { tally: { kills: 1000, score: 9999 }, feats: ['paste'] },
      feats: [
        'ACH_PASTE',
        'stamp:farm',
        'grade:farm:S',
        '__proto__',
        'constructor',
      ],
    }),
  ])
    assert.equal(awards.offer(invalid), false);
  assert.equal(await awards.flush(), true);
  assert.deepEqual(calls, []);
});

void test('a loaded campaign and later milestones submit only new highs and never add kills on top of a higher Steam count', async () => {
  const { awards, calls } = client({
    getStat: () => 17,
    unlocked: (name) => name === 'ACH_PASTE',
  });
  const save = text({
    feats: ['paste', 'paste', 'fifty', 'stamp:candy'],
    kills: 11,
  });
  assert.equal(awards.offer(save), true);
  assert.equal(awards.offer(save), false);
  assert.deepEqual(calls, []);
  assert.equal(await awards.flush(), true);
  assert.equal(awards.offer(text({ kills: 17 })), false);
  assert.equal(awards.offer(save), false);
  assert.equal(await awards.flush(), true);
  assert.deepEqual(calls, [
    ['unlocked', 'ACH_PASTE'],
    ['unlocked', 'ACH_FIFTY'],
    ['unlock', 'ACH_FIFTY'],
    ['getStat', 'STAT_KILLS'],
  ]);
  awards.offer(text({ kills: 20 }));
  awards.offer(text({ kills: 26, best: 2_147_483_648 }));
  awards.offer(text({ kills: 19 }));
  assert.equal(await awards.flush(), true);
  assert.deepEqual(calls.slice(4), [
    ['getStat', 'STAT_KILLS'],
    ['setStat', 'STAT_KILLS', 26],
    ['getStat', 'STAT_BEST_SCORE'],
    ['setStat', 'STAT_BEST_SCORE', 2_147_483_647],
  ]);
});

void test('a rejected store that already changed the SDK cache retries its exact values without repeating successful fields', async () => {
  let cached = false;
  let value = 0;
  let online = false;
  const { awards, calls } = client({
    unlocked: () => cached,
    unlock: () => {
      cached = true;
      if (!online) throw new Error('Disconnected');
      return true;
    },
    getStat: (name) => (name === 'STAT_KILLS' ? value : 0),
    setStat: (name, amount) => {
      if (name !== 'STAT_KILLS') return true;
      value = amount;
      return online;
    },
  });
  const durable = text({ feats: ['crown'], kills: 33, best: 400 });
  awards.offer(durable);
  assert.equal(await awards.flush(), false);
  assert.equal(cached, true);
  assert.equal(value, 33);
  assert.equal(awards.offer(durable), false);
  online = true;
  assert.equal(await awards.flush(), true);
  assert.equal(await awards.flush(), true);
  const writes = calls.filter(([method]) =>
    ['setStat', 'unlock'].includes(method),
  );
  assert.deepEqual(writes, [
    ['unlock', 'ACH_CROWN'],
    ['setStat', 'STAT_KILLS', 33],
    ['setStat', 'STAT_BEST_SCORE', 400],
    ['unlock', 'ACH_CROWN'],
    ['setStat', 'STAT_KILLS', 33],
  ]);
});

void test('unknown Steam readings defer writes and a higher count after a failed store cancels that retry', async () => {
  let value;
  const { awards, calls } = client({
    getStat: () => value,
    setStat: () => 'ok',
  });
  awards.offer(text({ bestCombo: 17 }));
  for (const invalid of [null, -1, 3.5, '7', 2_147_483_648]) {
    value = invalid;
    assert.equal(await awards.flush(), false);
  }
  value = 12;
  assert.equal(await awards.flush(), false);
  value = 22;
  assert.equal(await awards.flush(), true);
  assert.equal(awards.offer(text({ bestCombo: 20 })), false);
  assert.deepEqual(
    calls.filter(([method]) => method === 'setStat'),
    [['setStat', 'STAT_BEST_COMBO', 17]],
  );
});

void test('a newer milestone during an asynchronous Steam read replaces the stale goal and shares the outstanding pass', async () => {
  const started = Promise.withResolvers();
  const wait = Promise.withResolvers();
  const { awards, calls } = client({
    getStat: () => {
      started.resolve();
      return wait.promise;
    },
  });
  awards.offer(text({ kills: 4 }));
  const first = awards.flush();
  await started.promise;
  awards.offer(text({ kills: 6 }));
  awards.offer(text({ kills: 12 }));
  assert.equal(awards.flush(), first);
  wait.resolve(0);
  assert.equal(await first, true);
  assert.deepEqual(calls, [
    ['getStat', 'STAT_KILLS'],
    ['getStat', 'STAT_KILLS'],
    ['setStat', 'STAT_KILLS', 12],
  ]);
});

void test('closing an account during a read or a write prevents further dispatch and cannot settle the next account', async () => {
  for (const method of ['unlocked', 'unlock']) {
    const wait = Promise.withResolvers();
    const started = Promise.withResolvers();
    const old = client({
      [method]: () => {
        started.resolve();
        return wait.promise;
      },
    });
    const durable = text({ feats: ['paste', 'fifty'], kills: 4 });
    old.awards.offer(durable);
    const inflight = old.awards.flush();
    await started.promise;
    old.awards.close();
    assert.equal(old.awards.offer(durable), false);
    const fresh = client();
    fresh.awards.offer(text({ feats: ['paste'] }));
    wait.resolve(method === 'unlock');
    assert.equal(await inflight, false);
    assert.equal(await old.awards.flush(), false);
    const expected = [['unlocked', 'ACH_PASTE']];
    if (method === 'unlock') expected.push(['unlock', 'ACH_PASTE']);
    assert.deepEqual(old.calls, expected);
    assert.equal(await fresh.awards.flush(), true);
    assert.deepEqual(fresh.calls, [
      ['unlocked', 'ACH_PASTE'],
      ['unlock', 'ACH_PASTE'],
    ]);
  }
});

void test('backfill, missing data, delayed flush, failed store and reconnect never replay an old progress alert', async () => {
  for (const testCase of ['empty', 'first', 'load', 'delay', 'store', 'read']) {
    let connected = !['store', 'read'].includes(testCase);
    const { awards, calls } = client({
      getStat: () => (testCase === 'read' && !connected ? null : 0),
      setStat: () => connected,
    });
    if (testCase !== 'first')
      awards.offer(testCase === 'empty' ? null : text());
    const crossed = text({ bestCombo: 28 });
    awards.offer(crossed, testCase === 'load' ? 'load' : 'live');
    if (testCase === 'delay') await Promise.resolve();
    assert.equal(await awards.flush(), connected);
    connected = true;
    assert.equal(await awards.flush(), true);
    assert.equal(awards.offer(crossed, 'live'), false);
    assert.equal(await awards.flush(), true);
    assert.deepEqual(
      calls.filter(([key]) => key === 'progress'),
      [],
    );
  }
});

void test('a Steam high, a known or unreadable achievement and a completed goal each suppress the halfway popup', async () => {
  for (const [stat, unlocked, value, feats] of [
    [25, false, 26, []],
    [54, false, 26, []],
    [0, true, 31, []],
    [0, null, 31, []],
    [0, false, 32, ['fifty']],
    [0, false, 50, ['fifty']],
    [0, false, 150, ['fifty', 'carpal']],
  ]) {
    const { awards, calls } = client({
      getStat: () => stat,
      unlocked: () => unlocked,
    });
    awards.offer(text());
    awards.offer(text({ bestCombo: value, feats }), 'live');
    assert.equal(await awards.flush(), true);
    assert.deepEqual(
      calls.filter(([key]) => key === 'progress'),
      [],
    );
  }
});

void test('a pending progress read never delays settlement or sends after a new save or account closure', async () => {
  for (const close of [true, false]) {
    const wait = Promise.withResolvers();
    const { awards, calls } = client({ unlocked: () => wait.promise });
    awards.offer(text());
    awards.offer(text({ bestCombo: 25 }), 'live');
    assert.equal(await awards.flush(), true);
    assert.deepEqual(calls.at(-1), ['unlocked', 'ACH_FIFTY']);
    if (close) awards.close();
    else awards.offer(text({ bestCombo: 29 }), 'live');
    wait.resolve(false);
    await wait.promise;
    assert.equal(await awards.flush(), !close);
    assert.deepEqual(
      calls.filter(([key]) => key === 'progress'),
      [],
    );
  }
});

void test('two crossings produce one optional popup and denial never repeats the notice or stat write', async () => {
  for (const progress of [
    () => false,
    () => Promise.reject(new Error('Offline')),
  ]) {
    const { awards, calls } = client({ progress });
    awards.offer(text());
    awards.offer(text({ bestCombo: 26, best: 510000 }), 'live');
    assert.equal(await awards.flush(), true);
    assert.equal(await awards.flush(), true);
    assert.deepEqual(
      calls.filter(([key]) => key === 'progress'),
      [['progress', 'ACH_FIFTY', 26, 50]],
    );
    assert.equal(calls.filter(([key]) => key === 'setStat').length, 2);
  }
});
