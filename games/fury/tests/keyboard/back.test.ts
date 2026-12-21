import assert from 'node:assert/strict';
import test from 'node:test';
import type { RunStatus } from '../../../../packages/host/src/index';
import type { FuryServices } from '../../src/launch';
import { arenaBack, furyBack } from '../../src/ui/keyboard/back';

void test('system Back can minimize only an idle title, never the opening press or an unmounted page', () => {
  const page = furyBack();
  const starting = { current: false };
  const listener: Parameters<
    NonNullable<FuryServices['onSystemBack']>
  >[0] = () => page.request(starting.current);
  assert.equal(listener(), 'handled');
  const leave = page.claim(() => 'title');
  assert.equal(listener(), 'title');
  starting.current = true;
  assert.equal(listener(), 'handled');
  leave();
  starting.current = false;
  assert.equal(listener(), 'handled');
});

void test('system Back takes one committed dialog, follows a changed submenu and ignores stale cleanup', () => {
  const page = furyBack();
  const visited: string[] = [];
  page.claim(() => 'title');
  const controls = page.claim(() => () => visited.push('controls'));
  let capturing = true;
  const editor = page.claim(() => () => {
    visited.push(capturing ? 'cancel change' : 'editor');
    capturing = false;
  });
  assert.equal(page.request(false), 'handled');
  assert.deepEqual(visited, ['cancel change']);
  assert.equal(page.request(false), 'handled');
  editor();
  const practice = page.claim(() => () => visited.push('practice'));
  editor();
  assert.equal(page.request(false), 'handled');
  practice();
  assert.equal(page.request(false), 'handled');
  assert.deepEqual(visited, [
    'cancel change',
    'editor',
    'practice',
    'controls',
  ]);
  controls();
  assert.equal(page.request(false), 'title');
});

void test('system Back leaving Practice cannot also release the paused lesson it uncovers', () => {
  const page = furyBack();
  const visited: string[] = [];
  page.claim(() => () => visited.push('resume'));
  const dispose = page.claim(() => () => {
    visited.push('close practice');
    dispose();
  });
  assert.equal(page.request(true), 'handled');
  assert.deepEqual(visited, []);
  assert.equal(page.request(false), 'handled');
  assert.deepEqual(visited, ['close practice']);
  assert.equal(page.request(false), 'handled');
  assert.deepEqual(visited, ['close practice', 'resume']);
});

const running: RunStatus = { kind: 'running' };
const paused: RunStatus = { kind: 'paused', reasons: ['user'] };

void test('system Back pauses combat, count-in, perk and demolition, and resumes only a manual pause', () => {
  for (const phase of [
    'wave',
    'lull',
    'boss',
    'intro',
    'clear',
    'pick',
    'demolition',
  ] as const) {
    assert.equal(arenaBack(running, phase, null, false), 'pause');
    assert.equal(arenaBack(paused, phase, null, false), 'resume');
  }
  for (const reason of [
    'hidden',
    'context-lost',
    'loading',
    'blur',
    'stall',
    'audio-interrupted',
  ] as const) {
    assert.equal(
      arenaBack({ kind: 'paused', reasons: [reason] }, 'pick', null, false),
      null,
    );
    assert.equal(
      arenaBack(
        { kind: 'paused', reasons: ['user', reason] },
        'pick',
        null,
        false,
      ),
      null,
    );
  }
});

void test('system Back keeps transfer and the Again reveal inert and takes Title only from the report or a moved save', () => {
  const ended: RunStatus = { kind: 'ended' };
  assert.equal(arenaBack(null, undefined, null, false), null);
  assert.equal(arenaBack({ kind: 'booting' }, 'intro', null, false), null);
  assert.equal(arenaBack(running, 'travel', null, false), null);
  assert.equal(
    arenaBack({ kind: 'loading', progress: 0.5 }, 'intro', null, false),
    null,
  );
  assert.equal(arenaBack(running, 'dead', null, false), null);
  assert.equal(arenaBack(ended, 'dead', null, false), null);
  assert.equal(arenaBack(ended, 'dead', 'again', false), null);
  assert.equal(arenaBack(ended, 'dead', 'report', false), 'quit');
  assert.equal(arenaBack(paused, 'pick', null, true), 'quit');
});
