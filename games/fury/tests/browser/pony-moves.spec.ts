import { type Page, test, type TestInfo } from '@playwright/test';
import type { RenderHost } from '../../../../packages/render/src/index';
import { defaultFurySave } from '../../src/save/save';
import { coatAt } from '../../src/content/coats';
import type { FuryOptions } from '../../src/sim/fresh';
import { createFury, stepFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type {
  Checkpoint,
  FuryEvent,
  FuryState,
} from '../../src/sim/types/types';
import { kickStrength } from '../../src/view/pony/extras';
import { PonyMoves } from '../../src/view/pony/moves';
import type { FuryTap } from '../../src/debug';
import { compiledPony } from '../rigs/compiled-pony';
import { perfectBot, recordFury } from '../support/fury-bot';
import {
  callFury,
  continueSaved,
  expect,
  furyState,
  prepare,
  runPlaying,
  startRun,
} from './fury-fixtures';
import { layoutOf, stillPath, returnFromHistory } from './fury-probes';

/**
 * The pony's moves in the game itself: a run is held at its start and
 * sought, in fixed frames, to the tick each move is called for, from taps
 * worked out here with the sim and its bots. FURY_GALLERY=1 keeps the
 * resulting pictures in output/pony/<engine>/ for review. Each
 * shot first checks that the page's run stands where that move belongs: a
 * stance by what PonyMoves makes of the page's state, an act by its tick,
 * which games/fury/tests/browser/pony-triggers.spec.ts shows the act plays
 * on.
 */

const SEED = 11;
/** A small window: Chromium draws on SwiftShader here, so the long seeks cost a third of the pixels. */
test.use({ viewport: { width: 800, height: 450 } });

/** A player past the tutorial. */
const RETURNING = { tutorialDone: true, runs: 3 };
/** A saved run's totals before it has done anything: a fresh run's. */
const FRESH_TALLY = createFury({ seed: SEED }).tally;
/** Ticks after a hit the stagger is photographed at: shoved forward, before the attacker it bounced flies across it. */
const STAGGER_SHOT = 6;

/** The pony rig PonyView draws. */
const PONY_RIG = compiledPony();

/** The stance PonyMoves takes up for `s`, as the page's pony stands once it has caught up with it. */
function stanceFor(s: FuryState) {
  const moves = new PonyMoves(PONY_RIG);
  moves.update(s, null);
  return moves.stance;
}

/** The first tick of a run of `seed` left standing at which `hit` holds of the step's state and events. */
function firstTick(
  seed: number,
  hit: (s: FuryState, events: readonly FuryEvent[]) => boolean,
) {
  const s = createFury({ seed });
  while (s.phase !== 'dead') {
    stepFury(s);
    const found = hit(s, s.events);
    s.events.length = 0;
    if (found) return s.step;
  }
  throw new Error(`seed ${seed} died before it got there`);
}

/** Taps as the debug handle's seekTick takes them. */
type SeekTaps = [tick: number, tap: FuryTap][];

/**
 * The perfect bot's run from `options` to the first even tick `ticks` or
 * more after `hit` first holds: its taps and its state there. A held seek cannot pass a perk screen (it
 * steps no frame there, and a pick only lands on a step), so the run must
 * reach that tick without one.
 */
function botRun(
  options: FuryOptions,
  hit: (s: FuryState) => boolean,
  ticks: number,
) {
  const end = recordFury(options, perfectBot, hit).end + ticks;
  const run = recordFury(options, perfectBot, (s) => s.step >= end + (end % 2));
  const taps: SeekTaps = [];
  for (const [tick, input] of run.inputs)
    if (input === 'L' || input === 'R') taps.push([tick, input]);
    else throw new Error(`the bot left the level for a perk at tick ${tick}`);
  return { taps, tick: run.end, state: run.state };
}

/**
 * Plays the held run on with `taps` to `tick`, rounded up to even: the
 * seek moves in frames of two ticks, and frames that end on even ticks
 * stop at a perk screen on the frame it opens in, as the bot saw it.
 */
async function seekThrough(page: Page, tick: number, taps: SeekTaps = []) {
  await callFury(page, 'seekTick', [tick + (tick % 2), taps]);
  return furyState(page);
}

/** Seeks to the bot run's last tick and checks the page played the bot's run. */
async function replayBot(page: Page, run: ReturnType<typeof botRun>) {
  const s = await seekThrough(page, run.tick, run.taps);
  const { step, stop, tally } = run.state;
  expect([s.step, s.stop, s.tally.score]).toEqual([step, stop, tally.score]);
  return s;
}

/** Crop to the pony using the current layout. */
async function shoot(page: Page, info: TestInfo, name: string) {
  const layout = await layoutOf(page);
  if (layout === null) throw new Error('no level is on screen to photograph');
  const path = stillPath('pony', info.project.name, name);
  if (!path) return;
  const { cx, ground, zoom } = layout;
  const clip = {
    x: Math.max(0, cx - 150 * zoom),
    y: Math.max(0, ground - 215 * zoom),
    width: 300 * zoom,
    height: 240 * zoom,
  };
  await page.screenshot({ path, clip });
}

/** Opens the title with `save` over a returning player's, and plays from `button`, held at its start. */
async function open(
  page: Page,
  context: Parameters<typeof prepare>[0],
  seed: number,
  button = 'Start kicking',
  run: Checkpoint | null = null,
) {
  await prepare(context, {
    save: { ...RETURNING, run },
    boot: { seed, hold: true },
  });
  await page.goto('/');
  await startRun(page, button);
}

test('a pony left standing on seed 11 breathes in the intro, staggers just after the first hit and slumps exhausted on its last heart, each photographed', async ({
  page,
  context,
}, info) => {
  const hurtAt = (n: number) =>
    firstTick(
      SEED,
      (s, events) =>
        events.some((ev) => ev.type === 'hurt') && s.tally.hurts === n,
    );
  const [first, second] = [hurtAt(1), hurtAt(2)];
  await open(page, context, SEED);
  const idle = await seekThrough(page, 120);
  expect([idle.phase, idle.pony.lastKick.at < 0, stanceFor(idle)]).toEqual([
    'intro',
    true,
    'breathe',
  ]);
  await checkJoints(page);
  await shoot(page, info, 'breathe');
  const hit = await seekThrough(page, first + STAGGER_SHOT);
  expect([hit.step, hit.tally.hurts, hit.pony.hearts]).toEqual([574, 1, 2]);
  await shoot(page, info, 'stagger');
  const spent = await seekThrough(page, second + 170);
  expect([
    spent.phase,
    spent.pony.hearts,
    spent.pony.maxHearts,
    stanceFor(spent),
  ]).toEqual(['wave', 1, 3, 'exhausted']);
  await shoot(page, info, 'exhausted');
});

test('three whiffs in a row on seed 11 kick at full strength on the tick of the first tap and leave the pony dizzy half a second after the third, each photographed', async ({
  page,
  context,
}, info) => {
  const taps: SeekTaps = [
    [150, 'L'],
    [166, 'R'],
    [182, 'L'],
  ];
  await open(page, context, SEED);
  await seekThrough(page, 120);
  await shoot(page, info, 'rest');
  const kicked = await seekThrough(page, 150, taps);
  const { at } = kicked.pony.lastKick;
  expect([kicked.step, at, kickStrength(kicked.time, at)]).toEqual([
    150,
    kicked.time,
    1,
  ]);
  await shoot(page, info, 'kick');
  const reeling = await seekThrough(page, 182 + 60, taps);
  expect([
    reeling.pony.whiffs,
    reeling.pony.lastKick.grade,
    stanceFor(reeling),
  ]).toEqual([3, 'whiff', 'dizzy']);
  await shoot(page, info, 'dizzy');
});

test('the perfect bot on seed 11 taunts at its first called-out combo and rears in victory on the clear, then recovers its perk choice after pause and gallops off to the next world, each photographed', async ({
  page,
  context,
}, info) => {
  // Seeks a whole level: about 1.5 min on chromium's software GL, more under a full e2e run.
  test.setTimeout(240_000);
  const fresh = { seed: SEED };
  const combo = botRun(fresh, (s) => s.tally.combo >= 10, 60);
  const clear = botRun(fresh, (s) => s.phase === 'clear', 80);
  const loot = recordFury(fresh, perfectBot, (s) => s.phase === 'pick').end;
  await open(page, context, SEED);
  const taunting = await replayBot(page, combo);
  expect([taunting.step, taunting.tally.combo]).toEqual([2762, 11]);
  await shoot(page, info, 'taunt');
  const cleared = await replayBot(page, clear);
  expect([cleared.step, cleared.phase]).toEqual([3370, 'clear']);
  await shoot(page, info, 'victory');
  expect((await seekThrough(page, loot + 2, clear.taps)).phase).toBe('pick');
  const perks = page.getByRole('region', { name: 'Choose a perk' });
  await expect(perks).toBeVisible();
  const offered = (await furyState(page)).offer;
  await returnFromHistory(page);
  const resume = page.getByRole('button', { name: 'Back to the violence' });
  await expect(resume).toBeVisible();
  await expect(perks).toBeHidden();
  await resume.click();
  await expect(perks).toBeVisible();
  expect((await furyState(page)).offer).toEqual(offered);
  await perks.locator('button.fury-perk').first().click();
  await expect(perks).toBeHidden();
  await runPlaying(page);
  expect((await furyState(page)).phase).toBe('travel');
  await seekThrough(page, (await furyState(page)).step + 8);
  await callFury(page, 'release');
  await page.waitForFunction(() => {
    const s: unknown = window.__kiln?.state();
    const phase: unknown = Reflect.get(Object(s), 'phase');
    const flown =
      Number(Reflect.get(Object(s), 'time')) -
      Number(Reflect.get(Object(s), 'since'));
    return phase === 'travel' && flown >= 0.7;
  });
  await shoot(page, info, 'gallop');
  const off = await furyState(page);
  expect([off.phase, off.stop, stanceFor(off)]).toEqual([
    'travel',
    0,
    'gallop',
  ]);
});

test('the perfect bot playing a saved seed 1 run at its seventh world stands square like a bull half a second into a rampage, photographed', async ({
  page,
  context,
}, info) => {
  const seed = 1;
  // Carry only the Rage earned with Boiling Point in the previous fight.
  const resume = createFury({ seed }).checkpoint;
  resume.stop = 5;
  resume.perks.push('teapot');
  const saved = recordFury({ seed, resume }, perfectBot, (s) => s.stop === 6)
    .state.checkpoint;
  expect([saved.stop, saved.rage]).toEqual([6, 0.12025]);
  const options = { seed, resume: saved, feats: [] };
  const raging = botRun(options, (s) => s.time < s.meter.until, 60);
  await prepare(context, { boot: { seed, hold: true } });
  await continueSaved(
    page,
    { ...defaultFurySave(), ...RETURNING, run: saved },
    1,
  );
  expect((await furyState(page)).checkpoint).toEqual(saved);
  const s = await replayBot(page, raging);
  expect(s.checkpoint.rage).toBe(saved.rage);
  expect([s.step, Math.round(s.meter.until / STEP) - s.step]).toEqual([
    1830, 900,
  ]);
  expect([s.stop, s.time < s.meter.until, stanceFor(s)]).toEqual([
    6,
    true,
    'rampage',
  ]);
  await shoot(page, info, 'rampage');
});

/** Open joints must feather only inside the body, keeping the jaw, shin and hoof. */
async function checkJoints(page: Page) {
  const parts = await page.evaluate(() => {
    const devices = Object(Reflect.get(Object(window.__kiln?.run), 'd'));
    const host: RenderHost = Reflect.get(devices, 'render');
    const pony = host.stage.getChildByLabel('pony', true);
    const hip = pony?.getChildByLabel('backLeg2', true);
    const head = pony?.getChildByLabel('head', true);
    function sample(sprite: object | null | undefined) {
      if (!sprite) throw new Error('Missing pony part');
      const { width, height, pixels } = host.renderer.extract.pixels(
        Reflect.get(sprite, 'texture'),
      );
      return (x: number, y: number) =>
        pixels[
          4 * (Math.floor(height * y) * width + Math.floor(width * x)) + 3
        ];
    }
    const legs = ['straightLeg', 'bentLeg'].map((name) => {
      const alpha = sample(hip?.getChildByLabel(name));
      return {
        cap: alpha(0.5, 0.04),
        join: alpha(0.5, 0.1),
        shin: alpha(0.5, 0.2),
        hoof: alpha(0.5, 0.89),
      };
    });
    const cheek = sample(head?.getChildByLabel('head'));
    const neck = sample(head?.getChildByLabel('neck', true));
    const smirk = sample(head?.getChildByLabel('face:smirk'));
    const ear = sample(head?.getChildByLabel('ear', true));
    return {
      legs,
      restingEar: cheek(0.376, 0.12),
      smirkingEar: smirk(0.3, 0.18),
      ear: ear(0.5, 0.5),
      helmet: [cheek(0.5, 0.18), smirk(0.5, 0.25)],
      chin: cheek(0.72, 0.7),
      oldCollar: cheek(0.48, 0.89),
      throat: neck(0.5, 0.36),
      shoulder: neck(0.5, 0.84),
    };
  });
  expect(parts.restingEar).toBeLessThan(24);
  expect(parts.smirkingEar).toBeLessThan(24);
  expect(parts.ear).toBeGreaterThan(240);
  for (const cap of parts.helmet) expect(cap).toBeGreaterThan(240);
  expect(parts.chin).toBeGreaterThan(240);
  expect(parts.oldCollar).toBeLessThan(24);
  expect(parts.throat).toBeGreaterThan(240);
  expect(parts.shoulder).toBeLessThan(24);
  for (const leg of parts.legs) {
    expect(leg.cap).toBeLessThan(24);
    expect(leg.join).toBeGreaterThan(65);
    expect(leg.join).toBeLessThan(200);
    expect(leg.shin).toBeGreaterThan(240);
    expect(leg.hoof).toBeGreaterThan(240);
  }
}

/** Worlds whose coat differs from the last one, and the coat coatAt dresses the pony in there. */
const COATS = [
  [3, 'bubblegum'],
  [6, 'pistachio'],
  [9, 'midnight'],
] as const;

for (const [stop, coat] of COATS)
  test(`a saved seed 11 run resumed at world ${stop + 1} is photographed in its intro, where coatAt dresses the pony in ${coat}`, async ({
    page,
    context,
  }, info) => {
    const run = { seed: SEED, stop, tries: 0, perks: [], tally: FRESH_TALLY };
    await open(page, context, SEED, 'Keep kicking', run);
    const s = await seekThrough(page, 60);
    expect([s.stop, s.phase, coatAt(s.stop)]).toEqual([stop, 'intro', coat]);
    await checkJoints(page);
    await shoot(page, info, 'coat-' + coat);
  });
