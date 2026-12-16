import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  expect,
  type BrowserContext,
  type Page,
  type Request,
} from '@playwright/test';
import type { FuryBoot, FuryHandle, FuryTap } from '../../app/fury/fury-arena';
import {
  defaultFurySave,
  FURY_SAVE_KEY,
  type FurySave,
} from '../../lib/fury/save';

declare global {
  interface Window {
    __fury?: FuryHandle;
    __furyBoot?: FuryBoot;
  }
}

/** Taps as InputLog format 1 holds them, ready for `__fury.seekTick`. */
export type SeekTaps = [tick: number, tap: FuryTap][];

/** How a test wants the page before its first script runs. */
export interface Setup {
  /** Merged over a first-time player's save. */
  save?: Partial<FurySave>;
  boot?: FuryBoot;
}

/**
 * Before any page script: a save, the boot request read by app/fury/fury-arena.tsx,
 * and audio that runs its clock but never reaches the speakers.
 */
export async function prepare(context: BrowserContext, setup: Setup) {
  const save = JSON.stringify({ ...defaultFurySave(), ...setup.save });
  await context.addInitScript(
    ([key, value, boot]) => {
      localStorage.setItem(key, value);
      if (boot) window.__furyBoot = boot;
      const native: unknown = Reflect.get(AudioNode.prototype, 'connect');
      if (typeof native !== 'function') return;
      Object.defineProperty(AudioNode.prototype, 'connect', {
        configurable: true,
        value(this: AudioNode, target: unknown, ...rest: unknown[]) {
          const live =
            target instanceof AudioDestinationNode &&
            !(target.context instanceof OfflineAudioContext);
          return live ? target : Reflect.apply(native, this, [target, ...rest]);
        },
      });
    },
    [FURY_SAVE_KEY, save, setup.boot ?? null] as const,
  );
}

/** Clicks the title's first play button and waits for the run's handle. */
export async function startRun(page: Page, button = 'Start kicking') {
  await page.getByRole('button', { name: button }).click();
  await page.waitForFunction(() => window.__fury !== undefined);
}

/** Plays a held run on to `tick` through the handle; see FuryHandle.seekTick. */
export async function seekTick(page: Page, tick: number, taps: SeekTaps = []) {
  await page.evaluate(
    async ([to, logged]) => {
      const fury = window.__fury;
      if (!fury) throw new Error('window.__fury is missing');
      await fury.seekTick(to, logged);
    },
    [tick, taps] as const,
  );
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

/** tests/fixtures/fury-assets.json, written by scripts/fury-asset-inventory.mjs. */
export interface Inventory {
  requested: string[];
  files: string[];
}

/** Reads the inventory of media the game may request. */
export function readInventory(): Inventory {
  const text = readFileSync('tests/fixtures/fury-assets.json', 'utf8');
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
