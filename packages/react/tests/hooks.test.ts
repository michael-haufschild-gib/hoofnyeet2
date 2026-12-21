import assert from 'node:assert/strict';
import test from 'node:test';
import { type Signal, signal } from '@kiln/core';
import type { RunStatus } from '@kiln/host';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type {
  MetronomeCommand,
  MetronomeScreen,
  MetronomeUi,
} from '../../testkit/src/index.ts';
import { pickedReader } from '../src/hooks.ts';
import {
  GameViewport,
  useCommand,
  useGame,
  useHost,
  usePreparedHost,
  useSignal,
} from '../src/index.ts';

/** What useGame reads of a run: its UI snapshot, null until the first. */
interface Snapshots {
  readonly ui: Signal<MetronomeUi | null>;
}

/** The hits useGame picks from `run`, as text. */
function Hits({ run }: { run: Snapshots | null }): ReactElement {
  const hits = useGame(run, (ui) => ui.hits);
  return createElement('output', null, String(hits));
}

void test("useGame renders what its pick takes from the run's current UI snapshot, and null before the run has one and without a run", () => {
  const ui = signal<MetronomeUi | null>(null);
  assert.equal(
    renderToStaticMarkup(createElement(Hits, { run: { ui } })),
    '<output>null</output>',
  );
  ui.set({ hits: 3, misses: 1, left: 4 });
  assert.equal(
    renderToStaticMarkup(createElement(Hits, { run: { ui } })),
    '<output>3</output>',
  );
  assert.equal(
    renderToStaticMarkup(createElement(Hits, { run: null })),
    '<output>null</output>',
  );
});

/** A run's status kind and screen, as useSignal reads them. */
function Where({
  status,
  screen,
}: {
  status: Signal<RunStatus> | null;
  screen: Signal<MetronomeScreen> | null;
}): ReactElement {
  const now = useSignal(status);
  const on = useSignal(screen);
  return createElement('p', null, `${now?.kind ?? 'none'} on ${on ?? 'none'}`);
}

void test("useSignal renders a run's status and screen as they stand when rendered, and null without a signal", () => {
  const status = signal<RunStatus>({ kind: 'running' });
  const screen = signal<MetronomeScreen>('play');
  assert.equal(
    renderToStaticMarkup(createElement(Where, { status, screen })),
    '<p>running on play</p>',
  );
  status.set({ kind: 'paused', reasons: ['hidden'] });
  screen.set('result');
  assert.equal(
    renderToStaticMarkup(createElement(Where, { status, screen })),
    '<p>paused on result</p>',
  );
  assert.equal(
    renderToStaticMarkup(createElement(Where, { status: null, screen: null })),
    '<p>none on none</p>',
  );
});

/** What useCommand sends to: a run's command(). */
interface Commanded {
  command(c: MetronomeCommand): void;
}

/** Hands `got` the function useCommand gives for `run`. */
function Sender({
  run,
  got,
}: {
  run: Commanded | null;
  got: (send: (c: MetronomeCommand) => void) => void;
}): null {
  got(useCommand(run));
  return null;
}

void test('useCommand gives a function that sends the run each command in the order sent, and one that sends nothing without a run', () => {
  const sent: MetronomeCommand[] = [];
  const run: Commanded = { command: (c) => sent.push(c) };
  const sends: ((c: MetronomeCommand) => void)[] = [];
  renderToStaticMarkup(
    createElement(Sender, { run, got: (send) => sends.push(send) }),
  );
  renderToStaticMarkup(
    createElement(Sender, { run: null, got: (send) => sends.push(send) }),
  );
  const [toRun, toNone] = sends;
  toRun?.({ type: 'tap', lane: 'L' });
  toNone?.({ type: 'tap', lane: 'R' });
  toRun?.({ type: 'tap', lane: 'R' });
  assert.equal(sends.length, 2);
  assert.deepEqual(sent, [
    { type: 'tap', lane: 'L' },
    { type: 'tap', lane: 'R' },
  ]);
});

/** What useHost gives on this render, as text. */
function Booting({
  create,
}: {
  create: () => Promise<'unsupported'>;
}): ReactElement {
  const host = useHost(create);
  return createElement('output', null, host === null ? 'booting' : 'made');
}

function FirstScreen({ create }: { create: () => Promise<'unsupported'> }) {
  const page = usePreparedHost(create);
  return createElement(GameViewport, { host: page });
}

void test('useHost reads null on the first render, before the effect that makes the host has run, and calls no create during render', () => {
  let asked = 0;
  const create = () => {
    asked += 1;
    return Promise.resolve<'unsupported'>('unsupported');
  };
  assert.equal(
    renderToStaticMarkup(createElement(Booting, { create })),
    '<output>booting</output>',
  );
  assert.equal(
    renderToStaticMarkup(createElement(FirstScreen, { create })),
    '<div data-kiln-viewport=""></div>',
  );
  assert.equal(asked, 0);
});

void test('GameViewport renders an empty data-kiln-viewport box while there is no host and on a page that cannot run one', () => {
  assert.equal(
    renderToStaticMarkup(createElement(GameViewport, { host: null })),
    '<div data-kiln-viewport=""></div>',
  );
  assert.equal(
    renderToStaticMarkup(
      createElement(GameViewport, { host: 'unsupported', className: 'stage' }),
    ),
    '<div data-kiln-viewport=""></div>',
  );
});

void test('pickedReader picks again only when the value read changes, so a pick that builds an object gives the same object until then, and null for a null read', () => {
  let value: MetronomeUi | null = null;
  let picks = 0;
  const read = pickedReader(
    () => value,
    (ui) => {
      picks += 1;
      return { done: 8 - ui.left };
    },
  );
  assert.equal(read(), null);
  assert.equal(picks, 0);
  value = { hits: 1, misses: 0, left: 7 };
  const first = read();
  assert.deepEqual(first, { done: 1 });
  assert.equal(read(), first);
  assert.equal(picks, 1);
  value = { hits: 1, misses: 1, left: 6 };
  assert.deepEqual(read(), { done: 2 });
  assert.equal(picks, 2);
  value = null;
  assert.equal(read(), null);
  assert.equal(picks, 2);
});
