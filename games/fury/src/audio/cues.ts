import type { AheadCue, CueTable } from '../../../../packages/audio/src/index';
import type { DeepReadonly } from '../../../../packages/core/src/index';
import type { PonyCue } from '../rigs/pony-keys';
import { isSprung } from '../sim/content/venues';
import type { StageAction } from '../sim/types/stage';
import { strikeBeat } from '../sim/combat/kick';
import type { SpecialId } from '../sim/types/special';
import type {
  Enemy,
  EnemyKind,
  FuryEvent,
  FuryState,
} from '../sim/types/types';
import { type BossActor, hasAct } from '../sim/content/bosses';
import { fieldSound, sfx, type FurySfx, type EffectMix } from './sfx';
import { BOSS_TOSS, ENTRANCE_SOUNDS, OVERTURE_CUES, cueGo } from './entrances';
import { SIDESHOW_CUES } from './sideshow';

/** Every big hit dips the music as deep and as long as the others. */
const BIG = 'big';

/** A kill's pitch, a little different every time. */
const KILL_PITCH = [0.85, 1.25] as const;

// A pack landing together has one attack. Retrigger on the next impact,
// fading only the oldest tail so a fresh kick still fits on the effects bus.
const IMPACT: EffectMix = { max: 2, gapMs: 34 };
const RATTLE: EffectMix = { max: 1, gapMs: 42 };

/** What the views sound: each cue a sound at its level, pitch and rank, and the buzz some carry. */
const NAMED = {
  ...OVERTURE_CUES,
  ...SIDESHOW_CUES,
  whiff: sfx('plush-swing', 0.27, [1.18, 1.32], 0, RATTLE),
  'kick-good': sfx('kick', 0.7, [0.87, 0.97], 3, { hapticMs: 8, max: 2 }),
  parry: sfx('tooth-plink', 0.42, [1.48, 1.62], 2, { hapticMs: 8, max: 2 }),
  'kick-perfect': sfx('kick', 1, [1.06, 1.18], 3, { hapticMs: 14, max: 2 }),
  'kill-tank': sfx('metalcrash', 0.7, KILL_PITCH, 1, RATTLE),
  'kill-shot': sfx('rebound', 0.7, KILL_PITCH, 1, IMPACT),
  'kill-bouquet': sfx('bouquet-chomp', 0.95, KILL_PITCH, 1, IMPACT),
  'kill-pinata': sfx('bankrupt', 0.9, [0.9, 1.16], 2, { max: 2 }),
  'kill-splat': sfx('splat', 0.72, KILL_PITCH, 1, RATTLE),
  'kill-squish': sfx('squish', 0.54, KILL_PITCH, 1, RATTLE),
  'kill-rupture': sfx('blood-bag', 0.95, KILL_PITCH, 2, IMPACT),
  'kill-bleat': sfx('sheep', 0.34, [0.9, 1.4], 0, RATTLE),
  'bowl-low': sfx('sheep', 0.24, 0.9, 0, RATTLE),
  'bowl-mid': sfx('sheep', 0.28, 1.2, 0, RATTLE),
  'bowl-high': sfx('sheep', 0.33, 1.6, 0, RATTLE),
  'boss-boom': sfx('explosion', 1, 0.8, 3, {
    duck: BIG,
    hapticMs: [40, 30, 40, 30, 160],
  }),
  'boss-cheer': sfx('crowd', 0.46, 1, 3),
  'boss-roll': sfx('fury-rush', 0.76, 1, 2, { max: 1 }),
  'boss-wind': sfx('fury-scrunch', 0.72, 0.83, 3, { max: 1 }),
  'boss-crack': sfx('fury-clincher', 1, 1, 3, { max: 1, hapticMs: 42 }),
  'boss-slam': sfx('fury-stampede', 1, 0.84, 3, { max: 1 }),
  'last-bell': sfx('fury-bell', 0.94, 1.12, 3, { max: 1 }),
  'nova-boom': sfx('nuclear', 0.28, 1.15, 3, { max: 1 }),
  'nova-glass': sfx('glassbreak', 0.65, 0.8, 3),
  splinter: sfx('woodbreak', 0.7, [0.9, 1.3], 1, RATTLE),
  // Blasts chain for seconds at a time. Keep one rolling tail under the hoof.
  blast: sfx('explosion', 0.53, [1.03, 1.24], 1, { max: 1, gapMs: 105 }),
  hurt: sfx('boneclatter', 1, 1, 3, { duck: BIG, hapticMs: [70, 40, 90] }),
  'hurt-bleat': sfx('sheep', 0.8, 0.7, 3),
  smack: sfx('splat', 0.9, [0.7, 0.9], 2, IMPACT),
  spared: sfx('ring', 0.8, 1.2),
  'scold-laugh': sfx('laugh', 0.9, 1, 2),
  'scold-glass': sfx('glassbreak', 0.7),
  'coins-few': sfx('coin', 0.5, 1.1, 0, RATTLE),
  'coins-some': sfx('coin', 0.5, 1.3, 0, RATTLE),
  'coins-many': sfx('coin', 0.5, 1.55, 0, RATTLE),
  clang: sfx('rebound', 0.45, 1.6, 0),
  'reroll-paid': sfx('coin', 0.8, 0.8, 2),
  'reroll-broke': sfx('rebound', 0.8, 1.4, 2),
  'new-hat': sfx('upgrade', 0.9, 0.75, 2),
  'rampage-ignite': sfx('gore-ignite', 1, 1, 3),
  'rampage-fanfare': sfx('fanfare', 0.6, 1.25, 3),
  clear: { sound: 'win', bus: 'music', priority: 3, max: 1 },
  travel: sfx('wind', 0.8, 1, 2),
  'super-wood': sfx('woodbreak', 0.72, 0.8, 2, {
    hapticMs: [30, 20, 30, 20, 220],
  }),
  'both-barrels': sfx('upgrade', 0.76, 1.45, 3),
  'jackhammer-gallop': sfx('gallop', 0.83, 1.6, 2, { max: 1 }),
  'jackhammer-wood': sfx('woodbreak', 0.72, 0.8, 2, RATTLE),
  'scissor-shave': sfx('shave', 0.67, 1.3, 2, { max: 1 }),
  'scissor-rip': sfx('receipt-rip', 0.73, 0.9, 2, RATTLE),
  'nado-wind': sfx('wind', 0.79, 1.7, 2, { max: 1 }),
  'nado-suck': sfx('vacuum-pack', 0.8, 1.2, 2),
  'riverdance-gallop': sfx('gallop', 1, 2, 3, { duck: BIG }),
  'riverdance-applause': sfx('organ-applause', 1, 1, 3),
  'loot-coin': sfx('coin', 0.9, 0.845, 2),
  judges: sfx('stamp', 0.8, 1.1, 2),
  gavel: sfx('court-clobber', 0.92, 1, 3),
  flush: sfx('court-flush', 0.81, 1, 2),
  applause: sfx('cat-slap', 1, 1, 3),
  veneers: sfx('porcelain-smile', 1, 1, 2),
  axle: sfx('bent-axle', 0.8, 1, 2),
  yanked: sfx('milk-twist', 0.75, 1, 1),
  kittens: sfx('beat-box', 0.72, 1, 2),
  huss: sfx('little-dribblers', 0.78, 1, 2, RATTLE),
  backboard: sfx('money-shot', 0.96, 1, 2),
  beaks: sfx('beak-french', 0.78, 1, 2),
  'proc-flush': sfx('water', 0.7),
  'proc-ghostly': sfx('ghost', 0.7, 1.2),
  'proc-lifering': sfx('goose', 0.7, 1.3),
  'proc-spikes': sfx('metalcrash', 0.7, 1.2),
  'proc-valve': sfx('gas-spring', 0.7),
  'proc-salvage': sfx('insurance', 0.7, 1.2),
  'proc-vows': sfx('organ-windup', 0.7, 1.2),
  'proc-carbon': sfx('receipt-rip', 0.7),
  'proc-auditor': sfx('stamp', 0.7, 0.9),
  'proc-wig': sfx('barbershop', 0.7, 1.2),
  mend: sfx('tissue-stretch', 0.5, 1.3, 0),
  wiper: sfx('wringer', 0.45, 1.5, 0),
  ticket: sfx('receipt-rip', 0.4, 1.1, 0),
  'beans-squish': sfx('squish', 1, [0.5, 0.65], 2, IMPACT),
  'beans-gas': sfx('gas-spring', 0.7),
  'sheep-bleat': sfx('sheep', 0.9, [1.2, 1.5], 2),
  'sheep-pop': sfx('explosion', 0.4, 1.7),
  'glove-boing': sfx('boing', 0.8, 1.3),
  'glove-punch': sfx('kick', 0.8, 0.8),
  zap: sfx('retina-zap', 0.7, [1.1, 1.5]),
  goose: sfx('goose', 1, 1, 3),
  'goose-honk': sfx('honk', 0.7, 1.3, 2),
  'fridge-fall': sfx('wind', 0.5, 2),
  'fridge-land': sfx('metalcrash', 0.9, 0.7, 2),
  frog: sfx('squish', 0.7, [1.3, 1.7]),
  'sun-ignite': sfx('gore-ignite', 1, 0.8, 3),
  'sun-nuke': sfx('nuclear', 0.31, 1.5, 2, { max: 1 }),
  'sun-bone': sfx('bone-pop', 0.8, [0.8, 1.3]),
  'vortex-open': sfx('blackhole', 1, 1, 3, { duck: BIG }),
  'vortex-suck': sfx('vacuum-pack', 0.7, 1.2),
  'vortex-belch': sfx('monster-belch', 1, 0.9, 3),
  'jaws-windup': sfx('organ-windup', 0.8, 1.3, 2),
  'jaws-chomp': sfx('teethchomp', 1, [0.8, 1.1], 3),
  'jaws-plink': sfx('tooth-plink', 0.7, [0.8, 1.4]),
  'jaws-belch': sfx('monster-belch', 0.9, 1.2, 2),
  'rain-wind': sfx('wind', 0.9, 1.2, 2),
  'rain-diva': sfx('contralto', 0.6),
  'rain-piano': sfx('piano', 0.9, [0.7, 1.4], 2, IMPACT),
  'rain-wood': sfx('woodbreak', 0.6, [0.8, 1.2], 1, RATTLE),
  'boot-wind': sfx('wind', 0.8, 0.7, 2),
  'boot-slam': sfx('kick', 1, 0.45, 3),
  'boot-boom': sfx('explosion', 0.55, 1.5, 2),
  'boot-squish': sfx('squish', 0.9, [0.6, 0.9], 2, IMPACT),
  nuke: sfx('nuclear', 0.45, 1.15, 3, { max: 1 }),
  'nuke-boom': sfx('explosion', 0.72, 0.74, 3, { duck: BIG }),
  'laser-windup': sfx('organ-windup', 0.8, 1.6, 2),
  'laser-burn': sfx('retina-zap', 0.8, [0.8, 1.3], 2, IMPACT),
  'laser-fire': sfx('retina-zap', 1, 0.6, 3),
  'laser-purr': sfx('lovelight', 0.7, 1.4, 2),
  ufo: sfx('ufo', 1, 1, 3),
  'ufo-suck': sfx('vacuum-pack', 0.7, [1.2, 1.5]),
  'ufo-sneeze': sfx('ufo-sneeze', 1, 1, 3),
  'ufo-squish': sfx('squish', 0.7, [0.9, 1.4], 1, RATTLE),
  chipper: sfx('baler', 1, 1, 3),
  'chipper-land': sfx('metalcrash', 0.9, 0.8, 3),
  'chipper-wet': sfx('wet-baler', 0.9, [0.8, 1.3], 2, IMPACT),
  'chipper-squish': sfx('squish', 0.9, [0.8, 1.3], 2, IMPACT),
  'death-boom': sfx('explosion', 1, 0.7, 3),
  'encore-diva': sfx('wobble', 1, 1, 3),
  'encore-glass': sfx('glassbreak', 0.8, 0.9, 2),
  baled: sfx('baler', 1, 1.2, 3),
  'baled-wet': sfx('wet-baler', 0.9, 1, 2),
  buried: sfx('metalcrash', 1, 0.7, 3),
  'buried-encore': sfx('haunted-encore', 0.9, 1, 2),
  xray: sfx('rib-xylophone', 1, 1, 3),
  'xray-bones': sfx('boneclatter', 0.9, 0.8, 2),
  reaped: sfx('soul-reject', 1, 1, 3),
  'reaped-shave': sfx('shave', 0.8, 0.7, 2),
  death: sfx('lose', 0.9, 1, 3, { hapticMs: [120, 60, 320] }),
  'pony-footfall': sfx('gumboot', 0.3, [0.75, 0.95], 0, { gapMs: 40 }),
  'pony-stumble': sfx('stamp', 0.45, 1.3, 0),
  'pony-paw': sfx('gumboot', 0.35, [0.6, 0.7], 0),
  'pony-rear': sfx('jump', 0.6, 0.9),
  'pony-stomp': sfx('stamp', 0.8, 0.8),
  'seat-impact': sfx('throne-crack', 1, 0.93, 3, { hapticMs: 48 }),
  'shell-crack': sfx('omelette', 0.88, 0.86, 2),
  'peck-it': sfx('peck-it', 0.88, 1.16, 2),
  forecast: sfx('forecast', 0.86, 1, 3),
  'world-cracks': sfx('world-cracks', 1, 0.91, 3),
  shellshock: sfx('shellshock', 0.75, 1.05, 2),
  'ban-hammer': sfx('ban-hammer', 0.9, KILL_PITCH, 1, RATTLE),
  'dead-air': sfx('dead-air', 0.64, KILL_PITCH, 1, RATTLE),
  'pink-slip': sfx('pink-slip', 0.8, KILL_PITCH, 1, RATTLE),
  thaw: sfx('thaw', 0.86, KILL_PITCH, 1, RATTLE),
  'air-raid': sfx('chilli-bombs', 0.8, 1, 3, IMPACT),
  'bench-slam': sfx('courthouse', 0.93, [0.8, 1.15], 3, IMPACT),
  'milk-jet': sfx('water', 0.64, 1.38, 2),
  'train-wreck': sfx('metalcrash', 0.95, 0.84, 3, IMPACT),
  'bowel-solo': sfx('bowel-solo', 0.79, 1.3, 2),
  'stool-dragon': sfx('stool-dragon', 1, 1.13, 3),
  'last-laugh': sfx('last-laugh', 0.88, 1, 3, {
    duck: BIG,
    hapticMs: [52, 34, 88],
  }),
  'pony-pant': sfx('plush-swing', 0.22, 0.7, 0),
  'pony-stamp': sfx('stamp', 0.6, 1.1),
  'pony-snort': sfx('honk', 0.35, 0.55, 0),
  arrival: sfx('gumboot', 0.3, [0.95, 1.05], 0, { gapMs: 30 }),
} as const;

/** A cue a view plays by name (FuryCues.play). */
export type FuryCue = keyof typeof NAMED;

/** The cue each of the pony's move events sounds. */
const PONY_CUES: Readonly<Record<PonyCue, FuryCue>> = {
  footfall: 'pony-footfall',
  stumble: 'pony-stumble',
  paw: 'pony-paw',
  rear: 'pony-rear',
  stomp: 'pony-stomp',
  pant: 'pony-pant',
  stamp: 'pony-stamp',
  snort: 'pony-snort',
};

function isPonyCue(name: string): name is PonyCue {
  return Object.hasOwn(PONY_CUES, name);
}

/** The cue a rig event of the pony's moves sounds; null for an event that makes no sound. */
export function ponyCue(name: string): FuryCue | null {
  return isPonyCue(name) ? PONY_CUES[name] : null;
}

type CueSheet = readonly (readonly [at: number, cue: FuryCue])[];
const SCORE: Readonly<Record<BossActor, CueSheet>> = ENTRANCE_SOUNDS;

/** Plan what the weapon does during its first three beats. An interrupted act stops sounding. */
function scoreEntrance(
  due: AheadCue<FuryCue>[],
  e: DeepReadonly<Enemy>,
  from: number,
  to: number,
  guest: boolean,
) {
  const path = e.path;
  if (path.type !== 'arc' || e.count !== 0 || !hasAct(e.actor)) return;
  const sheet = SCORE[e.actor];
  for (const [portion, cue] of sheet) {
    // The opening arcs overlap. Keep the guest's windup and leave the impact to the host.
    if (guest && portion >= 0.39) break;
    const atS = path.at + path.span * portion;
    if (atS > from && atS <= to)
      due.push({ cue, atS, key: `entrance:${e.uid}:${portion}` });
  }
}

/** Attackers whose arrival on the strike point ticks on the beat: the chart's own, not shots, VIPs or bosses. */
const ARRIVING: ReadonlySet<EnemyKind> = new Set<EnemyKind>([
  'grunt',
  'runner',
  'tank',
  'flyer',
  'dodger',
  'bomber',
  'thrower',
  'pinata',
  'spring',
  'tandem',
  'bearer',
  'bellows',
]);

/**
 * The arrivals due after `fromS` up to `toS`: a tick on the beat as each
 * attacker of the chart reaches the strike point. Keyed by the attacker and
 * its arrival, so a kill or a knockback stops a tick not yet heard.
 */
function arrivals(
  s: DeepReadonly<FuryState>,
  fromS: number,
  toS: number,
): readonly AheadCue<FuryCue>[] {
  const due: AheadCue<FuryCue>[] = [];
  // The host keeps ticking the death scene after cancelling the last live plan.
  if (s.phase === 'dead') return due;
  if (s.goTick !== undefined) due.push(...cueGo(s.goTick, fromS, toS));
  let lead = true;
  for (const e of s.enemies) {
    if (e.kind === 'boss') {
      scoreEntrance(due, e, fromS, toS, !lead);
      lead = false;
    }
    if (!ARRIVING.has(e.kind)) continue;
    const atS = strikeBeat(s, e);
    if (atS !== null && atS > fromS && atS <= toS)
      due.push({
        cue: 'arrival',
        atS,
        key: `arrival:${e.uid}:${Math.round(atS * 1000)}`,
      });
  }
  return due;
}

const CONTACT_SOUNDS: Record<StageAction, FurySfx> = {
  spring: 'snaps',
  pop: 'bone-pop',
  carry: 'woodbreak',
  gust: 'air-biscuit',
  shove: 'air-biscuit',
  press: 'overbite',
  yank: 'pull-out',
  lift: 'up-yours',
};

/** The same recorded attack is prepared for the button and played on the firing tick. */
export const SPECIAL_RECORDING: Readonly<Record<SpecialId, FurySfx>> = {
  quake: 'assquake',
  dung: 'dung-fu',
  copter: 'meat-spin',
  trojan: 'horse-in-a-horse',
  napalm: 'duck-pilot',
  bovine: 'cowchoir',
  runaway: 'locomotive',
  gavel: 'courthouse',
  cluck: 'fowl-rage',
  orbital: 'dish-dial',
};

/**
 * Fury's sounds as the host plays them: one rule for each sim event whose
 * sound the event alone decides, the views' named cues, and the arrivals
 * planned ahead so they land on the beat.
 */
export const FURY_CUES: CueTable<FuryState, FuryEvent, FurySfx, FuryCue> = {
  on: {
    flip: fieldSound(
      (ev, s) => {
        if (ev.coins === undefined) return 'boing';
        const prize = s.enemies.find((e) => e.uid === ev.uid);
        return prize && isSprung(prize.actor) ? null : 'sow-re-mi';
      },
      0.72,
      [0.94, 1.27],
      1,
      { max: 3, gapMs: 32 },
    ),
    stage: fieldSound(
      (ev) => CONTACT_SOUNDS[ev.action],
      0.73,
      [0.88, 1.07],
      2,
      { max: 2, gapMs: 70 },
    ),
    jackpot: fieldSound(
      (ev) => (ev.prize === 'kiss' ? 'smacker' : 'bowl-movement'),
      1,
      1,
      3,
      { duck: 'hit' },
    ),
    block: fieldSound('rebound', 0.9, 0.8, 2),
    bonk: fieldSound('rebound', 0.4, 1.3, 0),
    shot: BOSS_TOSS,
    // Two bosses can wind up on the same tick. Keep the next 120 Hz tick distinct.
    windup: fieldSound('warning', 0.48, 1.2, 2, { max: 1, gapMs: 8 }),
    armed: fieldSound('ring', 0.52, 0.9, 2, { max: 1 }),
    detonation: fieldSound(
      (ev) => (ev.stage === 'launch' ? 'drop-whistle' : 'atomic-arse'),
      1,
      1,
      3,
    ),
    special: fieldSound(
      (ev, s) => {
        if (ev.stage === 'fire')
          return ev.footwork ? null : SPECIAL_RECORDING[ev.id];
        return s.phase === 'dead' || s.meter.special ? null : 'saddle-up';
      },
      0.85,
      1,
      3,
      { max: 1 },
    ),
    beans: fieldSound('squish', 1, 0.55, 2),
    piano: fieldSound('piano', 1, 1, 3, IMPACT),
    revive: fieldSound('nuclear', 0.38, 1.6, 3),
    combo: fieldSound('crowd', 0.33, 1.1, 1, { max: 1, gapMs: 650 }),
    heal: fieldSound('ring', 0.26, 1.5, 0, RATTLE),
    perk: sfx('equip', 0.9, 1, 2),
  },
  named: NAMED,
  ahead: arrivals,
};
