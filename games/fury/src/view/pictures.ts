import { bossAt } from '../sim/content/realms';
import { isSolarBoss } from '../sim/content/bosses';
import { SUPERS } from '../sim/combat/supers';
import { nextSpecial } from '../sim/combat/charge';
import { HATS, hatsWorn } from '../sim/gear/rank';
import { isEncore } from '../sim/types/special';
import type { FuryState, SuperId } from '../sim/types/types';
import { actorPath, costumePath, headlinerPath } from './players/program';

/** Four frames used by the detonation's fireball. */
export const FALLOUT_SHEET = '/arcade/cast/fallout.webp';
/** The six frames of the trophy above the finishing blow. */
export const SHOE_SHEET = '/arcade/cast/sacred-shoe.webp';

/** What is left of the pony when a death takes it apart. */
export const PONY_BITS = [
  { name: 'skeletal-torso', width: 96, height: 58 },
  { name: 'skeletal-hind-leg', width: 40, height: 76 },
  { name: 'skeletal-front-leg-bent', width: 36, height: 74 },
  { name: 'skeletal-front-leg-straight', width: 30, height: 76 },
  { name: 'skeletal-hind-leg-flailing', width: 44, height: 70 },
  { name: 'bentLeg', width: 34, height: 76 },
  { name: 'eyeball-right', width: 22, height: 22 },
  { name: 'eyeball-up', width: 22, height: 22 },
] as const;

const HAT_FILES = HATS.map((hat) => '/art/costumes/' + hat.id + '.webp');
const ENCORE_ICONS = '/arcade/encores.webp';
const WEATHER = '/arcade/weather.webp';
const GAS = '/art/sprites/bean-propulsion-cloud.webp';

const GRAVE = '/art/sprites/grave.webp';
const BANDWAGON = '/arcade/bandwagon.webp';
const SURGERY = '/arcade/kit-surgery.webp';
const AUTO: Partial<Record<SuperId, readonly string[]>> = {
  chipper: [headlinerPath('baler')],
  sun: ['/art/sprites/bonepile.webp'],
  nuke: [
    '/art/carnage/nuclear-cloud.webp',
    '/art/sprites/bonepile.webp',
    '/arcade/lodger-0.webp',
    '/arcade/lodger-1.webp',
    '/arcade/lodger-2.webp',
    '/arcade/lodger-3.webp',
  ],
  piano: [actorPath('piano')],
  jaws: ['/arcade/gnashers.webp'],
  ufo: [actorPath('ufo'), '/art/sprites/jam.webp'],
};

const APPROACH = [
  BANDWAGON,
  SURGERY,
  GRAVE,
  actorPath('ghost'),
  actorPath('skeleton'),
  actorPath('reaper'),
  ...PONY_BITS.map((bit) => '/art/sprites/' + bit.name + '.webp'),
  '/arcade/cast/curtain-call.webp',
  costumePath('tribunal'),
  costumePath('objection'),
  '/arcade/kit-rally.webp',
];

/** The pad, weather, equipped gear and hats visible on entry. Fixtures without a state request the complete library. */
export function openingPictures(s?: FuryState) {
  if (!s)
    return [
      FALLOUT_SHEET,
      SHOE_SHEET,
      ENCORE_ICONS,
      WEATHER,
      GAS,
      '/art/sprites/surprisedHead.webp',
      ...Object.values(AUTO).flat(),
      ...APPROACH,
      ...HAT_FILES,
    ];
  const files = HAT_FILES.slice(0, hatsWorn(s.tally.style));
  const next = nextSpecial(s);
  if ([next, nextSpecial(s, 1)].some(isEncore)) files.push(ENCORE_ICONS);
  if (next === 'copter') files.push(SURGERY);
  if (s.muts.includes('plague') || s.perks.includes('frog'))
    files.push(WEATHER);
  if (s.mods.beans) files.push(GAS);
  if (s.perks.includes('piano')) files.push(actorPath('piano'));
  if (s.checkpoint.tries > 0) files.push(GRAVE);
  if (s.stop > 0) files.push(BANDWAGON);
  return files.concat(AUTO[s.meter.weapon] ?? []);
}

/** Stage remaining weapons and the next unlock. A verdict earns at most one additional hat. */
export function fightPictures(s: FuryState) {
  const hat = HAT_FILES[hatsWorn(s.tally.style)];
  const files = [ENCORE_ICONS, WEATHER, GAS, ...APPROACH];
  for (const { id } of SUPERS.slice(0, s.stop + 2))
    files.push(...(AUTO[id] ?? []));
  if (s.stop < 2 && isSolarBoss(bossAt(s.route, s.stop).actor))
    files.push(...(AUTO.nuke ?? []));
  if (hat) files.push(hat);
  return files;
}
