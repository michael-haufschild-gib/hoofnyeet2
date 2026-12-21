import assert from 'node:assert/strict';
import test from 'node:test';
import {
  type ProfileChange,
  type ProfileWriter,
  readProfile,
} from '../src/index.ts';
import { SCHEMA, saved } from './support/coins.ts';

const initial = [
  { key: 'test:save', text: null, revision: 0 },
  { key: 'old-gold', text: '31', revision: 8 },
  { key: 'boot', text: null, revision: 0 },
];
function disk(rows: ProfileChange[]) {
  const writer: ProfileWriter = {
    async commit(job) {
      rows.push(job);
      return { status: 'ok', revision: job.revision };
    },
  };
  return writer;
}

void test('an installed store rejects partial, duplicate and invalid revisions before opening its mirror', () => {
  const sent: ProfileChange[] = [];
  const load = (rows: ProfileChange[]) =>
    readProfile(disk(sent), rows, SCHEMA, ['boot']);
  const first = { key: 'test:save', text: null, revision: 0 };
  for (const revision of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1])
    assert.throws(
      () => load([{ ...first, revision }, ...initial.slice(1)]),
      /Invalid/,
    );
  assert.throws(() => load([first, first, ...initial.slice(2)]), /Incomplete/);
  assert.throws(() => load(initial.slice(1)), /Incomplete/);
  assert.throws(() => load([...initial, first]), /Incomplete/);
  assert.deepEqual(sent, []);
});

void test('a protected campaign preserves its original bytes while a device write supersedes the largest previous revision', async () => {
  for (const text of ['broken', '{"version":800,"data":{}}']) {
    const sent: ProfileChange[] = [];
    const profile = readProfile(
      disk(sent),
      [{ key: SCHEMA.key, text, revision: 2 }, ...initial.slice(1)],
      SCHEMA,
      ['boot'],
    );
    assert.equal(profile.get(SCHEMA.key), text);
    assert.equal(profile.set(SCHEMA.key, saved(30)), 'blocked');
    assert.equal(profile.remove('old-gold'), 'blocked');
    assert.equal(profile.set('boot', 'tick'), 'ok');
    assert.equal(await profile.drain(), true);
    assert.deepEqual(sent, [{ key: 'boot', text: 'tick', revision: 9 }]);
  }
});

void test('a visibility drain triggered as writing begins joins the pending commit instead of sending the same revision twice', async () => {
  const sent: ProfileChange[] = [];
  const profile = readProfile(disk(sent), initial, SCHEMA, ['boot']);
  const drains: Promise<boolean>[] = [];
  const off = profile.observe(() => {
    if (profile.status() === 'writing') drains.push(profile.drain());
  });
  assert.equal(profile.get('old-gold'), '31');
  assert.equal(profile.set(SCHEMA.key, saved(31)), 'ok');
  drains.push(profile.drain());
  assert.deepEqual(await Promise.all(drains), [true, true]);
  assert.deepEqual(sent, [{ key: SCHEMA.key, text: saved(31), revision: 9 }]);
  assert.equal(profile.status(), 'saved');
  off();
});
