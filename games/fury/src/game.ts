import {
  LOCAL_POWER,
  localPowerGame,
  type LocalAction,
  powerFor,
} from './local-power';
import { FURY_CATALOG } from './media';
import { type DeepReadonly, machine } from '../../../packages/core/src/index';
import {
  createHost,
  type FlowEvent,
  type GameDef,
  type GameTypes,
  type Host,
  type SettleWhy,
} from '../../../packages/host/src/index';
import type { Platform } from '../../../packages/platform/src/index';
import type { RenderHost } from '../../../packages/render/src/index';
import { FuryAudio } from './audio/audio';
import { FURY_CUES } from './audio/cues';
import { furyRunInput } from './input';
import {
  bankFuryRun,
  bankFuryTime,
  demolitionBest,
  furyOutcome,
  type FuryReplacement,
  recoverFurySave,
  watchFuryTime,
} from './progress';
import { FURY_SAVE, type FurySave } from './save/save';
import { type FuryAction, furySim } from './sim/def';
import { demolitionCall } from './sim/demolition';
import type { Demolition } from './sim/types/demolition';
import type { ScrapRecord } from './view/demolition/board';
import type { FuryOptions } from './sim/fresh';
import { powerAvailable } from './sim/types/footwork';
import { awardWindow } from './sim/types/lessons';
import type { PerkId } from './sim/types/perk-ids';
import type { FuryEvent, FuryState, Phase } from './sim/types/types';
import { type FuryKit, liveFury } from './view/context';
import { FuryScene } from './view/scene';

/** DEV and e2e builds: the host's debug handle and checks are on. */
export const FURY_DEBUG =
  typeof import.meta.env !== 'undefined' &&
  (import.meta.env.DEV || import.meta.env.MODE === 'e2e');

export { FURY_CATALOG };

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
 * the screens render; a new snapshot comes only when the phase, the end-of-level verdict,
 * the demolition call, the perks on offer or the coins change.
 */
export interface FuryUi {
  readonly state: FuryState;
  readonly phase: Phase;
  readonly offer: readonly PerkId[];
  readonly coins: number;
  readonly verdict: boolean;
  readonly yard: ReturnType<typeof demolitionCall>;
}

/** What the perk screen sends: take the offered perk at `index`, or pay for another draw. */
export type FuryCommand =
  | { readonly type: 'pick'; readonly index: number }
  | { readonly type: 'reroll' };

/** Fury's GameTypes. */
export interface FuryTypes extends GameTypes {
  readonly state: FuryState;
  readonly action: LocalAction;
  readonly event: FuryEvent;
  readonly options: FuryOptions;
  readonly save: FurySave;
  readonly ui: FuryUi;
  readonly command: FuryCommand;
  readonly screen: FuryScreen;
}

/** The snapshot of `s`; `prev` itself while nothing it shows changed. */
function furyUi(s: DeepReadonly<FuryState>, prev: FuryUi | null): FuryUi {
  const state = liveFury(s);
  const verdict = awardWindow(state);
  const yard = demolitionCall(state);
  if (
    prev?.state === state &&
    prev.phase === state.phase &&
    prev.verdict === verdict &&
    prev.yard === yard &&
    prev.offer === state.offer &&
    prev.coins === state.tally.coins
  )
    return prev;
  const { phase, offer } = state;
  return { state, phase, offer, coins: state.tally.coins, verdict, yard };
}

/** The action a perk-screen command becomes. */
function furyCommand(c: FuryCommand): FuryAction {
  return c.type === 'pick' ? { pick: c.index } : 'X';
}

/** Leaving an unfinished career fight keeps elapsed time without awarding loot. */
function settleFury(kit: FuryKit, replacing?: FuryReplacement) {
  return (save: FurySave, s: DeepReadonly<FuryState>, why: SettleWhy) => {
    const state = liveFury(s);
    if (why === 'quit' || why === 'hidden')
      return bankFuryTime(save, state, replacing, kit.parked);
    return bankFuryRun(save, state, why === 'death', replacing, kit.parked);
  };
}

function recordsFor(kit: FuryKit, free: boolean, saved: () => FurySave) {
  return (round: Readonly<Demolition>): ScrapRecord => {
    if (LOCAL_POWER) powerFor(kit)?.watch(round);
    return free ? 'free' : demolitionBest(saved(), round);
  };
}

/** True between fights, where a change of quality goes unseen. */
function furyCalm(s: DeepReadonly<FuryState>) {
  return s.phase !== 'wave' && s.phase !== 'boss' && s.phase !== 'demolition';
}

/**
 * Starts a run on `host`, taking ownership of `kit` on success. A Free Play
 * session never opens the player's save. Both modes use the audio
 * clock or, while DEV and e2e hold the page's frames, the page's. A button
 * masher never pauses itself while its page shows: a hitch is skipped with
 * every press in it kept, and the window losing focus changes nothing.
 */
export function startFury(
  host: Host,
  options: FuryOptions,
  kit: FuryKit,
  free: boolean,
  clock: 'audio' | 'performance',
  replacing?: FuryReplacement,
) {
  const game: GameDef<FuryTypes, RenderHost> = {
    id: furySim.id,
    sim: furySim,
    catalog: FURY_CATALOG,
    groups: () => [],
    input: furyRunInput(
      () => run.ui.get()?.phase === 'demolition',
      host.platform.deviceClass,
      kit.keyboard?.layout,
      () => powerAvailable(run.ui.get()?.state.stop ?? 0),
    ),
    cues: FURY_CUES,
    save: FURY_SAVE,
    banking: free ? 'session' : { afterFailure: recoverFurySave },
    clock,
    stall: 'play-on',
    blur: 'play-on',
    flow: FURY_FLOW,
    scene: (ctx) => [
      new FuryScene(
        ctx,
        kit,
        clock === 'audio',
        host.platform,
        recordsFor(kit, free, () => run.save.get()),
      ),
    ],
    ui: furyUi,
    command: furyCommand,
    settle: free ? (save) => save : settleFury(kit, replacing),
    calm: furyCalm,
    resume: () => null,
    outcome: furyOutcome,
  };
  const run = host.start(
    FURY_DEBUG && LOCAL_POWER
      ? localPowerGame(game, kit, globalThis.location?.hostname ?? '')
      : game,
    options,
  );
  // start disposes the previous run. This one can end before its first scene
  // if the GPU is lost while the host warms its passes.
  const scope = host.render.scope('run');
  if (!free) scope.onDispose(watchFuryTime(run.save, kit));
  scope.own(kit.art);
  scope.onDispose(() => kit.audio.pin([]));
  return run;
}

/** The page's sound on `host`'s audio engine: one per page, for every run it plays. */
export function furyAudio(host: Host): FuryAudio {
  return new FuryAudio(
    host.audio,
    host.platform,
    host.render.uploads.beforeBitmap,
  );
}

/** The page's host for Fury in `container`, over `platform` (webPlatform of it). */
export function createFuryHost(container: HTMLElement, platform: Platform) {
  return createHost(container, platform, {
    debug: FURY_DEBUG,
    catalog: FURY_CATALOG,
  });
}

export { prepareTrip } from './loads';
export { prepareFury, type FuryKit } from './view/context';
