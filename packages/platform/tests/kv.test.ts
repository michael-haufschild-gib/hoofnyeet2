import assert from 'node:assert/strict';
import test from 'node:test';
import { createScope } from '@kiln/core';
import { kvFailureOf, webKv } from '../src/kv.ts';
import { domError, FakePage, MemoryStorage } from './support/page.ts';

void test('the kv stores, reads and removes text in localStorage and answers ok for each change', () => {
  const page = new FakePage();
  const kv = webKv(page, createScope('test'));
  assert.equal(kv.get('fury'), null);
  assert.equal(kv.set('fury', '{"version":1}'), 'ok');
  assert.equal(page.memory.items.get('fury'), '{"version":1}');
  assert.equal(kv.get('fury'), '{"version":1}');
  assert.equal(kv.remove('fury'), 'ok');
  assert.equal(page.memory.items.has('fury'), false);
});

void test('a full store answers quota for QuotaExceededError, Firefox NS_ERROR_DOM_QUOTA_REACHED and the legacy codes 22 and 1014', () => {
  const failures = [
    domError('QuotaExceededError'),
    domError('NS_ERROR_DOM_QUOTA_REACHED'),
    domError('UnknownError', 22),
    domError('UnknownError', 1014),
  ].map((error) => {
    const page = new FakePage();
    const kv = webKv(page, createScope('test'));
    page.memory.failure = error;
    return kv.set('fury', 'text');
  });
  assert.deepEqual(failures, ['quota', 'quota', 'quota', 'quota']);
});

void test('a SecurityError or any other throw from storage answers blocked, and reads under it return null without throwing', () => {
  const page = new FakePage();
  const kv = webKv(page, createScope('test'));
  page.memory.items.set('fury', 'kept');
  page.memory.failure = domError('SecurityError');
  assert.equal(kv.set('fury', 'text'), 'blocked');
  assert.equal(kv.remove('fury'), 'blocked');
  assert.equal(kv.get('fury'), null);
  page.memory.failure = new TypeError('engine refused');
  assert.equal(kv.set('fury', 'text'), 'blocked');
  assert.equal(kvFailureOf('a thrown string'), 'blocked');
});

void test('a page whose localStorage getter throws (a sandboxed frame) reads null and answers blocked to every write', () => {
  const page = new FakePage();
  page.storageRefusal = domError('SecurityError');
  const kv = webKv(page, createScope('test'));
  assert.equal(kv.get('fury'), null);
  assert.equal(kv.set('fury', 'text'), 'blocked');
  assert.equal(kv.remove('fury'), 'blocked');
});

void test('a page with no localStorage at all reads null and answers unavailable to every write', () => {
  const page = new FakePage();
  page.storage = null;
  const kv = webKv(page, createScope('test'));
  assert.equal(kv.get('fury'), null);
  assert.equal(kv.set('fury', 'text'), 'unavailable');
  assert.equal(kv.remove('fury'), 'unavailable');
});

void test('watchers hear another tab change and remove a key of localStorage, but not sessionStorage events', () => {
  const page = new FakePage();
  const kv = webKv(page, createScope('test'));
  const heard: [string, string | null][] = [];
  kv.watch((key, text) => heard.push([key, text]));
  page.fire('storage', {
    key: 'fury',
    newValue: 'new',
    storageArea: page.memory,
  });
  page.fire('storage', {
    key: 'fury',
    newValue: null,
    storageArea: page.memory,
  });
  page.fire('storage', {
    key: 'fury',
    newValue: 'session',
    storageArea: new MemoryStorage(),
  });
  assert.deepEqual(heard, [
    ['fury', 'new'],
    ['fury', null],
  ]);
});

void test('another tab clearing localStorage reports every key this page used as removed, in the order it first used them', () => {
  const page = new FakePage();
  const kv = webKv(page, createScope('test'));
  kv.get('kiln:fury:save');
  kv.set('kiln:fury:resume', '{}');
  kv.remove('kiln:fury:old');
  const heard: [string, string | null][] = [];
  kv.watch((key, text) => heard.push([key, text]));
  page.fire('storage', { key: null, newValue: null, storageArea: page.memory });
  assert.deepEqual(heard, [
    ['kiln:fury:save', null],
    ['kiln:fury:resume', null],
    ['kiln:fury:old', null],
  ]);
});

void test('after its scope is disposed the kv hears no storage events, and a watcher it ended hears none before that', () => {
  const page = new FakePage();
  const scope = createScope('test');
  const kv = webKv(page, scope);
  const heard: string[] = [];
  const stop = kv.watch((key) => heard.push(`stopped ${key}`));
  kv.watch((key) => heard.push(`kept ${key}`));
  stop();
  page.fire('storage', { key: 'a', newValue: '1', storageArea: page.memory });
  scope.dispose();
  page.fire('storage', { key: 'b', newValue: '2', storageArea: page.memory });
  assert.deepEqual(heard, ['kept a']);
});
