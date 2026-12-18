import { defineCatalog } from '../../../packages/assets/src/index';
import {
  type DeepReadonly,
  machine,
  type SaveSchema,
} from '../../../packages/core/src/index';
import {
  createHost,
  type FlowEvent,
  type GameDef,
  type GameTypes,
  type Host,
  type Outcome,
  type SettleWhy,
} from '../../../packages/host/src/index';
import type { Platform } from '../../../packages/platform/src/index';
import type { RenderHost } from '../../../packages/render/src/index';
import { FuryAudio } from './audio/audio';
import { FURY_CUES } from './audio/cues';
import { FURY_INPUT } from './input';
import {
  bankFuryProgress,
  defaultFurySave,
  FURY_SAVE_KEY,
  parseFurySave,
  type FurySave,
} from './save/save';
import { type FuryAction, furySim } from './sim/def';
import type { FuryOptions } from './sim/fresh';
import type { PerkId } from './sim/types/perk-ids';
import type {
  Checkpoint,
  FuryEvent,
  FuryState,
  Phase,
} from './sim/types/types';
import { type FuryKit, liveFury } from './view/context';
import { FuryScene } from './view/scene';

/** DEV and e2e builds: the host's debug handle and checks are on. */
export const FURY_DEBUG = import.meta.env.DEV || import.meta.env.MODE === 'e2e';

/**
 * Fury's catalog: empty until its media moves onto @kiln/assets. The scene
 * loads its pictures and sounds itself (games/fury/src/view/context.ts#prepareFury).
 */
export const FURY_CATALOG = defineCatalog({
  images: {},
  sounds: {},
  fonts: {},
  groups: {},
  sizes: {},
});

/** Fury's screens: the title, a run, and the results of a death. */
export type FuryScreen = 'title' | 'run' | 'results';

/** A run starts from the title; a death shows the results; Again plays the level once more. */
const FURY_FLOW = machine<FuryScreen, FlowEvent>('title', {
  title: { start: 'run' },
  run: { end: 'results', quit: 'title' },
  results: { again: 'run', quit: 'title' },
});

/**
 * What the screens show of a run. `state` is the live sim state, read as
 * the screens render; a new snapshot comes only when the phase, the perks on
 * offer or the coins change.
 */
export interface FuryUi {
  readonly state: FuryState;
  readonly phase: Phase;
  readonly offer: readonly PerkId[];
  readonly coins: number;
}

/** What the perk screen sends: take the offered perk at `index`, or pay for another draw. */
export type FuryCommand =
  | { readonly type: 'pick'; readonly index: number }
  | { readonly type: 'reroll' };

/** Fury's GameTypes. */
export interface FuryTypes extends GameTypes {
  readonly state: FuryState;
  readonly action: FuryAction;
  readonly event: FuryEvent;
  readonly options: FuryOptions;
  readonly save: FurySave;
  readonly ui: FuryUi;
  readonly command: FuryCommand;
  readonly screen: FuryScreen;
}

/** Untrusted envelope data as the text parseFurySave validates. */
function saveText(raw: unknown) {
  return typeof raw === 'object' && raw !== null ? JSON.stringify(raw) : null;
}

/**
 * Fury's save as the host stores it: version 1 under 'hoof-and-yeet:fury'.
 * The bare JSON earlier builds kept under FURY_SAVE_KEY is read when the
 * new key holds nothing, and never written again.
 */
export const FURY_SAVE: SaveSchema<FurySave> = {
  key: 'hoof-and-yeet:fury',
  version: 1,
  fresh: defaultFurySave,
  parse: (raw) => parseFurySave(saveText(raw)),
  migrate: {},
  legacy: [{ key: FURY_SAVE_KEY, toV1: (raw) => parseFurySave(raw) }],
};

/** The snapshot of `s`; `prev` itself while nothing it shows changed. */
function furyUi(s: DeepReadonly<FuryState>, prev: FuryUi | null): FuryUi {
  const state = liveFury(s);
  if (
    prev?.state === state &&
    prev.phase === state.phase &&
    prev.offer === state.offer &&
    prev.coins === state.tally.coins
  )
    return prev;
  const { phase, offer } = state;
  return { state, phase, offer, coins: state.tally.coins };
}

/** The action a perk-screen command becomes. */
function furyCommand(c: FuryCommand): FuryAction {
  return c.type === 'pick' ? { pick: c.index } : 'X';
}

/** Where a run that has just cleared a level picks up again. */
function nextLevel(state: FuryState): Checkpoint {
  return {
    seed: state.seed,
    stop: state.stop + 1,
    tries: 0,
    perks: [...state.perks],
    tally: { ...state.tally, combo: 0 },
  };
}

/** What a death (`died`), or a cleared level, of a run `daily` or not (null) writes to the save. */
function bankRun(
  save: FurySave,
  state: FuryState,
  daily: string | null,
  died: boolean,
): FurySave {
  const banked = bankFuryProgress(
    save,
    state.tally,
    state.checkpoint.tally,
    state.stop + (died ? 0 : 1),
    daily,
  );
  const runs = save.runs + (died ? 1 : 0);
  const feats = [...new Set([...save.feats, ...state.feats])];
  if (daily) return { ...banked, runs, feats };
  const run = died ? state.checkpoint : nextLevel(state);
  return { ...banked, runs, feats, run };
}

/**
 * Banks a death or a cleared level of a run that is `daily` (its day) or
 * not (null). Pausing, hiding and quitting bank nothing, as before the host.
 */
function settleFury(daily: string | null) {
  return (save: FurySave, s: DeepReadonly<FuryState>, why: SettleWhy) =>
    why === 'level' || why === 'death'
      ? bankRun(save, liveFury(s), daily, why === 'death')
      : save;
}

/** A cleared level ('travel', its loot picked) banks and plays on; a death ends the run. */
function furyOutcome(ev: FuryEvent): Outcome | null {
  if (ev.type !== 'phase') return null;
  if (ev.phase === 'travel') return 'level';
  return ev.phase === 'dead' ? 'death' : null;
}

/** True between fights, where a change of quality goes unseen. */
function furyCalm(s: DeepReadonly<FuryState>) {
  return s.phase !== 'wave' && s.phase !== 'boss';
}

/**
 * One run of Fury as the host plays it: `kit`'s pictures and sound, banked
 * as the daily run of `daily` or as the endless run (null), on the audio
 * clock or, while DEV and e2e hold the page's frames, the page's. A button
 * masher never pauses itself while its page shows: a hitch is skipped with
 * every press in it kept, and the window losing focus changes nothing.
 */
export function furyGame(
  kit: FuryKit,
  daily: string | null,
  clock: 'audio' | 'performance',
): GameDef<FuryTypes, RenderHost> {
  return {
    id: furySim.id,
    sim: furySim,
    catalog: FURY_CATALOG,
    groups: () => [],
    input: FURY_INPUT,
    cues: FURY_CUES,
    save: FURY_SAVE,
    clock,
    stall: 'play-on',
    blur: 'play-on',
    flow: FURY_FLOW,
    scene: (ctx) => [new FuryScene(ctx, kit, clock === 'audio')],
    ui: furyUi,
    command: furyCommand,
    settle: settleFury(daily),
    calm: furyCalm,
    resume: () => null,
    outcome: furyOutcome,
  };
}

/** The page's sound on `host`'s audio engine: one per page, for every run it plays. */
export function furyAudio(host: Host): FuryAudio {
  return new FuryAudio(host.audio, host.platform);
}

/** The page's host for Fury in `container`, over `platform` (webPlatform of it). */
export function createFuryHost(container: HTMLElement, platform: Platform) {
  return createHost(container, platform, {
    debug: FURY_DEBUG,
    catalog: FURY_CATALOG,
  });
}

export { prepareFury, type FuryKit } from './view/context';
