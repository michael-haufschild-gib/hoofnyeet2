import { RIDERS_FROM } from '../../sim/chart/riders';
import { BOSS_ACTS } from '../../sim/content/bosses';
import { bossAt, plusOneAt, sunStop, WAVES } from '../../sim/content/realms';
import { recruitAt } from '../../sim/gear/crew';
import { perkName } from '../../sim/gear/perks';
import { perkLevel } from '../../sim/types/perk-ids';
import type { FuryEvent, FuryState } from '../../sim/types/types';
import type { Show } from '../show';

type Opening = Extract<FuryEvent, { type: 'wave' }>;

/** The line under a boss's name as it arrives. */
function bossTip(s: FuryState) {
  if (sunStop(s.route, s.stop)) return SUN_TIP;
  const guest = plusOneAt(s.route, s.stop);
  if (guest)
    return 'AND ' + guest.name.toUpperCase() + ' IS BACK FROM THE PASTE';
  const act = BOSS_ACTS[bossAt(s.route, s.stop).actor];
  if (act.moves.includes('pair'))
    return 'PERFECT • KICK ITS JUNK BACK IN ITS FACE';
  return 'KICK THE SHOT • THEN KICK THE BASTARD';
}

const SUN_TIP = 'IT CAME DOWN HERE ITSELF \u2022 KICK ITS CHILDREN BACK AT IT';

/** Stops whose first wave explains the tin hats: the first two with any. */
const TIN_SCHOOL = [13, 14];

const TIN_NOTICE = {
  lesson: true,
  title: 'TIN HATS',
  sub: 'KICK IT OR FIRE A BASTARD THROUGH IT',
  color: 0xbfd8ff,
  span: 2.6,
};

function announceWave(show: Show, s: FuryState, ev: Opening) {
  if (ev.wave === 0 && s.stop === RIDERS_FROM) {
    show.banner.show({
      lesson: true,
      title: 'PILE DRIVER',
      sub: 'KICK ON THE GOLD ARROW. FLATTEN THE QUEUE.',
      color: 0xffe066,
      span: 2.5,
    });
    return;
  }
  const hire = ev.wave === 0 ? recruitAt(s.stop) : undefined;
  if (hire) {
    show.loadout.pop(hire);
    show.banner.show({
      lesson: true,
      title: perkName(hire, perkLevel(s.perks, hire)).toUpperCase(),
      sub:
        hire === 'fridge'
          ? 'ON PAYROLL. NAIL A KICK TO AIM IT.'
          : 'CLEAN KICKS AIM THE CREW.',
      color: 0x8ff6d6,
      span: 1.6,
    });
    return;
  }
  const title = 'WAVE ' + (ev.wave + 1) + '/' + WAVES;
  const school = ev.wave === 0 && TIN_SCHOOL.includes(s.stop);
  show.banner.show(school ? TIN_NOTICE : { title, span: 1.2, minor: true });
}

/** The first bill introduces a new hire or rule. The second names the boss and its returning guest. */
export function billWave(show: Show, s: FuryState, ev: Opening) {
  if (!ev.boss) return announceWave(show, s, ev);
  show.stunts.liftChorus();
  const solar = sunStop(s.route, s.stop);
  show.arena.doom.down = solar;
  show.banner.show({
    title: bossAt(s.route, s.stop).name.toUpperCase(),
    sub: bossTip(s),
    billing: plusOneAt(s.route, s.stop) ? 2 : 1,
    ink: show.art.handbill('challenge'),
    color: 0xff5a4a,
    span: 2.6,
  });
  show.cues.play('boss-roll');
}
