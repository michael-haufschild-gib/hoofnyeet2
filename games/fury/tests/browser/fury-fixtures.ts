import { perfectBot, recordFury, type Recording } from '../support/fury-bot';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  expect,
  type BrowserContext,
  type Page,
  type Request,
} from '@playwright/test';
import { encodeSave } from '../../../../packages/core/src/index';
import type { FuryTap } from '../../src/debug';
import type { FuryBoot } from '../../src/ui/fury-arena';
import {
  defaultFurySave,
  FURY_SAVE,
  FURY_SAVE_KEY,
  type FurySave,
} from '../../src/save/save';
import { createFury } from '../../src/sim/sim';
import type { Checkpoint, FuryState } from '../../src/sim/types/types';

declare global {
  interface Window {
    __kilnBoot?: FuryBoot;
  }
}

/** Taps as InputLog format 1 holds them, ready for `seekTick`. */
export type SeekTaps = [tick: number, tap: FuryTap][];

/** How a test wants the page before its first script runs. */
export interface Setup {
  /** Merged over a first-time player's save, stored as builds before the host stored it. */
  save?: Partial<FurySave>;
  boot?: FuryBoot;
  /** Chromium needs a rendered graph to finish a pitched source at its playback rate. */
  audio?: 'disconnect' | 'zero-gain';
}

/**
 * Before any page script: a save under the key earlier builds wrote, the
 * boot request read by games/fury/src/ui/fury-arena.tsx#readBoot, and audio
 * that runs its clock but never reaches the speakers.
 */
export async function prepare(context: BrowserContext, setup: Setup) {
  const save = JSON.stringify({ ...defaultFurySave(), ...setup.save });
  await context.addInitScript(
    ([key, value, boot, audio]) => {
      localStorage.setItem(key, value);
      if (boot) window.__kilnBoot = boot;
      const native: unknown = Reflect.get(AudioNode.prototype, 'connect');
      if (typeof native !== 'function') return;
      Object.defineProperty(AudioNode.prototype, 'connect', {
        configurable: true,
        value(this: AudioNode, target: unknown, ...rest: unknown[]) {
          const live =
            target instanceof AudioDestinationNode &&
            !(target.context instanceof OfflineAudioContext);
          if (!live) return Reflect.apply(native, this, [target, ...rest]);
          if (audio === 'zero-gain') {
            const mute = target.context.createGain();
            mute.gain.value = 0;
            Reflect.apply(native, this, [mute, ...rest]);
            Reflect.apply(native, mute, [target]);
          }
          return target;
        },
      });
    },
    [
      FURY_SAVE_KEY,
      save,
      setup.boot ?? null,
      setup.audio ?? 'disconnect',
    ] as const,
  );
}

/** Resolves once window.__kiln carries Fury's part and its run plays a level. */
export async function runPlaying(page: Page) {
  await page.waitForFunction(() => {
    const handle = window.__kiln;
    if (!handle || typeof Reflect.get(handle, 'seekTick') !== 'function')
      return false;
    return handle.run.status.get().kind === 'running';
  });
}

/** Accepts the desktop guide or save replacement warning when the title asks before play. */
export async function startRun(page: Page, button = 'Start kicking') {
  await page.getByRole('button', { name: button }).click();
  if (button === 'Start kicking' || button === 'New run')
    await page.getByRole('button', { name: 'From start', exact: true }).click();
  const guide = page.getByRole('dialog', { name: 'Controls' });
  const arena = page.getByRole('region', { name: 'Arena' });
  await guide.or(arena).first().waitFor();
  if (await guide.isVisible())
    await guide.getByRole('button', { name: 'Play', exact: true }).click();
  await runPlaying(page);
}

/** Calls Fury's debug member `name` of window.__kiln with `args` in the page. */
export async function callFury(page: Page, name: string, args: unknown[] = []) {
  return page.evaluate(
    async ([member, given]) => {
      const handle = window.__kiln;
      const fn: unknown = handle && Reflect.get(handle, member);
      if (typeof fn !== 'function')
        throw new Error(`window.__kiln has no ${member}`);
      const result: unknown = await Reflect.apply(fn, handle, given);
      return result;
    },
    [name, args] as const,
  );
}

/** Plays a held run on to `tick` through the handle; see games/fury/src/debug.ts#FuryDebug. */
export async function seekTick(page: Page, tick: number, taps: SeekTaps = []) {
  await callFury(page, 'seekTick', [tick, taps]);
}

/** The sim state of the level on screen, as JSON. */
export async function furyState(page: Page): Promise<FuryState> {
  return page.evaluate(() => {
    const handle = window.__kiln;
    if (!handle) throw new Error('window.__kiln is missing');
    const state: FuryState = JSON.parse(JSON.stringify(handle.state()));
    return state;
  });
}

/** Resolves once every image on the page has loaded and the fonts are in. */
export async function picturesLoaded(page: Page) {
  await page.waitForFunction(() =>
    [...document.images].every((image) => image.complete),
  );
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

/** Public folders holding media; every request into them is inventoried. */
const MEDIA = /^\/(?:art|arcade|audio|fonts)\//;

/** games/fury/tests/fixtures/fury-assets.json, written by scripts/fury-asset-inventory.mjs. */
export interface Inventory {
  requested: string[];
  files: string[];
}

/** Reads the inventory of media the game may request. */
export function readInventory(): Inventory {
  const text = readFileSync(
    'games/fury/tests/fixtures/fury-assets.json',
    'utf8',
  );
  const parsed: Inventory = JSON.parse(text);
  return parsed;
}

/** What went wrong on the page, collected from the first navigation on. */
export interface Trouble {
  console: string[];
  errors: string[];
  failed: string[];
  /** Paths of every request the page made to its own server. */
  paths: Set<string>;
  /** Requests to anywhere else. */
  foreign: string[];
}

function note(trouble: Trouble, request: Request, origin: string) {
  const url = new URL(request.url());
  if (url.protocol === 'data:' || url.protocol === 'blob:') return;
  if (url.origin === origin) trouble.paths.add(url.pathname);
  else trouble.foreign.push(url.href);
}

/** Error text of a load the browser dropped: Chromium, Firefox, WebKit. */
const DROPPED = /net::ERR_ABORTED|NS_BINDING_ABORTED|cancelled/;

/**
 * A dropped load whose URL its document requests again within this many
 * milliseconds was fetched twice, which is a failure; one it never asks for
 * again was left behind by a navigation or by a screen that unmounted.
 */
const REFETCH_MS = 1000;

/** A request as watch() saw it: URL, navigations before it, arrival time. */
interface Seen {
  request: Request;
  url: string;
  navigation: number;
  at: number;
}

/**
 * Collects console errors, page errors, failed requests and request paths.
 * `failed` holds HTTP errors, network errors and loads the browser dropped
 * and then fetched again; loads dropped because the page navigated or a
 * screen unmounted are not failures.
 */
export function watch(page: Page, origin: string): Trouble {
  const failed: string[] = [];
  const seen = new Map<Request, Seen>();
  const dropped: { seen: Seen; line: string; at: number }[] = [];
  let navigations = 0;
  /** True when the dropped load's document fetched its URL again soon after. */
  const refetched = ({ seen: drop, at }: (typeof dropped)[number]) =>
    [...seen.values()].some(
      (other) =>
        other.request !== drop.request &&
        other.url === drop.url &&
        other.navigation === drop.navigation &&
        Math.abs(other.at - at) <= REFETCH_MS,
    );
  const trouble: Trouble = {
    console: [],
    errors: [],
    get failed() {
      return [...failed, ...dropped.filter(refetched).map((drop) => drop.line)];
    },
    paths: new Set(),
    foreign: [],
  };
  page.on('console', (message) => {
    if (message.type() === 'error') trouble.console.push(message.text());
  });
  page.on('pageerror', (error) => trouble.errors.push(error.message));
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) navigations += 1;
  });
  page.on('request', (request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame())
      navigations += 1;
    const entry = {
      request,
      url: request.url(),
      navigation: navigations,
      at: Date.now(),
    };
    seen.set(request, entry);
    note(trouble, request, origin);
  });
  page.on('requestfailed', (request) => {
    const text = request.failure()?.errorText ?? '';
    const line = request.url() + ' ' + text;
    const entry = seen.get(request);
    if (!DROPPED.test(text) || entry === undefined) failed.push(line);
    else if (entry.navigation === navigations)
      dropped.push({ seen: entry, line, at: Date.now() });
  });
  page.on('response', (response) => {
    if (response.status() >= 400)
      failed.push(response.url() + ' ' + response.status());
  });
  return trouble;
}

/**
 * Request paths that are neither inventoried media nor files the e2e build
 * emitted, such as a picture the inventory has never seen.
 */
export function unlisted(paths: Iterable<string>, inventory: Inventory) {
  const known = new Set([...inventory.requested, ...inventory.files]);
  const built = process.env.E2E_OUT_DIR ?? 'dist-e2e';
  return [...paths].filter((path) => {
    if (path === '/' || known.has(path)) return false;
    return MEDIA.test(path) || !existsSync(join(built, path));
  });
}

/**
 * Paths in `actual` whose numbers differ from `expected` by more than
 * `tolerance`, or whose other values or shape differ at all.
 */
export function drift(actual: unknown, expected: unknown, tolerance: number) {
  const found: string[] = [];
  const walk = (a: unknown, e: unknown, path: string) => {
    if (typeof a === 'number' && typeof e === 'number') {
      if (!(Math.abs(a - e) <= tolerance)) found.push(`${path}: ${a} != ${e}`);
      return;
    }
    if (
      typeof a !== 'object' ||
      a === null ||
      typeof e !== 'object' ||
      e === null
    ) {
      if (a !== e) found.push(`${path}: ${String(a)} != ${String(e)}`);
      return;
    }
    const keys = new Set([...Object.keys(a), ...Object.keys(e)]);
    for (const key of keys)
      walk(Reflect.get(a, key), Reflect.get(e, key), path + '.' + key);
  };
  walk(actual, expected, '$');
  return found;
}

export { expect };

/** Widths and short edges used to exercise ticket and report reach. */
export const thumbViewports = [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 800, height: 450 },
  { width: 390, height: 844 },
  { width: 568, height: 320 },
  { width: 320, height: 568 },
];

/** Replay the recorded kicks without automatically cashing in a special. */
export function tapsIn(recording: Recording) {
  const taps: SeekTaps = [];
  for (const [tick, action] of recording.inputs)
    if (action === 'L' || action === 'R') taps.push([tick, action]);
  return taps;
}

/** Hold a clean seeded clear at the perk tray, ready to test the crossing out of that world. */
export async function continueToTray(page: Page, stop: number) {
  const seed = 11;
  const resume = stop ? { ...createFury({ seed }).checkpoint, stop } : null;
  const run = recordFury(
    { seed, resume },
    perfectBot,
    (s) => s.phase === 'pick',
  );
  await prepare(page.context(), {
    save: resume
      ? { tutorialDone: true, runs: 3, run: resume }
      : { tutorialDone: true },
    boot: { seed, hold: true },
  });
  await page.goto('/');
  await startRun(page, resume ? 'Keep kicking' : 'Start kicking');
  await seekTick(page, run.end, tapsIn(run));
  expect((await furyState(page)).phase).toBe('pick');
  return run;
}

/** A checkpoint late enough to exercise loot, retries and missed storage events. */
export const FIFTH_LEVEL: Checkpoint = {
  seed: 48,
  stop: 4,
  tries: 2,
  perks: ['teapot', 'udder'],
  tally: {
    ...createFury({ seed: 48 }).tally,
    hits: 6,
    score: 8211,
    drawnSpecial: 'quake',
  },
};

/** Seed the first visit only. A reload must read the checkpoint the game earned. */
export async function openSavedTitle(page: Page, save: FurySave) {
  const seed = await page.addInitScript(
    ([key, text]) => localStorage.setItem(key, text),
    [FURY_SAVE.key, encodeSave(FURY_SAVE, save)] as const,
  );
  try {
    await page.goto('/');
  } finally {
    await seed.dispose();
  }
}

/** Continue the saved checkpoint and hold the fight on its requested frame. */
export async function continueSaved(page: Page, save: FurySave, tick: number) {
  await openSavedTitle(page, save);
  await startRun(page, 'Keep kicking');
  await seekTick(page, tick);
}

/** Freeze the continued fight just inside the opening, with both receipts for a Practice return. */
export async function pauseForMoves(page: Page, run: Checkpoint) {
  await continueSaved(
    page,
    { ...defaultFurySave(), run, tutorialDone: true },
    24,
  );
  await page.getByRole('button', { name: 'Pause' }).click();
  return { before: await furyState(page), save: await storedFury(page) };
}

/** The complete stored envelope, including its version. */
export function storedFury(page: Page) {
  return page.evaluate((key) => localStorage.getItem(key), FURY_SAVE.key);
}

/** A saved two-move tour so keyboard and controller drills exercise real title access. */
export async function prepareDoubles(context: BrowserContext) {
  const run = { ...createFury({ seed: 11 }).checkpoint, stop: 23 };
  await prepare(context, {
    save: { run, tutorialDone: true },
    boot: { hold: true, seed: run.seed },
  });
}

/** Resume the fifth level held at its first controllable frame. */
export async function continueFifth(page: Page) {
  await prepare(page.context(), {
    save: { tutorialDone: true, run: FIFTH_LEVEL },
    boot: { hold: true },
  });
  await page.goto('/');
  await startRun(page, 'Keep kicking');
}

/** The Moves entrance with every page unlocked on a fresh title. */
export async function titleBook(page: Page) {
  const run = { ...createFury({ seed: 11 }).checkpoint, stop: 196 };
  await prepare(page.context(), {
    save: { run, tutorialDone: true },
    boot: { hold: true },
  });
  await page.goto('/');
  const entry = page.getByRole('button', { name: 'Moves', exact: true });
  await expect(entry).toBeVisible();
  return entry;
}
