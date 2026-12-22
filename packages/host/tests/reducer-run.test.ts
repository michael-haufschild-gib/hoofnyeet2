import assert from 'node:assert/strict';
import test from 'node:test';
import { type HostEffect, INITIAL_HOST, statusOf } from '../src/index.ts';
import { at, FLUSH, SUSPEND, table, WAKE } from './support/table.ts';

void test('hostReducer pauses on a lost context, stays paused once it is restored or recreated until resumed, and fails the run without retry when the GPU fails', () => {
  const lost = at({ gpu: 'lost', reasons: ['context-lost'] });
  assert.deepEqual(
    ...table([
      [
        'lost',
        at(),
        { type: 'gpu', event: 'lost' },
        lost,
        [{ type: 'pause', reason: 'context-lost' }, SUSPEND],
      ],
      ['resume while lost', lost, { type: 'resume' }, lost, []],
      [
        'restored',
        lost,
        { type: 'gpu', event: 'restored' },
        at({ reasons: ['context-lost'] }),
        [],
      ],
      [
        'recreated',
        lost,
        { type: 'gpu', event: 'recreated' },
        at({ reasons: ['context-lost'] }),
        [],
      ],
      [
        'resume once it draws',
        at({ reasons: ['context-lost'] }),
        { type: 'resume' },
        at(),
        [WAKE, { type: 'resume' }],
      ],
      [
        'failed',
        lost,
        { type: 'gpu', event: 'failed' },
        at({
          gpu: 'failed',
          phase: 'failed',
          reasons: ['context-lost'],
          failure: {
            error: 'gpu',
            retry: false,
            detail: 'the GPU failed twice within a minute',
          },
        }),
        [{ type: 'settle', why: 'quit' }, FLUSH, { type: 'stop' }],
      ],
    ]),
  );
});

void test('hostReducer banks a cleared level and plays on, ends the run on a death or the final level, and ignores outcomes once it ended', () => {
  const ended = at({ phase: 'ended' });
  const end: readonly HostEffect[] = [
    FLUSH,
    { type: 'token', to: 'clear' },
    { type: 'flow', event: 'end' },
  ];
  assert.deepEqual(
    ...table([
      [
        'level',
        at(),
        { type: 'outcome', outcome: 'level' },
        at(),
        [
          { type: 'settle', why: 'level' },
          { type: 'token', to: 'unclean' },
        ],
      ],
      [
        'death',
        at(),
        { type: 'outcome', outcome: 'death' },
        ended,
        [{ type: 'settle', why: 'death' }, ...end],
      ],
      [
        'final',
        at(),
        { type: 'outcome', outcome: 'final' },
        ended,
        [{ type: 'settle', why: 'level' }, ...end],
      ],
      [
        'after the end',
        ended,
        { type: 'outcome', outcome: 'death' },
        ended,
        [],
      ],
    ]),
  );
});

void test('hostReducer starts a loaded level running, paused at once when the page hid during the load, and fails loads and frames with the failure kept', () => {
  const failure = {
    error: 'asset',
    retry: true,
    detail: 'group level failed',
  } as const;
  const frame = { error: 'frame', retry: true, detail: 'Error: boom' } as const;
  assert.deepEqual(
    ...table([
      [
        'loaded',
        INITIAL_HOST,
        { type: 'loaded' },
        at(),
        [{ type: 'token', to: 'unclean' }],
      ],
      [
        'a device interrupted before the runner existed',
        INITIAL_HOST,
        { type: 'loaded', audio: 'interrupted' },
        at({ reasons: ['audio-interrupted'] }),
        [
          { type: 'token', to: 'unclean' },
          { type: 'pause', reason: 'audio-interrupted' },
          SUSPEND,
        ],
      ],
      [
        'loaded while hidden',
        { ...INITIAL_HOST, page: 'hidden' },
        { type: 'loaded' },
        at({ page: 'hidden', reasons: ['hidden'] }),
        [
          { type: 'token', to: 'unclean' },
          { type: 'pause', reason: 'hidden' },
          SUSPEND,
        ],
      ],
      [
        'visible again before the level was ready',
        { ...INITIAL_HOST, reasons: ['hidden'] },
        { type: 'loaded' },
        at({ reasons: ['hidden'] }),
        [
          { type: 'token', to: 'unclean' },
          { type: 'pause', reason: 'hidden' },
          SUSPEND,
        ],
      ],
      ['loaded twice', at(), { type: 'loaded' }, at(), []],
      [
        'a load fails',
        INITIAL_HOST,
        { type: 'fail', ...failure },
        { ...INITIAL_HOST, phase: 'failed', failure },
        [{ type: 'stop' }],
      ],
      [
        'a frame throws',
        at(),
        { type: 'fail', ...frame },
        at({ phase: 'failed', failure: frame }),
        [{ type: 'settle', why: 'quit' }, FLUSH, { type: 'stop' }],
      ],
      [
        'a failed run fails no further',
        at({ phase: 'failed', failure: frame }),
        { type: 'fail', ...failure },
        at({ phase: 'failed', failure: frame }),
        [],
      ],
    ]),
  );
});

void test('hostReducer restarts an ended, paused or failed run into loading, resuming audio inside the gesture that asked whatever stopped it, and refuses a restart of a failure Retry cannot help', () => {
  const gpu = { error: 'gpu', retry: false, detail: 'warm failed' } as const;
  const frame = { error: 'frame', retry: true, detail: 'Error: boom' } as const;
  assert.deepEqual(
    ...table([
      [
        'after the end, audio suspended by a hide on the result screen',
        at({ phase: 'ended' }),
        { type: 'restart' },
        INITIAL_HOST,
        [WAKE, { type: 'flow', event: 'again' }],
      ],
      [
        'from the pause menu',
        at({ reasons: ['user'] }),
        { type: 'restart' },
        INITIAL_HOST,
        [
          WAKE,
          { type: 'settle', why: 'quit' },
          FLUSH,
          { type: 'flow', event: 'again' },
        ],
      ],
      [
        'retry a frame failure',
        at({ phase: 'failed', failure: frame }),
        { type: 'restart' },
        INITIAL_HOST,
        [WAKE, { type: 'flow', event: 'again' }],
      ],
      [
        'no retry for the GPU',
        at({ phase: 'failed', failure: gpu }),
        { type: 'restart' },
        at({ phase: 'failed', failure: gpu }),
        [],
      ],
    ]),
  );
});

void test('statusOf reads loading with its progress, running, paused with its reasons, ended and failed with its error, retry and detail', () => {
  const frame = { error: 'frame', retry: true, detail: 'Error: boom' } as const;
  assert.deepEqual(
    [
      statusOf(INITIAL_HOST, 0.25),
      statusOf(at(), 1),
      statusOf(at({ reasons: ['hidden', 'stall'] }), 1),
      statusOf(at({ phase: 'ended' }), 1),
      statusOf(at({ phase: 'failed', failure: frame }), 1),
    ],
    [
      { kind: 'loading', progress: 0.25 },
      { kind: 'running' },
      { kind: 'paused', reasons: ['hidden', 'stall'] },
      { kind: 'ended' },
      { kind: 'failed', error: 'frame', retry: true, detail: 'Error: boom' },
    ],
  );
});
