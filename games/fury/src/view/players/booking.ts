import { Texture, type Container } from 'pixi.js';
import { LOAD_POLICY } from '../../../../../packages/assets/src/index';
import {
  realmAt,
  bossAt,
  plusOneAt,
  type RealmId,
} from '../../sim/content/realms';
import { venueAt } from '../../sim/content/venues';
import type { ActorId } from '../../sim/content/roster';
import type { PlayerPlan } from '../../rigs/players/repertory';
import { PARTS } from './directory';
import { railStrip, tracksideCast, tracksideFiles } from '../arena/supporters';
import { actorPath, leavingPictures, stopArt } from './program';

/** The road carries the previous audience until the new destination comes into view. */
export type TripStage = 'crossfade' | 'settled' | { departing: Container };

type Crossing = {
  sky: string;
  signal: AbortSignal;
};

/** Hold each slot through registration. A crossing gives its first slot to the incoming sky.
 * Oversize stunt sheets take at most three slots alongside the rest of the opening. */
export async function bookSheets(
  paths: readonly string[],
  load: (path: string) => Promise<unknown>,
  crossing?: Crossing,
) {
  const sky = crossing?.sky;
  if (sky) await load(sky);
  let next = 0;
  const worker = async () => {
    while (next < paths.length && !crossing?.signal.aborted) {
      const path = paths[next++];
      if (path && path !== sky) await load(path);
    }
  };
  await Promise.all(
    Array.from({ length: crossing ? LOAD_POLICY.parallel : 3 }, worker),
  );
}

// Hidden sprites can return on resize, and a borrowed cell keeps its whole page alive.
function onStage(view: Container, keep: Set<string>) {
  if (
    'texture' in view &&
    view.texture instanceof Texture &&
    !view.texture.destroyed
  )
    keep.add(view.texture.source.label);
  for (const child of view.children) onStage(child, keep);
}

/** Only the spectators can still walk on during the ride. Already staged props
 * and bodies can finish their animation without keeping the full cast. */
export function tripPictures(
  route: readonly RealmId[],
  stop: number,
  stage: TripStage,
) {
  const keep = stopArt(
    route,
    stop,
    typeof stage === 'object' ? 'travel' : 'all',
  );
  if (typeof stage === 'object') {
    const id = realmAt(route, stop - 1).id;
    keep.add(railStrip(id).page);
    for (const path of tracksideFiles(id)) keep.add(path);
    for (const actor of tracksideCast(id)) keep.add(actorPath(actor));
    onStage(stage.departing, keep);
  }
  const neighbor =
    stage === 'settled'
      ? stopArt(route, stop + 1)
      : leavingPictures(route, stop - 1);
  for (const path of neighbor) keep.add(path);
  return keep;
}

type RoadCast = Readonly<Partial<Record<ActorId, PlayerPlan>>>;
let players: RoadCast | undefined;

/** Only the first Farm with a solo Combine is covered by the resident company. */
export async function bookPlayers(route: readonly RealmId[], stop: number) {
  if (
    players ||
    (stop === 0 &&
      venueAt(route, stop).level === 1 &&
      bossAt(route, stop).actor === 'baler' &&
      !plusOneAt(route, stop))
  )
    return;
  await bookRoadshow();
}

/** The studio and custom bills can call any member of the travelling cast. */
export async function bookRoadshow() {
  if (!players)
    players = (await import('../../rigs/players/roadshow')).ROAD_SHOW;
}

/** Only actors with no cutout sheet can appear as a still. */
export function roadRole(actor: ActorId) {
  if (!PARTS.has(actor)) return undefined;
  const plan = players?.[actor];
  if (!plan) throw new Error('Unprepared puppet: ' + actor);
  return plan;
}
