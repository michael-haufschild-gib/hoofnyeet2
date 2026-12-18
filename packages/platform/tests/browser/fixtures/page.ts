import type {
  Json,
  LifecycleEvent,
  SaveSchema,
  ViewportInfo,
} from '@kiln/core';
import type { FixtureMount } from '../../../../testkit/src/index.ts';
import { type ActionZone, openStore, webPlatform } from '../../../src/index.ts';

/** The save the lifecycle spec writes: a number of coins, version 1. */
const COINS: SaveSchema<number> = {
  key: 'platform-e2e:coins',
  version: 1,
  fresh: () => 0,
  parse: (raw) => (typeof raw === 'number' ? raw : 0),
  migrate: {},
};

/** One action as the page saw it: its stamp, and performance.now() when it arrived. */
interface Stamp {
  readonly action: Json;
  readonly eventMs: number;
  readonly nowMs: number;
}

/**
 * The platform's page fixture: webPlatform on #stage, a full-window
 * container with a #menu button in it, bound to F and J, Escape for pause
 * and two half-window zones. The handle reads what the platform reported
 * (events in order, action stamps, the viewports published, frames) and
 * what the page did (pointer ids pressed and still captured, whether each
 * touchstart had its default prevented, the stored save), and dispose()
 * reports what was left on #stage after the platform's dispose.
 */
const mount: FixtureMount = (root) => {
  const stage = document.createElement('div');
  stage.id = 'stage';
  stage.style.cssText = 'position: fixed; inset: 0; background: #1d2433;';
  const menu = document.createElement('button');
  menu.id = 'menu';
  menu.type = 'button';
  menu.textContent = 'Menu';
  menu.style.cssText = 'position: absolute; left: 45%; top: 40%;';
  stage.append(menu);
  root.append(stage);

  const platform = webPlatform(stage);
  const half = (side: 0 | 1): ActionZone<Json> => ({
    action: side === 0 ? 'L' : 'R',
    rect: ({ width, height }) => [(side * width) / 2, 0, width / 2, height],
  });
  platform.input.bind({
    keys: { KeyF: 'L', KeyJ: 'R' },
    pause: ['Escape'],
    zones: [half(0), half(1)],
  });
  const events: string[] = [];
  const stamps: Stamp[] = [];
  const pointers: number[] = [];
  const edges: boolean[] = [];
  const viewports: ViewportInfo[] = [];
  let frames = 0;
  platform.input.onGesture((kind) => events.push(`gesture ${kind}`));
  platform.input.onAction((action, eventMs) => {
    events.push(`action ${JSON.stringify(action)}`);
    stamps.push({ action, eventMs, nowMs: performance.now() });
  });
  platform.input.onPause(() => events.push('pause'));
  platform.lifecycle.on((event: LifecycleEvent) =>
    events.push(`life ${event} ${platform.lifecycle.visibility}`),
  );
  platform.viewport.subscribe((viewport) => viewports.push(viewport));
  platform.frames.onFrame(() => {
    frames += 1;
  });
  stage.addEventListener('pointerdown', (event) =>
    pointers.push(event.pointerId),
  );
  window.addEventListener('touchstart', (event) =>
    edges.push(event.defaultPrevented),
  );
  const store = openStore(COINS, platform.kv, platform.lifecycle);

  return {
    bindMouse: () =>
      platform.input.bind({
        mouse: { 0: 'L', 1: 'S', 2: 'R' },
        zones: [
          { action: 'R', mousePrimary: true, rect: () => [1100, 600, 140, 80] },
          { action: 'S', mousePrimary: true, rect: () => [580, 600, 120, 80] },
          half(0),
          half(1),
        ],
      }),
    unbind: () => platform.input.bind({}),
    events: () => events,
    stamps: () => stamps,
    pointers: () => pointers,
    captured: () => pointers.filter((id) => stage.hasPointerCapture(id)),
    edges: () => edges,
    viewports: () => viewports,
    viewport: () => platform.viewport.get(),
    frames: () => frames,
    device: () => ({ caps: platform.caps, deviceClass: platform.deviceClass }),
    write: (coins: number) => store.write(coins),
    stored: () => localStorage.getItem(COINS.key),
    forget: () => {
      events.length = 0;
      stamps.length = 0;
      pointers.length = 0;
      edges.length = 0;
      viewports.length = 0;
    },
    dispose: () => {
      platform.dispose();
      return {
        touchAction: stage.style.getPropertyValue('touch-action'),
        children: stage.children.length,
        captured: pointers.filter((id) => stage.hasPointerCapture(id)),
      };
    },
  };
};

export default mount;
