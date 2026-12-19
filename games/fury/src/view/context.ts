import { circuitLength } from '../sim/content/worlds';
import { PERK_IDS } from '../sim/types/perk-ids';
import type { DeepReadonly } from '../../../../packages/core/src/index';
import type { FuryAudio } from '../audio/audio';
import { FURY_SOUNDS } from '../audio/ids';
import { TRACKS, type TrackId } from '../sim/chart/music';
import { realmAt, standardRoute } from '../sim/content/realms';
import type { FuryOptions } from '../sim/fresh';
import { createFury } from '../sim/sim';
import type { FuryState } from '../sim/types/types';
import { ENCORES } from '../sim/types/special';
import { FuryArt } from './art';
import { prepareEncores } from './encores/company';
import { costumePath } from './players/program';
import type { FurySession } from '../session';

/**
 * What Fury's scene is made with beyond the host's ViewContext: the run's
 * pictures, the page's sound, and the level on screen, which the scene
 * fills in for the debug handle.
 */
export interface FuryKit {
  readonly art: FuryArt;
  readonly audio: FuryAudio;
  /** The views of the level on screen; null until the host starts one. */
  session: FurySession | null;
}

/**
 * Loads what the level `o` opens with before the host starts it, as a run
 * mounted before its clock started: the common pictures and the level's
 * world, the effects and its track, and the display font, once the engine
 * knows its mixer's delay, which the first beat allows for. Resolves the
 * run's kit; the scene frees its pictures when the run ends.
 */
export async function prepareFury(audio: FuryAudio, o: FuryOptions) {
  const art = new FuryArt();
  const s = createFury(o);
  const realm = realmAt(s.route, s.stop);
  try {
    audio.pin([realm.music]);
    await Promise.all([
      art.prepareCommon(),
      prepareEncores(art, s),
      art.prepareStop(s.route, s.stop, s.perks),
      audio.load([...FURY_SOUNDS, realm.music]),
      audio.measured,
      document.fonts.load('40px "Lilita One"'),
    ]);
  } catch (error) {
    // The caller owns no kit yet. Abort other decodes before they acquire a texture.
    art.dispose();
    throw error;
  }
  const kit: FuryKit = { art, audio, session: null };
  return kit;
}

function isTrack(key: string): key is TrackId {
  return key in TRACKS;
}

/** Tooling seam: fetches every world's art, every sound and every track. */
export async function preloadEverything(kit: FuryKit) {
  const tracks = Object.keys(TRACKS).filter(isTrack);
  const route = standardRoute();
  await Promise.all([
    ...Array.from({ length: circuitLength(route) * 3 }, (_, stop) =>
      kit.art.prepareStop(route, stop),
    ),
    kit.art.prepareActors(['sun']),
    kit.art.prepareOutfit(PERK_IDS),
    ...ENCORES.map((id) => kit.art.load(costumePath(id))),
    kit.audio.load([...FURY_SOUNDS, ...tracks]),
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
