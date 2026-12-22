import type { RenderHost } from '../../../../packages/render/src/index';
import { catalog, type ImageId } from '../assets.gen';
import { isGadget, type PerkId } from '../sim/types/perk-ids';
import { PERKS } from '../sim/gear/perks';
import { SOUVENIR_ART } from '../sim/gear/tour';
import { mutatorsAt } from '../sim/gear/mutators';
import { recruitAt, withCrew } from '../sim/gear/crew';
import { bossAt } from '../sim/content/realms';
import { ACTORS } from '../sim/content/roster';
import { isSolarBoss } from '../sim/content/bosses';
import { SUPERS } from '../sim/combat/supers';
import { nextSpecial } from '../sim/combat/charge';
import { HATS, hatsWorn } from '../sim/gear/rank';
import { isEncore } from '../sim/types/special';
import type { FuryState, SuperId } from '../sim/types/types';
import { FAN_SHEET, TOUR_RAILS, tracksideFiles } from './arena/supporters';
import {
  actorPath,
  costumePath,
  headlinerPath,
  sheetPath,
} from './players/program';

/** Organs thrown by a kick and dropped by the rain. */
export const GIBS = [
  'carnage/brain',
  'carnage/heart',
  'carnage/tooth',
  'carnage/sausage',
  'carnage/skin',
  'sprites/bone',
  'sprites/eye',
  'sprites/teeth',
] as const;

const COMMON = catalog.groups.pony.map((id) => catalog.entries[id].url);

/** Named pictures under /art, including the nuclear weapon's cloud. */
export type CommonArt = ImageId | 'carnage/nuclear-cloud';

/** Pages of the pony's expressions, in face index order. */
export const MUGS = [
  '/arcade/faces.webp',
  '/arcade/mugshots.webp',
  '/arcade/reactions.webp',
] as const;

const STUNT_ICONS = '/arcade/stunts.webp';

/** Pictures the supers and the scenery need whatever the world. */
const EXTRAS = [
  costumePath('overstuffed'),
  costumePath('bonebroth'),
  costumePath('aftershock'),
  costumePath('shitstorm'),
  costumePath('bunker'),
  costumePath('forelock'),
  STUNT_ICONS,
  '/art/sprites/helmet.webp',
  '/art/sprites/hay.webp',
  '/art/sprites/cube.webp',
  '/art/sprites/bentLeg.webp',
  '/art/sprites/skeletal-hind-leg.webp',
];

/** Fixed cell order of the ordinary stunts and their projectiles. */
export const STUNT_CELLS = {
  quake: 0,
  dung: 1,
  copter: 2,
  clod: 3,
  corn: 4,
  link: 5,
} as const;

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
const PROMOTIONS = costumePath('promotions');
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

/** Gear no shop sells any more. A dead boss still coughs it up. */
const ATTIC = [
  'balloon',
  'hatch',
  'loose',
  'rat',
  'sneeze',
  'tram',
  'wings',
].map((id) => '/arcade/gear/' + id + '.webp');

/** Every icon in the gear cupboard. */
const SHELF = [...PERKS.map(({ id }) => gearIcon(id)), ...ATTIC];

/** Sheets of small junk: cell size, columns and how many cells are worth throwing. */
const JUNK = [
  { path: '/arcade/understudies.webp', size: 48, columns: 12, cells: 120 },
  { path: '/arcade/arcade-icons.webp', size: 160, columns: 3, cells: 9 },
  { path: '/arcade/kit-rally.webp', size: 192, columns: 3, cells: 6 },
] as const;
const SHEETS = [
  ...JUNK,
  { path: SURGERY, size: 256, columns: 3, cells: 6 },
] as const;

const LOOSE = [
  '/art/carnage/turnstile.webp',
  '/art/sprites/magnetic-horseshoe.webp',
  '/art/sprites/wing-right.webp',
  ...SOUVENIR_ART,
];

/** The throw order and the loader share this inventory, including retired gear. */
export const BOSS_LOOT = {
  shelf: SHELF,
  retired: ATTIC,
  junk: JUNK,
  sheets: SHEETS,
  loose: LOOSE,
};

/** Pictures to fetch ahead of the first dead boss. */
export const LOOT_ART = [...SHELF, ...SHEETS.map((s) => s.path), ...LOOSE];

const REMAINS = [
  GRAVE,
  actorPath('ghost'),
  actorPath('skeleton'),
  actorPath('reaper'),
  ...PONY_BITS.map((bit) => '/art/sprites/' + bit.name + '.webp'),
];

const IMPACT_PAGES = new Set([
  ...LOOT_ART,
  ...REMAINS,
  ...COMMON,
  ...MUGS,
  ...EXTRAS,
  ...HAT_FILES,
  BANDWAGON,
  GAS,
  WEATHER,
  ...Object.values(AUTO).flat(),
  ...Object.values(ACTORS).map(({ art }) =>
    'file' in art ? art.file : sheetPath(art.sheet),
  ),
  ENCORE_ICONS,
]);

/** Stage only booked cast, moving props and effects. Leave the paintings on their own budget. */
export function desktopPictures(
  render: Pick<RenderHost, 'trackPicture' | 'uploads'>,
): RenderHost['trackPicture'] {
  return (texture, url, files) => {
    const path = texture.source.label;
    if (
      path.startsWith('/arcade/cast/') ||
      path.startsWith('/arcade/post/') ||
      path.startsWith('/arcade/acts/') ||
      path.startsWith('/arcade/scenery/') ||
      path.startsWith('/arcade/stomp-') ||
      IMPACT_PAGES.has(path)
    )
      render.uploads.stageOpening(texture, url, files);
    else render.trackPicture(texture, url, files);
  };
}

const APPROACH = [
  BANDWAGON,
  SURGERY,
  ...REMAINS,
  '/arcade/cast/curtain-call.webp',
  costumePath('tribunal'),
  costumePath('objection'),
  '/arcade/kit-rally.webp',
];

/** The pad, weather, equipped gear and hats visible on entry. Fixtures without a state request the complete library. */
function openingPictures(s?: FuryState) {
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

/** Shared by title speculation and run setup. Fixtures without a state include every rail. */
export function commonPictures(s?: FuryState) {
  return [
    ...COMMON,
    ...MUGS,
    FAN_SHEET,
    ...(s ? [] : [TOUR_RAILS, ...tracksideFiles()]),
    ...EXTRAS,
    ...openingPictures(s),
  ];
}

/** Stage remaining weapons and the next unlock. A verdict earns at most one additional hat. */
export function fightPictures(s: FuryState) {
  const hat = HAT_FILES[hatsWorn(s.tally.style)];
  const files = [ENCORE_ICONS, ...APPROACH];
  for (const { id } of SUPERS.slice(0, s.stop + 2))
    files.push(...(AUTO[id] ?? []));
  if (s.stop < 2 && isSolarBoss(bossAt(s.route, s.stop).actor))
    files.push(...(AUTO.nuke ?? []));
  // The shop counts a free hire before previewing the rank of each card.
  if (s.gadgets.length || recruitAt(s.stop + 1)) files.push(PROMOTIONS);
  if (hat) files.push(hat);
  return files;
}

/** Include the free promotion if an incoming machine was already bought. */
export function arrivalOutfit(perks: readonly PerkId[], stop: number) {
  const packed = withCrew(perks, stop - 1);
  const recruit = recruitAt(stop);
  if (recruit) packed.push(recruit);
  return packed;
}

/** A pick or paid reroll can change the first shot of the incoming wave. */
export function offerPictures(s: FuryState) {
  const stop = s.stop + 1;
  const gear = arrivalOutfit(s.offer, stop);
  const files: string[] = [];
  if (gear.includes('frog') || mutatorsAt(s.seed, stop).includes('plague'))
    files.push(WEATHER);
  if (gear.some(isGadget) || recruitAt(stop + 1)) files.push(PROMOTIONS);
  if (gear.includes('beans')) files.push(GAS);
  if (gear.includes('fridge')) files.push(costumePath('coldcase'));
  return files;
}

/** The next visible act and the ones available immediately after a charge. */
export function encorePictures(s: FuryState, reserve: number) {
  const pages: string[] = [];
  for (let ahead = 0; ahead <= reserve; ahead++) {
    const id = nextSpecial(s, ahead);
    if (isEncore(id)) pages.push(costumePath(id));
  }
  return pages;
}

/** The standalone illustration that can replace a fitted cutout. */
export function gearIcon(id: PerkId) {
  return '/arcade/gear/' + id + '.webp';
}

/** A duplicate purchase promotes its icon to the start of the row. */
export function newestGear(perks: readonly PerkId[]) {
  return new Set(perks.slice().reverse());
}

/** Even the widest scoreboard has 240 px for 26 px slots. Pause previews the first three. */
export function openingIcons(perks: readonly PerkId[]) {
  return [...newestGear(perks)].slice(0, 9).map(gearIcon);
}
