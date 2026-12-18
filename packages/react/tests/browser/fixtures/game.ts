import type { GestureKind } from '@kiln/core';
import { createHost, type Host, type Run, type RunStatus } from '@kiln/host';
import { createElement, type ReactElement, StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  FakePlatform,
  type FixtureMount,
  metronome,
  MetronomeProbe,
} from '../../../../testkit/src/index.ts';
import {
  GameViewport,
  type PageHost,
  useCommand,
  useGame,
  useHost,
  useSignal,
} from '../../../src/index.ts';
import type { Metronome } from '../../support/metronome.ts';

const OPTIONS = { seed: 7, level: 1 };
const GAME = { ...metronome, scene: () => [new MetronomeProbe('probe')] };
const GESTURES: readonly GestureKind[] = ['pointerdown', 'keydown', 'click'];

/**
 * The page the React fixture plays on: the real host (createHost: the
 * WebGL2 render host, Web Audio, the media loader) over the testkit's
 * FakePlatform, for packages/react's tests may import @kiln/host but not
 * @kiln/platform. The platform's part is played here as webPlatform plays
 * it: frames from requestAnimationFrame, the page's gestures from window
 * capture listeners (so a click unlocks and resumes audio inside its
 * handler), and the lifecycle from hide() and show().
 */
class Page {
  readonly platform = new FakePlatform({
    startMs: performance.now(),
    viewport: { width: 640, height: 360 },
  });
  /** How many times useHost asked for a host. */
  made = 0;
  host: Host | null = null;
  run: Run<Metronome> | null = null;
  /** The canvas, audio context and viewport box mark() saw. */
  marked: {
    canvas: Element | null;
    audio: unknown;
    box: Element | null;
  } | null = null;

  constructor() {
    const frame = (stamp: number) => {
      this.platform.frame(Math.max(stamp, this.platform.frames.now()));
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    for (const kind of GESTURES)
      window.addEventListener(kind, () => this.platform.input.gesture(kind), {
        capture: true,
      });
  }

  /** useHost's create: one host per page, counted. */
  readonly create = async (container: HTMLElement) => {
    this.made += 1;
    const host = await createHost(container, this.platform, {
      debug: true,
      catalog: metronome.catalog,
    });
    if (host !== 'unsupported') this.host = host;
    return host;
  };

  /** Starts the metronome on `host`, kept for the handle. */
  start(host: Host): Run<Metronome> {
    this.run = host.start<Metronome>(GAME, OPTIONS);
    return this.run;
  }

  /** The canvas drawn on now, the one inside the viewport box. */
  canvas(): Element | null {
    return document.querySelector('[data-kiln-viewport] canvas');
  }

  /** GameViewport's box in the page now. */
  box(): Element | null {
    return document.querySelector('[data-kiln-viewport]');
  }
}

/** A run's status as one line: its kind, and why it is paused or failed. */
function statusLine(status: RunStatus | null): string {
  if (status === null) return 'no run';
  if (status.kind === 'paused') return `paused: ${status.reasons.join(', ')}`;
  if (status.kind === 'failed')
    return `failed: ${status.error} (${status.detail})`;
  return status.kind;
}

/** Where the viewport box `now` stands against `marked`, the one mark() saw: the same, or what became of the old one. */
function boxLine(marked: Element | null, now: Element | null): string {
  if (now !== null && now === marked) return 'the marked box';
  const fresh = now === null ? 'no box' : 'a new box';
  if (marked === null) return `${fresh}; none was marked`;
  const where = marked.isConnected ? 'in the page' : 'gone';
  return `${fresh}; the marked one is ${where} and holds ${marked.childElementCount}`;
}

/** What useHost gave, as one word. */
function hostLine(host: PageHost): string {
  if (host === null) return 'booting';
  return host === 'unsupported' ? 'unsupported' : 'ready';
}

/** A button that runs `act` on click; disabled while `act` is null. */
function button(label: string, act: (() => void) | null): ReactElement {
  return createElement(
    'button',
    { type: 'button', disabled: act === null, onClick: act ?? undefined },
    label,
  );
}

/** What the keyed part of the page gets: the page, its run, and where Play hands a new run. */
interface ScreenProps {
  readonly page: Page;
  readonly run: Run<Metronome> | null;
  readonly onRun: (run: Run<Metronome>) => void;
}

/**
 * The metronome's screen in React: the viewport (or, after Menu, a screen
 * without it), its run's status, screen and UI, and its buttons. It holds
 * useHost and GameViewport, so a new key remounts both.
 */
function Screen({ page, run, onRun }: ScreenProps): ReactElement {
  const host = useHost(page.create);
  const [view, setView] = useState<'game' | 'menu'>('game');
  const status = useSignal(run === null ? null : run.status);
  const screen = useSignal(run === null ? null : run.screen);
  const ui = useGame(
    run,
    (shown) => `${shown.hits} hits, ${shown.misses} misses, ${shown.left} left`,
  );
  const tap = useCommand(run);
  const ready = host === null || host === 'unsupported' ? null : host;
  const play = () => {
    if (ready !== null) onRun(page.start(ready));
  };
  return createElement(
    'section',
    null,
    view === 'game'
      ? createElement(GameViewport, { host, className: 'kiln-stage' })
      : createElement('p', { 'data-testid': 'menu' }, 'menu'),
    createElement('output', { 'data-testid': 'host' }, hostLine(host)),
    createElement('output', { 'data-testid': 'status' }, statusLine(status)),
    createElement('output', { 'data-testid': 'screen' }, screen ?? 'none'),
    createElement('output', { 'data-testid': 'ui' }, ui ?? 'no snapshot'),
    button('Play', ready === null ? null : play),
    button('L', run && (() => tap({ type: 'tap', lane: 'L' }))),
    button('R', run && (() => tap({ type: 'tap', lane: 'R' }))),
    button('Resume', run && (() => run.resume())),
    button('Again', run && (() => run.restart(OPTIONS))),
    view === 'game'
      ? button('Menu', () => setView('menu'))
      : button('Game', () => setView('game')),
  );
}

/**
 * The page's React tree: the run, kept above Screen, and Remount, which
 * gives Screen a new key. React then unmounts Screen and mounts a fresh
 * one in one commit, as StrictMode's second mount and Fast Refresh do in a
 * development build (the e2e build is production React, which mounts
 * once): useHost lets go and holds again, and GameViewport moves the
 * host's container into a new box.
 */
function App({ page }: { page: Page }): ReactElement {
  const [run, setRun] = useState<Run<Metronome> | null>(null);
  const [mounts, setMounts] = useState(1);
  return createElement(
    'main',
    null,
    createElement(Screen, { key: mounts, page, run, onRun: setRun }),
    button('Remount', () => setMounts((count) => count + 1)),
  );
}

/** Resolves after `frames` animation frames. */
function frames(count: number): Promise<void> {
  return new Promise((resolve) => {
    let left = count;
    const next = () => {
      left -= 1;
      if (left <= 0) resolve();
      else requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  });
}

/**
 * The metronome booted by @kiln/react inside StrictMode. The handle
 * reports what React cannot show: the taps the run logged, the last tick
 * stepped, the page's hiding, and whether the host's canvas, audio context
 * and viewport box are the ones mark() saw.
 */
const mount: FixtureMount = (root) => {
  const style = document.createElement('style');
  style.textContent = '.kiln-stage { width: 640px; height: 360px; }';
  document.head.append(style);
  const page = new Page();
  createRoot(root).render(
    createElement(StrictMode, null, createElement(App, { page })),
  );
  const played = () => {
    if (page.run === null) throw new Error('press Play first');
    return page.run.log();
  };
  return {
    taps: () => played().inputs.map(([, lane]) => lane),
    tick: () => played().end,
    frames,
    hide: () => page.platform.emit('hidden'),
    show: () => page.platform.emit('visible'),
    mark: () => {
      page.marked = {
        canvas: page.canvas(),
        audio: page.host?.audio.device.context ?? null,
        box: page.box(),
      };
    },
    devices: () => ({
      made: page.made,
      canvases: document.querySelectorAll('canvas').length,
      inViewport: page.canvas()?.parentElement?.className ?? null,
      sameCanvas: page.marked !== null && page.canvas() === page.marked.canvas,
      sameAudio:
        page.marked !== null &&
        page.host?.audio.device.context === page.marked.audio,
      box:
        page.marked === null
          ? 'unmarked'
          : boxLine(page.marked.box, page.box()),
      audio: page.host?.audio.device.state ?? null,
    }),
  };
};

export default mount;
