import { catalog, type SoundId } from '../assets.gen';
import { orbitalBooked } from '../content/specials';
import { nextSpecial } from '../sim/combat/charge';
import { pickSuper, SUPERS } from '../sim/combat/supers';
import { bossTrack } from '../sim/chart/music';
import { sideshowTicket } from '../sim/chart/sideshows';
import { bossAct, isSolarBoss, type BossActor } from '../sim/content/bosses';
import {
  bossAmmo,
  bossAt,
  plusOneAt,
  REALMS,
  realmAt,
} from '../sim/content/realms';
import type { ActorId } from '../sim/content/roster';
import { venueAt } from '../sim/content/venues';
import { withCrew } from '../sim/gear/crew';
import type { PerkId } from '../sim/types/perk-ids';
import { SPECIAL_POOL, type SpecialId } from '../sim/types/special';
import type { FuryState, SuperId } from '../sim/types/types';
import { FURY_CUES, SPECIAL_RECORDING } from './cues';
import { ENTRANCE_SOUNDS, tossSound } from './entrances';
import { type AudioId, BUTTON_POP } from './ids';
import type { FurySfx } from './sfx';

type Clips = readonly FurySfx[];

// The selected route's title preview starts with the first touch and impact.
const CONTACT = catalog.groups.contact.filter(
  (id): id is SoundId => catalog.entries[id].kind === 'audio',
) satisfies readonly AudioId[];

// Neither Farm chart has dodgers. Cod, Fridge and a custom boss can still bounce.
const FARM_CONTACT = CONTACT.filter((id) => id !== 'boing');

function openingFarm(s: FuryState, stop: number) {
  return (
    stop === 0 &&
    s.stop === 0 &&
    !s.perks.length &&
    s.route.length === REALMS.length &&
    REALMS.every((realm, i) => realm.id === s.route[i])
  );
}

const RAMPAGE: Clips = ['gore-ignite', 'fanfare', 'ribs-rise', 'crack-apart'];

const EQUIPPED: Partial<Record<PerkId, Clips>> = {
  beans: ['gas-spring'],
  coil: ['retina-zap'],
  honk: ['goose'],
  fridge: ['wind'],
  frog: ['spring-croak'],
  defib: ['nuclear', 'bear-hug', 'big-swallow'],
  piano: ['piano'],
  rubber: ['tumbleweed', 'hay-sneeze'],
  flush: ['water'],
  ghostly: ['ghost'],
  lifering: ['goose'],
  valve: ['gas-spring'],
  salvage: ['insurance'],
  vows: ['organ-windup', ...RAMPAGE],
  carbon: ['receipt-rip'],
  wig: ['barbershop'],
};

const AUTO: Record<SuperId, Clips> = {
  chipper: ['baler', 'wet-baler'],
  vortex: ['blackhole', 'vacuum-pack', 'monster-belch'],
  sun: ['gore-ignite', 'nuclear', 'bone-pop'],
  nuke: ['nuclear'],
  boot: ['wind'],
  jaws: ['organ-windup', 'teethchomp', 'tooth-plink', 'monster-belch'],
  piano: ['wind', 'piano', 'contralto'],
  ufo: ['ufo', 'vacuum-pack', 'ufo-sneeze'],
  laser: ['organ-windup', 'retina-zap', 'lovelight'],
};

const REGULAR = SPECIAL_POOL.filter((id) => id !== 'orbital');
const SPECIAL: Record<SpecialId, Clips> = {
  quake: ['throne-crack'],
  dung: ['bowel-solo', 'stool-dragon', 'skedaddle', 'carpet', 'teethchomp'],
  copter: ['tissue-stretch'],
  trojan: [],
  napalm: ['chilli-bombs'],
  bovine: ['water', 'high-note', 'dairy-press'],
  runaway: [],
  gavel: [],
  cluck: ['omelette', 'wet-baler'],
  orbital: ['peck-it', 'forecast', 'world-cracks', 'shellshock'],
};

/** The firing cue and timed effects travel with the satellite sheet. */
export const ORBITAL_RECORDINGS: Clips = [
  SPECIAL_RECORDING.orbital,
  ...SPECIAL.orbital,
];

/** The opening the title can preview. A banked move may fire on the first wave tick. */
export function openingSounds(s: FuryState, stop = s.stop): AudioId[] {
  const { music, cast, shot } = realmAt(s.route, stop);
  const actors = [...Object.values(cast).flat(), shot];
  const gear = withCrew(s.perks, stop).flatMap((id) => EQUIPPED[id] ?? []);
  if (venueAt(s.route, stop).level === 16) gear.push('gas-spring');
  const move = nextSpecial(s);
  const weapon = s.meter.armed ? s.meter.weapon : pickSuper(stop, 0);
  return [
    ...new Set<AudioId>([
      music,
      ...(openingFarm(s, stop) ? FARM_CONTACT : CONTACT),
      ...actors.flatMap((id) => CAST[id] ?? []),
      ...venueSounds(s, stop),
      SPECIAL_RECORDING[move],
      ...SPECIAL[move],
      ...AUTO[weapon],
      ...gear,
    ]),
  ];
}

// A reload changes the death gag. All six are needed to make Again local.
const FIGHT: Clips = [
  BUTTON_POP,
  'crowd',
  'tissue-stretch',
  'tooth-plink',
  'shave',
  'laugh',
  'glassbreak',
  'gallop',
  'vacuum-pack',
  'organ-applause',
  ...RAMPAGE,
  'drop-whistle',
  'atomic-arse',
  'last-laugh',
  'lose',
  'wobble',
  'baler',
  'wet-baler',
  'haunted-encore',
  'rib-xylophone',
  'soul-reject',
];

// Farm has no VIP, Buck or tin guard. A carried weapon still adds its own cues.
const FARM_FIGHT = FIGHT.filter((id) => id !== 'laugh' && id !== 'tooth-plink');

const REWARD: Clips = [
  'fury-rush',
  'fury-scrunch',
  'fury-clincher',
  'fury-stampede',
  'fury-detonate',
  'fury-bell',
  'win',
  'court-clobber',
  'court-flush',
  'upgrade',
  'equip',
  'wind',
];

const CAST: Partial<Record<ActorId, Clips>> = {
  skeleton: ['lid-knock', 'bone-kebab'],
  moderator: ['ban-hammer'],
  podfather: ['dead-air'],
  downsizer: ['pink-slip'],
  hoax: ['thaw'],
  bouquet: ['bouquet-chomp'],
  baler: ['unminced', 'sausage-march'],
  turkey: ['green-cloud'],
};

function venueSounds(s: FuryState, stop: number) {
  const { resident, physics, id } = venueAt(s.route, stop);
  const clips: FurySfx[] = [];
  if (id === 'flume') clips.push('water');
  if (resident?.kind === 'spring') clips.push('snaps', 'sow-re-mi');
  if (resident?.kind === 'tandem') clips.push('pull-out');
  if (resident?.kind === 'bellows' || physics === 'gust')
    clips.push('air-biscuit');
  if (physics === 'press') clips.push('overbite');
  if (physics === 'lift') clips.push('up-yours');
  return clips;
}

function interval(s: FuryState) {
  const { stop } = s;
  const clips: FurySfx[] = [];
  if (stop >= 3) clips.push('beat-box');
  if (stop % 6 === 3) clips.push('little-dribblers', 'money-shot');
  if (stop % 2 === 1) clips.push('sow-re-mi', 'bankrupt');
  else if (stop >= 2) {
    const act = sideshowTicket(s);
    if (act === 'kiss') clips.push('beak-french', 'smacker');
    if (act === 'strike') clips.push('bowl-movement');
  }
  return clips;
}

function headliner(actor: BossActor) {
  const { muzzle, second } = bossAct(actor);
  const round = bossAmmo(actor);
  const clips: FurySfx[] = [
    tossSound(round, muzzle.flight),
    ...(CAST[actor] ?? []),
    ...(CAST[round] ?? []),
  ];
  if (isSolarBoss(actor)) clips.push('nuclear');
  if (second) clips.push(tossSound(round, second.flight));
  // A guest can finish the whole entrance alone if the host dies first.
  for (const [, cue] of ENTRANCE_SOUNDS[actor]) {
    const clip = FURY_CUES.named[cue].sound;
    if (typeof clip === 'string') clips.push(clip);
  }
  return clips;
}

/** Field and boss loops, both casts and every move. Boss escorts can repeat until any encore comes up. */
export function levelSounds(s: FuryState): AudioId[] {
  const { route, stop } = s;
  const farm: Clips =
    venueAt(route, stop).level === 1
      ? ['cat-slap', 'porcelain-smile', 'bent-axle', 'milk-twist']
      : [];
  const host = bossAt(route, stop);
  const guest = plusOneAt(route, stop);
  const weapons = SUPERS.slice(0, stop + 1).flatMap(({ id }) => AUTO[id]);
  const moves = orbitalBooked(s) ? SPECIAL_POOL : REGULAR;
  return [
    ...new Set<AudioId>([
      realmAt(route, stop).music,
      bossTrack(stop),
      ...openingSounds(s),
      ...(openingFarm(s, stop) ? FARM_FIGHT : FIGHT),
      ...farm,
      ...moves.map((id) => SPECIAL_RECORDING[id]),
      ...moves.flatMap((id) => SPECIAL[id]),
      ...weapons,
      ...interval(s),
      ...headliner(host.actor),
      ...(guest ? headliner(guest.actor) : []),
      ...REWARD,
    ]),
  ];
}
