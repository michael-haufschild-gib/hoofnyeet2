import { circuitLength } from '../sim/content/worlds';
import { GADGETS, PERK_IDS } from '../sim/types/perk-ids';
import {
  createScope,
  type DeepReadonly,
  type Scope,
  signal,
  type SignalSource,
} from '../../../../packages/core/src/index';
import type { FuryAudio } from '../audio/audio';
import { AUDIO_IDS } from '../audio/ids';
import { openingModules } from '../modules';
import { loadPhysics } from '../../../../packages/physics/src/index';
import { prepareFight, type FurySupplies } from '../loads';
import { standardRoute } from '../sim/content/realms';
import { blankFury, type FuryOptions } from '../sim/fresh';
import type { Checkpoint, FuryState } from '../sim/types/types';
import { ENCORES } from '../sim/types/special';
import { verdictPictures } from './gear/loot';
import { FuryArt } from './art';
import { bookCompany } from './openers/booking';
import { bookScenery } from './scenery/booking';
import { bookDemolition } from './demolition/booking';
import { venueAt } from '../sim/content/venues';
import { bookTour } from './footwork/performance';
import { costumePath } from './players/program';
import type { RenderHost } from '../../../../packages/render/src/index';
import type { FurySession } from '../session';

/**
 * What Fury's scene is made with beyond the host's ViewContext: the run's
 * pictures, the page's sound, and the level on screen, which the scene
 * fills in for the debug handle.
 */
export interface FuryKit extends FurySupplies {
  /** The views of the level on screen; null until the host starts one. */
  session: FurySession | null;
  /** Loaded with the first arena and reused synchronously on Again and travel. */
  readonly Session: typeof FurySession;
  /** State behind a mounted opaque report or prize tray. Again still shows the death gag. */
  readonly covered: SignalSource<FuryState | null>;
  /** The clock-only update this page can keep playing from. */
  parked?: Checkpoint;
}

// A stylesheet face that failed stays broken after reconnecting. Register a fresh face for this page.
async function nunito(
  audio: FuryAudio,
  weight: '400' | '700' | '900',
  signal: AbortSignal,
) {
  try {
    await document.fonts.load(weight + ' 16px Nunito');
  } catch (error) {
    const report = await audio.files.load(weight, {
      owner: document.fonts,
      signal,
    });
    if (report.outcome !== 'loaded')
      throw new Error('Lettering unavailable. Try again.', {
        cause: report.failed[0] ?? error,
      });
  }
}

// A module worker can fetch its own import graph. Give it only the time
// left in the opening and keep the loaded engine even if there was none.
async function warmPhysics(opening: Scope) {
  const physics = await loadPhysics();
  if (!opening.disposed) {
    const cancel = physics.warmContacts();
    if (cancel) opening.onDispose(cancel);
  }
  return physics;
}

/** Hold the first beat until the fight, text and ragdoll code are local. A retry keeps the same plan. */
export async function prepareFury(
  audio: FuryAudio,
  o: FuryOptions,
  stage?: RenderHost['uploads']['stageOpening'],
  ready?: () => void,
  page?: Scope,
  modules?: { guide: () => Promise<unknown>; broadcast?: Promise<unknown> },
): Promise<FuryKit> {
  const s = blankFury(o);
  const reserve = stage && o.resume ? verdictPictures(s.perks) : undefined;
  const art = new FuryArt(
    audio.files,
    stage && reserve
      ? (texture, url, files) =>
          stage(
            texture,
            url,
            files,
            reserve.has(texture.source.label) ? 'prop' : undefined,
          )
      : stage,
  );
  const lettering = new AbortController();
  // Until a run takes over, a failed renderer or an unmount can end the
  // page while a response is still outstanding.
  const opening = page?.child('opening') ?? createScope('opening');
  const keepArt = opening.onDispose(() => {
    lettering.abort();
    art.dispose();
  });
  try {
    // The session and its actors share code. Let the entire cast finish
    // loading before a failed import can put Retry on the screen.
    const engine = openingModules(
      warmPhysics(opening),
      import('../session'),
      modules?.broadcast,
    );
    await Promise.all([
      prepareFight(art, audio, s, 'all', ready, {
        engine,
        reserve,
        guide: modules?.guide,
      }),
      audio.measured,
      document.fonts.load('40px "Lilita One"'),
      nunito(audio, '400', lettering.signal),
      nunito(audio, '700', lettering.signal),
      nunito(audio, '900', lettering.signal),
    ]);
    const [physics, { FurySession }] = await engine;
    lettering.signal.throwIfAborted();
    keepArt();
    return {
      art,
      audio,
      physics,
      session: null,
      Session: FurySession,
      covered: signal<FuryState | null>(null),
    };
  } finally {
    opening.dispose();
  }
}

/** Tooling seam: fetches every world's art, every sound and every track. */
export async function preloadEverything(kit: FuryKit) {
  const route = standardRoute();
  await Promise.all([
    bookCompany(),
    bookTour(),
    ...Array.from({ length: circuitLength(route) * 3 }, (_, stop) =>
      Promise.all([
        kit.art.prepareStop(route, stop),
        bookScenery(venueAt(route, stop).level),
        bookDemolition(stop),
      ]),
    ),
    kit.art.prepareCommon(),
    kit.art.prepareActors(['sun']),
    kit.art.prepareOutfit([...PERK_IDS, ...GADGETS]),
    ...ENCORES.map((id) => kit.art.load(costumePath(id))),
    kit.audio.load(AUDIO_IDS),
  ]);
}

/**
 * True for every state the host hands Fury: it is the FuryState its Runner
 * steps, read-only only in type so that views never write it.
 */
function isLive(
  _s: DeepReadonly<FuryState>,
): _s is DeepReadonly<FuryState> & FuryState {
  return true;
}

/** The FuryState the host's read-only view `s` is, for the views written against it. */
export function liveFury(s: DeepReadonly<FuryState>): FuryState {
  if (isLive(s)) return s;
  throw new TypeError('[AGENT FIX]: isLive holds for every state; restore it.');
}
