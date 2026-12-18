import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  type BrowserContext,
  type Page,
  test,
  type TestInfo,
} from '@playwright/test';
import { createFury } from '../../src/sim/sim';
import type { Checkpoint, FuryState } from '../../src/sim/types/types';
import { recordFury, sloppyBot } from '../support/fury-bot';
import {
  callFury,
  expect,
  furyState,
  picturesLoaded,
  prepare,
  type SeekTaps,
  startRun,
  watch,
} from './fury-fixtures';

/**
 * The gore's physics (games/fury/src/view/pony/ragdoll.ts): Rapier stays
 * off the title and loads with the first level; killed attackers tumble as
 * bodies, and the pony dies as a ragdoll that a death gag tears apart. Each
 * is photographed into output/ragdoll/<engine>/ for a person to look at.
 */

/**
 * The death gags that tear the pony up (games/fury/src/view/deaths.ts), by
 * the deaths the run has had before (each death gets the next gag), the
 * page ms after the death each is photographed at, and the slot of a limb
 * it has torn off by the last.
 */
const GAGS = [
  { gag: 'giblets', before: 0, shots: [120, 500], torn: 'head' },
  { gag: 'buried', before: 2, shots: [120, 600], torn: 'tail' },
  { gag: 'reaped', before: 4, shots: [300, 1300], torn: 'head' },
  { gag: 'encore', before: 5, shots: [120, 700], torn: 'head' },
] as const;

/** Labels of games/fury/src/view/pony/ragdoll.ts#DEAD_PONY and games/fury/src/view/gore.ts#TUMBLING. */
const DEAD_PONY = 'dead-pony';
const TUMBLING = 'tumbling';
/** Px from the torso to a limb's joint beyond which it is off: the head's and tail's hang 54 and 63 px from it. */
const TORN_PX = 100;

/** Seed 11: its pony left standing dies on the first level in about 8 s. */
const SEED = 11;
/**
 * The sloppyBot whose first kill on seed 11 is a good kick, which Fury
 * flings into the physics world; a perfect kick drives its victim off as a
 * picture (games/fury/src/view/director.ts).
 */
const SLOPPY = 8;
/** A player past the tutorial, so the title's play button starts a run. */
const RETURNING = { tutorialDone: true, runs: 3 };
/** A small window, as Chromium draws on SwiftShader here. */
test.use({ viewport: { height: 450, width: 800 } });

/** The e2e build's files of the physics engine: its WebAssembly and the chunk that loads it. */
function physicsFiles(): string[] {
  const built = join(process.env.E2E_OUT_DIR ?? 'dist-e2e', 'assets');
  const engine = (name: string) =>
    name.endsWith('.wasm') ||
    (name.endsWith('.js') &&
      readFileSync(join(built, name), 'utf8').includes('rapier_wasm2d_bg'));
  return readdirSync(built)
    .filter(engine)
    .map((name) => '/assets/' + name);
}

/** Before any page script: marks window.__wasmStarted once any WebAssembly module is instantiated. */
async function noteWasm(context: BrowserContext) {
  await context.addInitScript(() => {
    for (const name of ['instantiate', 'instantiateStreaming']) {
      const native: unknown = Reflect.get(WebAssembly, name);
      if (typeof native !== 'function') continue;
      Object.defineProperty(WebAssembly, name, {
        configurable: true,
        async value(...args: unknown[]) {
          const made: unknown = await Reflect.apply(native, WebAssembly, args);
          Reflect.set(window, '__wasmStarted', true);
          return made;
        },
      });
    }
  });
}

/** Before any page script: keeps each Pixi renderer the page makes on window.__renderers, through Pixi's devtools hook. */
async function noteRenderers(context: BrowserContext) {
  await context.addInitScript(() => {
    const made: unknown[] = [];
    Reflect.set(window, '__renderers', made);
    Reflect.set(window, '__PIXI_RENDERER_INIT__', (renderer: unknown) =>
      made.push(renderer),
    );
  });
}

/** A container the page drew last: where it stands in its parent, and where its children labelled as asked stand in it. */
interface Drawn {
  readonly x: number;
  readonly y: number;
  readonly parts: Readonly<Record<string, readonly [number, number]>>;
}

/**
 * Every visible container labelled `label` in the scenes the page's
 * renderers drew last (noteRenderers), with the places of its children
 * labelled one of `parts`.
 */
function drawnLabelled(
  page: Page,
  label: string,
  parts: readonly string[] = [],
): Promise<Drawn[]> {
  return page.evaluate(
    ([wanted, named]) => {
      const found: Drawn[] = [];
      const at = (node: object) =>
        [
          Number(Reflect.get(node, 'x')),
          Number(Reflect.get(node, 'y')),
        ] as const;
      const visit = (node: object) => {
        if (Reflect.get(node, 'visible') === false) return;
        const listed: unknown = Reflect.get(node, 'children');
        const children = Array.isArray(listed) ? listed.map(Object) : [];
        if (Reflect.get(node, 'label') === wanted) {
          const placed = children.flatMap((child) => {
            const name = String(Reflect.get(child, 'label'));
            return named.includes(name) ? [[name, at(child)] as const] : [];
          });
          const [x, y] = at(node);
          found.push({ x, y, parts: Object.fromEntries(placed) });
        }
        children.forEach(visit);
      };
      const renderers: unknown = Reflect.get(window, '__renderers');
      for (const renderer of Array.isArray(renderers) ? renderers : [])
        visit(Object(Reflect.get(Object(renderer), 'lastObjectRendered')));
      return found;
    },
    [label, parts] as const,
  );
}

/** Px from `doll`'s torso to its part `limb`; NaN when either is missing. */
function apart(doll: Drawn | undefined, limb: string) {
  const [tx = NaN, ty = NaN] = doll?.parts.torso ?? [];
  const [lx = NaN, ly = NaN] = doll?.parts[limb] ?? [];
  return Math.round(Math.hypot(lx - tx, ly - ty));
}

/** Resolves once the page has started a WebAssembly module: Rapier, the only one Fury loads. */
async function wasmStarted(page: Page) {
  await page.waitForFunction(
    () => Reflect.get(window, '__wasmStarted') === true,
  );
}

/**
 * Photographs the page into output/ragdoll/<engine>/<name>.png and returns
 * the picture. A held seek waits out the death gag's loads, so the results
 * card is already up by the time a death is shot; it is left out of the
 * picture, which is of the gore behind it.
 */
async function shoot(page: Page, info: TestInfo, name: string) {
  const dir = join('output', 'ragdoll', info.project.name);
  mkdirSync(dir, { recursive: true });
  const style = '.fury-results { visibility: hidden !important; }';
  return page.screenshot({ path: join(dir, name + '.png'), style });
}

test('the title never fetches the physics engine, and the first level of a run fetches its WebAssembly once and starts it', async ({
  page,
  context,
  baseURL,
}) => {
  const engine = physicsFiles();
  await noteWasm(context);
  await prepare(context, { save: RETURNING });
  const trouble = watch(page, new URL(baseURL ?? '').origin);
  const requested: string[] = [];
  page.on('request', (request) =>
    requested.push(new URL(request.url()).pathname),
  );
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Hind Legs of Fury' }),
  ).toBeVisible();
  await picturesLoaded(page);
  await page.waitForLoadState('networkidle');
  const onTitle = requested.filter((path) => engine.includes(path));
  const started = await page.evaluate(
    () => Reflect.get(window, '__wasmStarted') === true,
  );
  await startRun(page);
  await wasmStarted(page);
  const wasm = requested.filter((path) => path.endsWith('.wasm'));
  expect([
    engine.filter((path) => path.endsWith('.wasm')).length,
    onTitle,
    started,
    wasm.length,
    engine.includes(wasm[0] ?? ''),
  ]).toEqual([1, [], false, 1, true]);
  expect(trouble.errors).toEqual([]);
  expect(trouble.console).toEqual([]);
  expect(trouble.failed).toEqual([]);
});

test('a sloppy run of seed 11 throws its first kill, a good kick, as a body that tumbles in the physics world and lands, photographed as it flies and once it is down', async ({
  page,
  context,
  baseURL,
}, info) => {
  const kill = recordFury(
    { seed: SEED },
    sloppyBot(SLOPPY),
    (s: FuryState) => s.tally.kills >= 1,
  );
  const run = recordFury(
    { seed: SEED },
    sloppyBot(SLOPPY),
    (s) => s.step >= kill.end + 60,
  );
  const taps: SeekTaps = run.inputs.flatMap(([tick, input]) =>
    input === 'L' || input === 'R' ? [[tick, input]] : [],
  );
  const trouble = watch(page, new URL(baseURL ?? '').origin);
  await noteWasm(context);
  await noteRenderers(context);
  await prepare(context, { save: RETURNING, boot: { seed: SEED, hold: true } });
  await page.goto('/');
  await startRun(page);
  await wasmStarted(page);
  const shots = [];
  const flying = [];
  for (const after of [12, 60]) {
    await callFury(page, 'seekTick', [kill.end + after, taps]);
    shots.push(await shoot(page, info, 'tumble-' + after));
    flying.push(await drawnLabelled(page, TUMBLING));
  }
  const s = await furyState(page);
  const [early = [], late = []] = flying;
  expect([
    kill.state.pony.lastKick.grade,
    s.step,
    s.tally.kills >= 1,
    shots[0]?.equals(shots[1] ?? Buffer.alloc(0)),
    early.length > 0,
    late.length > 0,
    Math.abs((late[0]?.x ?? 0) - (early[0]?.x ?? 0)) > 50,
  ]).toEqual(['good', kill.end + 60, true, false, true, true, true]);
  expect(trouble.errors).toEqual([]);
  expect(trouble.console).toEqual([]);
});

for (const { gag, before, shots, torn } of GAGS)
  test(`a pony left standing on seed 11 with ${before} deaths behind it dies as a ragdoll in the ${gag} gag, its ${torn} torn over ${TORN_PX} px from its torso by ${shots[1]} ms on, photographed ${shots.join(' and ')} ms on`, async ({
    page,
    context,
    baseURL,
  }, info) => {
    await page.clock.install();
    const trouble = watch(page, new URL(baseURL ?? '').origin);
    const tally = { ...createFury({ seed: SEED }).tally, deaths: before };
    const saved: Checkpoint = {
      seed: SEED,
      stop: 1,
      tries: 0,
      perks: [],
      tally,
    };
    const run = before === 0 ? null : saved;
    await noteWasm(context);
    await noteRenderers(context);
    await prepare(context, {
      save: { ...RETURNING, run },
      boot: { seed: SEED, hold: true },
    });
    await page.goto('/');
    await startRun(page, run === null ? 'Start kicking' : 'Keep kicking');
    await wasmStarted(page);
    await callFury(page, 'seekTick', [120 * 60, []]);
    const dead = await furyState(page);
    // The page clock flows until paused: stop it at the death, so the results card waits out its hold.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 200));
    await callFury(page, 'release');
    const pictures = [];
    const dolls = [];
    let ran = 0;
    for (const at of shots) {
      await page.clock.runFor(at - ran);
      ran = at;
      pictures.push(await shoot(page, info, `${gag}-${at}`));
      dolls.push(await drawnLabelled(page, DEAD_PONY, ['torso', torn]));
    }
    const [early, late] = pictures;
    const [first = [], last = []] = dolls;
    expect([
      dead.phase,
      dead.tally.deaths,
      early?.equals(late ?? Buffer.alloc(0)),
      first.length,
      last.length,
      apart(last[0], torn) > TORN_PX,
    ]).toEqual(['dead', before + 1, false, 1, 1, true]);
    expect(trouble.errors).toEqual([]);
    expect(trouble.console).toEqual([]);
  });
