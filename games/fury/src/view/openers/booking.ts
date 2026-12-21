import { bookRoadshow } from '../players/booking';
import { bossAt, plusOneAt, type RealmId } from '../../sim/content/realms';

type RoadCast = typeof import('./company').ROAD_CAST;
let company: RoadCast | undefined;

/** The Combine comes with every run as a potential helper. Other headliners bring their own stage business. */
export async function bookBosses(route: readonly RealmId[], stop: number) {
  if (
    company ||
    (bossAt(route, stop).actor === 'baler' && !plusOneAt(route, stop))
  )
    return;
  await bookHeadliners();
}

async function bookHeadliners() {
  if (!company) company = (await import('./company')).ROAD_CAST;
}

/** Studio previews may cast any actor without starting the corresponding level. */
export async function bookCompany() {
  await Promise.all([bookHeadliners(), bookRoadshow()]);
}

/** Check the entire bill before a boss can take the stage. */
export function bookedBosses() {
  if (!company) throw new Error('Unprepared boss cast');
  return company;
}
