import { bossAct, type BossActor } from './sim/content/bosses';
import { actorDef, type ActorId, type SheetId } from './sim/content/roster';

/** The grid used for a cast member and the other acts on its page. */
export function sheetPath(sheet: SheetId) {
  return '/arcade/' + sheet + '.webp';
}

/** Portrait or sheet of a single actor. */
export function actorPath(actor: ActorId) {
  const art = actorDef(actor).art;
  return 'file' in art ? art.file : sheetPath(art.sheet);
}

/** Later bosses keep their live rounds on the same atlas as their moving parts. */
export function headlinerPath(actor: BossActor) {
  const { round } = bossAct(actor);
  if (round) return actorPath(round);
  const file = actor === 'officeGoose' ? 'office-goose' : actor;
  return '/arcade/acts/' + file + '.webp';
}
