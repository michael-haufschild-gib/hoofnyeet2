import assert from 'node:assert/strict';
import test from 'node:test';
import { INITIAL_HOST, type PlatformEvent } from '../src/index.ts';
import { at, FLUSH, SUSPEND, table, WAKE } from './support/table.ts';

const hidden = (e: 'hidden' | 'pagehide'): PlatformEvent => ({
  type: 'life',
  event: e,
});

void test('hostReducer pauses, suspends audio, banks as hidden, flushes and writes an unclean token when a running page hides, and marks the exit clean on pagehide', () => {
  assert.deepEqual(
    ...table([
      [
        'hidden while playing',
        at(),
        hidden('hidden'),
        at({ page: 'hidden', reasons: ['hidden'] }),
        [
          { type: 'pause', reason: 'hidden' },
          SUSPEND,
          { type: 'settle', why: 'hidden' },
          FLUSH,
          { type: 'token', to: 'unclean' },
        ],
      ],
      [
        'pagehide while playing',
        at(),
        hidden('pagehide'),
        at({ page: 'hidden', reasons: ['hidden'] }),
        [
          { type: 'pause', reason: 'hidden' },
          SUSPEND,
          { type: 'settle', why: 'hidden' },
          FLUSH,
          { type: 'token', to: 'clean' },
        ],
      ],
      [
        'hidden while paused by the player: audio is suspended already',
        at({ reasons: ['user'] }),
        hidden('hidden'),
        at({ page: 'hidden', reasons: ['user', 'hidden'] }),
        [
          { type: 'pause', reason: 'hidden' },
          { type: 'settle', why: 'hidden' },
          FLUSH,
          { type: 'token', to: 'unclean' },
        ],
      ],
      [
        'pagehide after hidden: banked once, the exit marked clean',
        at({ page: 'hidden', reasons: ['hidden'] }),
        hidden('pagehide'),
        at({ page: 'hidden', reasons: ['hidden'] }),
        [FLUSH, { type: 'token', to: 'clean' }],
      ],
      [
        'hidden while loading: nothing to bank yet',
        INITIAL_HOST,
        hidden('hidden'),
        { ...INITIAL_HOST, page: 'hidden', reasons: ['hidden'] },
        [],
      ],
      [
        'hidden after the run ended: banked already',
        at({ phase: 'ended' }),
        hidden('hidden'),
        at({ phase: 'ended', page: 'hidden' }),
        [SUSPEND, FLUSH],
      ],
    ]),
  );
});

void test('hostReducer marks the exit clean on a pagehide in every phase, after the end, a failure and during a load, without banking failed or loading runs', () => {
  const frame = { error: 'frame', retry: true, detail: 'Error: boom' } as const;
  const clean = { type: 'token', to: 'clean' } as const;
  assert.deepEqual(
    ...table([
      [
        'pagehide after the run ended',
        at({ phase: 'ended' }),
        hidden('pagehide'),
        at({ phase: 'ended', page: 'hidden' }),
        [SUSPEND, FLUSH, clean],
      ],
      [
        'pagehide after a frame failure',
        at({ phase: 'failed', failure: frame }),
        hidden('pagehide'),
        at({ phase: 'failed', failure: frame, page: 'hidden' }),
        [clean],
      ],
      [
        'pagehide while the level loads again after Again',
        INITIAL_HOST,
        hidden('pagehide'),
        { ...INITIAL_HOST, page: 'hidden', reasons: ['hidden'] },
        [clean],
      ],
      [
        'hidden after a frame failure',
        at({ phase: 'failed', failure: frame }),
        hidden('hidden'),
        at({ phase: 'failed', failure: frame, page: 'hidden' }),
        [],
      ],
    ]),
  );
});

void test('hostReducer shows the page again on visible and on a back-forward pageshow without resuming, and checks the GPU and audio after the restore', () => {
  const away = at({ page: 'hidden', reasons: ['hidden'] });
  assert.deepEqual(
    ...table([
      [
        'visible',
        away,
        { type: 'life', event: 'visible' },
        at({ reasons: ['hidden'] }),
        [],
      ],
      [
        'restored',
        away,
        { type: 'life', event: 'restored' },
        at({ reasons: ['hidden'] }),
        [{ type: 'check' }],
      ],
      ['resume while hidden', away, { type: 'resume' }, away, []],
      [
        'resume once shown',
        at({ reasons: ['hidden'] }),
        { type: 'resume' },
        at(),
        [WAKE, { type: 'resume' }],
      ],
      ['focus', at(), { type: 'life', event: 'focus' }, at(), []],
    ]),
  );
});

void test('hostReducer pauses on blur, an interrupted audio device, a stall and the player pause key, suspending audio only for the first reason', () => {
  assert.deepEqual(
    ...table([
      [
        'blur',
        at(),
        { type: 'life', event: 'blur' },
        at({ reasons: ['blur'] }),
        [{ type: 'pause', reason: 'blur' }, SUSPEND],
      ],
      [
        'audio interrupted (a call, Siri)',
        at(),
        { type: 'audio', state: 'interrupted' },
        at({ reasons: ['audio-interrupted'] }),
        [{ type: 'pause', reason: 'audio-interrupted' }, SUSPEND],
      ],
      [
        'audio running again',
        at({ reasons: ['audio-interrupted'] }),
        { type: 'audio', state: 'running' },
        at({ reasons: ['audio-interrupted'] }),
        [],
      ],
      [
        'stall',
        at(),
        { type: 'stall' },
        at({ reasons: ['stall'] }),
        [{ type: 'pause', reason: 'stall' }, SUSPEND],
      ],
      [
        'stall while paused',
        at({ reasons: ['user'] }),
        { type: 'stall' },
        at({ reasons: ['user', 'stall'] }),
        [{ type: 'pause', reason: 'stall' }],
      ],
      [
        'pause twice',
        at({ reasons: ['user'] }),
        { type: 'pause' },
        at({ reasons: ['user'] }),
        [],
      ],
      [
        'pause while loading',
        INITIAL_HOST,
        { type: 'pause' },
        INITIAL_HOST,
        [],
      ],
    ]),
  );
});

void test('hostReducer holds only the runner for loading, and a late asset cannot release a user pause or lost focus', () => {
  const waiting = at({ reasons: ['loading'] });
  const user = at({ reasons: ['loading', 'user'] });
  const blur = at({ reasons: ['loading', 'blur'] });
  const ready = { type: 'resume', reason: 'loading' } as const;
  assert.deepEqual(
    ...table([
      [
        'awaiting pictures',
        at(),
        { type: 'pause', reason: 'loading' },
        waiting,
        [{ type: 'pause', reason: 'loading' }],
      ],
      ['pictures ready', waiting, ready, at(), [{ type: 'resume' }]],
      [
        'the player pauses during loading',
        waiting,
        { type: 'pause' },
        user,
        [{ type: 'pause', reason: 'user' }, SUSPEND],
      ],
      [
        'the window loses focus during loading',
        waiting,
        { type: 'life', event: 'blur' },
        blur,
        [{ type: 'pause', reason: 'blur' }, SUSPEND],
      ],
      ['still out of focus', blur, ready, at({ reasons: ['blur'] }), []],
      ['still paused', user, ready, at({ reasons: ['user'] }), []],
      [
        'a gesture cannot skip the download',
        waiting,
        { type: 'resume' },
        waiting,
        [],
      ],
      ['the player is waiting too', user, { type: 'resume' }, user, []],
      [
        'ready while hidden',
        at({ page: 'hidden', reasons: ['hidden', 'loading'] }),
        ready,
        at({ page: 'hidden', reasons: ['hidden'] }),
        [],
      ],
      [
        'player resumes after the download',
        at({ reasons: ['user'] }),
        { type: 'resume' },
        at(),
        [WAKE, { type: 'resume' }],
      ],
    ]),
  );
});
