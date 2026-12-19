import { nextSpecial } from '../sim/combat/charge';
import { pickSuper, SUPERS } from '../sim/combat/supers';
import { bossAct, isSolarBoss, type BossActor } from '../sim/content/bosses';
import { bossAmmo, bossAt, plusOneAt, realmAt } from '../sim/content/realms';
import type { ActorId } from '../sim/content/roster';
import { venueAt } from '../sim/content/venues';
import { withCrew } from '../sim/gear/crew';
import type { PerkId } from '../sim/types/perk-ids';
import type { SpecialId } from '../sim/types/special';
import type { FuryState, SuperId } from '../sim/types/types';
import { FURY_CUES, SPECIAL_RECORDING } from './cues';
import { ENTRANCE_SOUNDS, tossSound } from './entrances';
import { type AudioId, BUTTON_POP } from './ids';
import type { FurySfx } from './sfx';

type Clips = readonly FurySfx[];

// Both legs work in the intro. The face, paws, taps and first hit must
// sound even while the first optional recording is still downloading.
const CONTACT: Clips = [
  'flap',
  'kick',
  'stamp',
  'jump',
  'honk',
  'gumboot',
  'splat',
  'squish',
  'blood-bag',
  'boneclatter',
  'sheep',
  'coin',
  'rebound',
  'metalcrash',
  'explosion',
  'woodbreak',
  'warning',
  'ring',
  'saddle-up',
  'boing',
  'receipt-rip',
  'wringer',
  'bone-pop',
  'barbershop',
];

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

function attack(s: FuryState, ahead: number): FurySfx[] {
  const id = nextSpecial(s, ahead);
  return [SPECIAL_RECORDING[id], ...SPECIAL[id]];
}

/** Keep the same three moves in reserve as the outfit pages, including after a refund. */
export function specialSounds(s: FuryState): FurySfx[] {
  return [...attack(s, 0), ...attack(s, 1), ...attack(s, 2), ...attack(s, 3)];
}

/** A saved move may fire on the first wave tick. Queue the field loop first so it has the whole opening to decode. */
export function openingSounds(s: FuryState, stop = s.stop): AudioId[] {
  const { music, cast, shot } = realmAt(s.route, stop);
  const actors = [...Object.values(cast).flat(), shot];
  const gear = withCrew(s.perks, stop).flatMap((id) => EQUIPPED[id] ?? []);
  if (venueAt(s.route, stop).level === 16) gear.push('gas-spring');
  const weapon = s.meter.armed ? s.meter.weapon : pickSuper(stop, 0);
  return [
    ...new Set<AudioId>([
      music,
      ...CONTACT,
      ...actors.flatMap((id) => CAST[id] ?? []),
      ...venueSounds(s, stop),
      ...attack(s, 0),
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
  const { resident, physics } = venueAt(s.route, stop);
  const clips: FurySfx[] = [];
  if (resident?.kind === 'spring') clips.push('snaps', 'sow-re-mi');
  if (resident?.kind === 'tandem') clips.push('pull-out');
  if (resident?.kind === 'bellows' || physics === 'gust')
    clips.push('air-biscuit');
  if (physics === 'press') clips.push('overbite');
  if (physics === 'lift') clips.push('up-yours');
  return clips;
}

function interval(stop: number) {
  const clips: FurySfx[] = [];
  if (stop >= 3) clips.push('beat-box');
  if (stop % 6 === 3) clips.push('little-dribblers', 'money-shot');
  if (stop % 2 === 1) clips.push('sow-re-mi', 'bankrupt');
  else if (stop >= 2) clips.push('beak-french', 'smacker', 'bowl-movement');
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

/** Everything the rest of this stop can play, including returning guests and their own ammunition. */
export function fightSounds(s: FuryState): FurySfx[] {
  const { route, stop } = s;
  const farm: Clips =
    venueAt(route, stop).level === 1
      ? ['cat-slap', 'porcelain-smile', 'bent-axle', 'milk-twist']
      : [];
  const host = bossAt(route, stop);
  const guest = plusOneAt(route, stop);
  const weapons = SUPERS.slice(0, stop + 1).flatMap(({ id }) => AUTO[id]);
  return [
    ...new Set([
      ...FIGHT,
      ...farm,
      ...specialSounds(s),
      ...weapons,
      ...interval(stop),
      ...headliner(host.actor),
      ...(guest ? headliner(guest.actor) : []),
      ...REWARD,
    ]),
  ];
}
