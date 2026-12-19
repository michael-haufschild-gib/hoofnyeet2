import { circuitLength } from '../sim/content/worlds';
import { GADGETS, PERK_IDS } from '../sim/types/perk-ids';
import type { DeepReadonly } from '../../../../packages/core/src/index';
import type { FuryAudio } from '../audio/audio';
import { AUDIO_IDS } from '../audio/ids';
import { openingSounds } from '../audio/stream';
import { openingIcons } from './gear/loadout';
import { realmAt, standardRoute } from '../sim/content/realms';
import type { FuryOptions } from '../sim/fresh';
import { createFury } from '../sim/sim';
import type { FuryState } from '../sim/types/types';
import { ENCORES } from '../sim/types/special';
import { FuryArt } from './art';
import { prepareEncores } from './encores/company';
import { costumePath } from './players/program';
import type { RenderHost } from '../../../../packages/render/src/index';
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
 * run's kit; the scene frees its pictures when the run ends. On a phone
 * `stage` can upload a sheet as soon as it decodes under the loader.
 */
export async function prepareFury(
  audio: FuryAudio,
  o: FuryOptions,
  stage?: RenderHost['trackPicture'],
) {
  const art = new FuryArt(audio.files, stage);
  const s = createFury(o);
  const realm = realmAt(s.route, s.stop);
  try {
    audio.pin([realm.music]);
    const cues = audio.load(openingSounds(s));
    const icons = openingIcons(s.perks);
    // Warm the phone row first. A stalled icon must never take the last network
    // slot from the arena. The fitted plate can cover it until the trophy pass.
    const warm = (file: string) => art.load(file);
    void Promise.allSettled(icons.slice(0, 4).map(warm));
    const opening = Promise.all([
      cues,
      art.prepareCommon(s),
      // A banked attack can expose its successor on the very first hit.
      prepareEncores(art, s, 1),
      art.prepareStop(s.route, s.stop, s.perks, 'opening'),
      audio.measured,
      document.fonts.load('40px "Lilita One"'),
    ]);
    void Promise.allSettled(icons.slice(4).map(warm));
    await opening;
  } catch (error) {
    // The caller owns no kit yet. Abort other decodes before they acquire a texture.
    art.dispose();
    throw error;
  }
  const kit: FuryKit = { art, audio, session: null };
  return kit;
}

/** Tooling seam: fetches every world's art, every sound and every track. */
export async function preloadEverything(kit: FuryKit) {
  const route = standardRoute();
  await Promise.all([
    ...Array.from({ length: circuitLength(route) * 3 }, (_, stop) =>
      kit.art.prepareStop(route, stop),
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
