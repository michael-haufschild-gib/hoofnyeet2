import type { BossBout } from './fight';
import type { Rampart } from './rampart';
import type { Demolition, KickSite } from './demolition';
import type { SuperId } from './auto';
import type { Lob, ThrowArc } from './lob';
import type { TrackId } from '../chart/music';
import type { ActorId } from '../content/roster';
import type { MutatorId } from '../gear/mutators';
import type { Mods } from '../gear/mods';
import type { GadgetId, PerkId } from './perk-ids';
import type { LocalKind, StageAction, StageWind } from './stage';
import type { SpecialBank, SpecialCue } from './special';
import type { FootPress, FootAction, Side } from './footwork';
import type { CommandHit } from './command';
import type { Checkpoint, FuryClock, Rank, Tally } from './career';
import type { RealmId } from '../content/realms';

export type { Side } from './footwork';
export type { SuperId } from './auto';
export type { Checkpoint, Rank, Tally } from './career';

/** Behaviour family of one attacker. The roster decides what it looks like. */
export type EnemyKind =
  | LocalKind
  | 'grunt'
  | 'runner'
  | 'tank'
  | 'flyer'
  | 'dodger'
  | 'bomber'
  | 'thrower'
  | 'shot'
  | 'vip'
  | 'pinata'
  | 'boss';

/** How an attacker closes the distance; see games/fury/src/sim/combat/paths.ts. */
export type Path =
  | { type: 'march' }
  | { type: 'dash' }
  | { type: 'swoop' }
  | Lob
  | { type: 'hold'; d: number }
  | { type: 'lunge'; d: number; span: number }
  | ThrowArc;

/** One scheduled arrival. `at` is the sim time it stands on the strike point. */
export interface Note {
  at: number;
  side: Side;
  kind: EnemyKind;
  actor: ActorId;
  /** Approach speed in units per second. */
  v: number;
  hp: number;
  /** Side changes left for dodgers and piñatas. */
  flips: number;
  /** Shots a thrower lobs before it charges. */
  ammo: number;
  /** Fades out on the way in. Presentation only, but composed with the wave. */
  cloak: boolean;
  /** Tutorial attackers stop on the strike point until they are kicked. */
  wait: boolean;
  /** Drawn scale: giants are above 1 and the tiny ones below. */
  size: number;
  /** Wears a tin hat: machines, blasts and ghosts cannot kill it. A hoof can. */
  hard?: boolean;
  /** Other fighters still clinging to this one. */
  riders?: number;
  /** Shared only by the two marching ends of a tether in this wave. */
  link?: number;
  /** A marked marcher follows the venue's updraft without changing its beat. */
  lift?: true;
  /**
   * Seconds before its beat a hurried runner or flyer enters at SPAWN: less
   * than its approach takes (games/fury/src/sim/combat/paths.ts#leadTime),
   * so it walks in faster before its burst. Absent for everyone else.
   */
  lead?: number;
}

/** A live attacker. `x`, `y` and `d` are refreshed from its path every step. */
export interface Enemy extends Note {
  uid: number;
  born: number;
  /** A short early Rampage rush stays out of the wave and escort schedules. */
  parade?: true;
  path: Path;
  x: number;
  y: number;
  d: number;
  /** The start of the last step. A second impact can replace its path mid-step. */
  previousD?: number;
  /** Slide from an earlier position after a knockback. */
  shove: { from: number; at: number; span?: number } | null;
  /** Thrower: sim time of its next shot. Boss: of its next action. */
  next: number;
  /** Shot: uid of the thrower to return to. */
  owner: number;
  /** A VIP that has walked past the pony unkicked. */
  crossed: boolean;
  maxHp: number;
  /** Boss: actions taken so far, which paces its hops. */
  count: number;
  /** A physical contest can open in place of the usual loaded volley. */
  bout?: BossBout;
  /** A paid escort entering from the mechanism named by owner. */
  job?: 'union' | 'support';
  /** A hit intercepted on the way in, cashed on stage with the opening attack. */
  intercepted?: { damage: number; cause: Cause; grade: Grade; chain: number };
  /** The scuff this helmet has already deflected, keyed by its original expiry. */
  rung?: number;
  /** The first blow has peeled the reinforced brim. */
  dent?: true;
  /** Deadline for the contested return or a committed follow-through on this opening. */
  brimUntil?: number;
  /** Last tick to catch the first set of airborne teeth with its mate. */
  kissBy?: number;
}

/** A kicked body or bomb still travelling through the queue behind it. */
export interface Missile {
  uid: number;
  kind: 'drive' | 'bomb' | 'gas' | 'bale' | 'shadow' | 'wheel';
  /** The chipper must finish its meal and spit the bale over the pony first. */
  rollAt?: number;
  side: Side;
  d: number;
  /** Where a hoof-launched drive starts to curve along the back of the lane. */
  turn?: number;
  /** Farthest travel along the drive, including the turn. */
  end: number;
  /** Attackers it may still knock down. */
  pierce: number;
  /** Kills so far, for the multi-kill callout. */
  chain: number;
  /** Dynamite has a wider blast. A big drive punches through tin. */
  big: boolean;
  /** A rubber-boned drive that has already crossed to the other side. */
  bounced: boolean;
  actor: ActorId;
  /** What its kills count as, when not the usual for its kind. */
  cause?: Cause;
  /** A flying passenger shares its special's list of victims for this payment only. */
  specialAtHit?: number;
}

/** How well a kick was timed. */
export type Grade = 'perfect' | 'good';

/** What killed an attacker. */
export type Cause =
  | 'kick'
  | 'drive'
  | 'blast'
  | 'rampage'
  | 'return'
  | 'perk'
  | 'super'
  | 'special'
  | 'detonation'
  | 'gas'
  | 'gadget'
  | 'trick';

/** A finisher that a run of PERFECT kicks in the right pattern sets off. */
export type TrickId = 'scissor' | 'jackhammer' | 'nado' | 'riverdance';

/** A machine the run carries that fires on its own. */
export interface Gadget {
  id: GadgetId;
  level: number;
  /** Sim time at which it next fires, or is ready again. */
  next: number;
}

/** The cold storage door stays open until the last fish has landed. */
export interface Freezer {
  side: Side;
  d: number;
  land: number;
  until: number;
  ammo: number;
  next: number;
  shot?: { uid: number; at: number };
}

/** Something already falling from the sky, and where it lands. */
export interface Strike {
  at: number;
  side: Side;
  d: number;
  r: number;
  /** The second going-off of an explosion, which does not go off again. */
  echo: boolean;
  /** A helper's explosion must leave the front row alone, even on the echo. */
  cause: 'gadget' | 'blast';
}

/** The power meter and what it has armed or set loose. */
export interface Power extends SpecialBank {
  /** Absolute takeoff step, through the last airborne tick. */
  detonationTick?: number;
  meter: number;
  /** 0..1: style banked towards the next rampage. */
  rage: number;
  /** A banked knockout ignites once. A carried timer resumes silently. */
  opening?: 'earned' | 'remaining';
  /** Sim time until which the rampage lasts. */
  until: number;
  /** A full meter: the next tap fires `weapon` in the tapped direction. */
  armed: boolean;
  weapon: SuperId;
  /** Supers fired in the current world, which rotates the armoury. */
  used: number;
  /** A fired super still clearing its lane; side 0 is both. */
  sweep: { side: Side | 0; until: number; chain: number; rubberHay?: true };
  /** The first passenger in the rolling ball supplies the body for its two halves. */
  passenger?: ActorId;
  /** The armed super is a photocopy, which is not copied again. */
  copy: boolean;
  /** Sim time at which a fired super's copy arms; 0 when none is due. */
  copyAt: number;
  /** Seconds kills have added to the rampage in progress. */
  stretch: number;
}

/** The affected body as it stood at contact, even if gone by the end of the tick. */
type ImpactSite = Pick<Enemy, 'uid' | 'side' | 'x' | 'y'>;

/** Something that happened this step, for the renderer, audio and HUD. */
export type FuryEvent =
  | { type: 'spawn'; uid: number }
  | ({ type: 'kick'; side: Side; grade: Grade | 'whiff' } & KickSite)
  | (ImpactSite & {
      type: 'hit';
      source?: 'special';
      footwork?: CommandHit;
      /** Shot sent straight back to the owner by a clean kick. */
      returned?: number;
      grade: Grade;
      kind: EnemyKind;
    })
  | (ImpactSite & {
      type: 'kill';
      /** Loaded round that blew up in the headliner's face. */
      backfire?: ActorId;
      /** Keep the first rig for the collision, even when both kills share a frame. */
      duel?: { stage: 'rail' | 'clash'; tick: number };
      actor: ActorId;
      kind: EnemyKind;
      cause: Cause;
      grade: Grade;
      chain: number;
      points: number;
    })
  | (ImpactSite & {
      type: 'scatter';
      count: number;
      points: number;
      cause: Cause;
      clean: boolean;
    })
  | (ImpactSite & {
      type: 'stage';
      action: StageAction;
      /** Attacker or missile setting the action off. */
      source: number;
    })
  | { type: 'flip'; uid: number; side: Side; coins?: number }
  | { type: 'blast'; x: number; y: number; r: number }
  | {
      type: 'hurt';
      uid: number;
      actor: ActorId;
      hearts: number;
      side: Side;
      fan?: true;
    }
  | { type: 'block'; uid: number; side: Side }
  | { type: 'bonk'; uid: number; side: Side; guarded?: 'saved' | 'covered' }
  | { type: 'clang'; uid: number; shell?: true; side?: Side }
  | { type: 'vip'; uid: number; outcome: 'spared' | 'kicked'; x: number }
  | { type: 'coins'; n: number; x: number; y: number }
  | {
      type: 'jackpot';
      prize: 'kiss' | 'strike';
      coins: number;
      x: number;
      y: number;
    }
  | { type: 'heal'; hearts: number }
  | { type: 'rampage'; on: boolean }
  | { type: 'rampart'; stage: 'break' | 'spill' }
  | { type: 'armed'; weapon: SuperId }
  | SpecialCue
  | { type: 'detonation'; stage: 'launch' | 'land' }
  | { type: 'super'; weapon: SuperId; side: Side }
  | {
      type: 'gadget';
      id: GadgetId;
      side: Side;
      x: number;
      delay: number;
      target?: number;
      /** Opposite-lane landings packed into this fridge in launch order. */
      frogs?: number[];
    }
  | { type: 'trick'; id: TrickId; side: Side }
  | {
      type: 'rank';
      grade: Rank;
      coins: number;
      points?: number;
      hat: number | null;
    }
  | { type: 'combo'; n: number }
  | { type: 'broken'; n: number }
  | { type: 'shot'; uid: number; owner: number }
  | { type: 'windup'; uid: number; at: number }
  | { type: 'demolition-timeout' }
  | { type: 'phase'; phase: Phase }
  | { type: 'perk'; perk: PerkId }
  /** The player asked for another draw of perks; `paid` is false when the run could not afford it. */
  | { type: 'reroll'; paid: boolean }
  /** A held perk has just done its thing. */
  | { type: 'proc'; perk: PerkId }
  | { type: 'revive' }
  | { type: 'beans' }
  | { type: 'bees'; uid: number; side: Side }
  | { type: 'piano'; side: Side }
  | { type: 'launch'; uid: number; kind: Missile['kind']; side: Side }
  | (ImpactSite & { type: 'bowled'; source: number; chain: number })
  | { type: 'music'; track: TrackId | null; rate: number; zero: number }
  | { type: 'wave'; wave: number; boss: boolean }
  | { type: 'dead'; actor: ActorId };

/** Where the run is in its world. */
export type Phase =
  | 'intro'
  | 'wave'
  | 'lull'
  | 'boss'
  | 'clear'
  | 'pick'
  | 'travel'
  | 'demolition'
  | 'dead';

/** Musical grid the wave composer aligns arrivals to. */
export interface Grid {
  /** Seconds per beat. */
  beat: number;
  /** Sim time of one beat; every other beat is a whole multiple away. */
  zero: number;
}

/** A delayed kick can only spend the AUTO weapon seen on its original press. */
export interface WaitingKick {
  until: number;
  bided: boolean;
  free?: true;
  weapon?: SuperId;
}

/** The pony's own state. */
export interface Pony {
  /** Hits it can still take. Never shown as a number: the screen reddens. */
  hearts: number;
  maxHearts: number;
  /** Sim time at which it next shakes off one hit. */
  mendAt: number;
  /** The latest pressed lane. Releasing an older kick must not turn the pony back. */
  aim: Side;
  /** Sim seconds of that press, including a swing still gathering. */
  aimedAt: number;
  /**
   * Per leg, the sim time until which it cannot kick. The legs are
   * independent, so alternating taps never wait for each other.
   */
  locks: Record<Side, number>;
  /** Whiffs in a row, for what the crowd calls them. */
  whiffs: number;
  /** Sim time until which hits bounce off. */
  invuln: number;
  /** Per leg, a tap waiting for that leg's lockout to end. */
  queued: Record<Side, WaitingKick | null>;
  /** Recent real presses in this wave, independent of the Perfect tape. */
  flurry?: { tick: number; side: Side }[];
  /**
   * Per side, the sim time until which a swing at nothing is forgiven,
   * because something else has just dealt with what it was aimed at.
   */
  excused: Record<Side, number>;
  /** Only a fresh miss on the kicking side costs the extra carry through armor. */
  scuffedUntil?: Partial<Record<Side, number>>;
  /** Sim time of the last kick and how it was graded, for the pose. */
  lastKick: { at: number; side: Side; grade: Grade | 'whiff'; y: number };
  /** Last connected swing. A miss or an automatic shot can replace lastKick. */
  connectedTick?: number;
  helmet: boolean;
  defib: boolean;
  beansAt: number;
  /** The first tick that can pay the next insurance claim on either side. */
  claimTick?: number;
  blackholeUsed: boolean;
}

/** The whole simulation. Advance it with stepFury in games/fury/src/sim/sim.ts. */
export interface FuryState {
  seed: number;
  step: number;
  /**
   * Origin of level-relative draws. Again shifts it past the penalty so a
   * resumed level and its retry draw what the continuous run drew.
   */
  levelStep: number;
  /** A settled prop or death has already handed the final time to the checkpoint. */
  watch: { live: FuryClock } | { prior: Pick<Checkpoint, 'clock' | 'pending'> };
  /** Local first wave tick through the GO call. A checkpoint banks only the part still due. */
  goTick?: number;
  time: number;
  phase: Phase;
  demolition?: Demolition;
  /** Sim time at which the current phase began. */
  since: number;
  route: RealmId[];
  /** Index into `route`; wraps for a second lap. */
  stop: number;
  wave: number;
  grid: Grid;
  chart: Note[];
  /** Earned quarter beats available to close safe gaps in the current wave. */
  rushQuarters?: number;
  enemies: Enemy[];
  missiles: Missile[];
  wind?: Partial<Record<Side, StageWind>>;
  rampart?: Rampart;
  duel?: 'opening' | 'reload' | 'charging';
  pony: Pony;
  tally: Tally;
  meter: Power;
  perks: PerkId[];
  gadgets: Gadget[];
  /** A planted kick directs the machines down that lane for one beat. */
  orders?: { side: Side; until: number };
  /** Next time any offensive machine may take the stage, including after a trick. */
  crewAt?: number;
  freezer?: Freezer;
  strikes: Strike[];
  /** Ways the current world has got worse. */
  muts: MutatorId[];
  checkpoint: Checkpoint;
  /** Who landed the hit that killed the pony, for the autopsy. */
  killer: ActorId | null;
  /** Sides of the unbroken run of PERFECT kicks, oldest first. */
  tape: Side[];
  /** The last physical presses, independent of connected kicks and queued retries. */
  footwork?: FootPress[];
  offer: PerkId[];
  /** Ids of everything on the rap sheet, from this run or an earlier one. */
  feats: string[];
  /** The ones earned since the level began. */
  news: string[];
  /** Total whiffs before judging began in a lesson, or practice while the lanes are out of reach. */
  judgedFrom?: 'practice' | number;
  /** What the judges made of the level just cleared. */
  rank: Rank | null;
  /** Rerolls bought at the pick in progress; each costs double the last. */
  rerolls: number;
  mods: Mods;
  events: FuryEvent[];
  uid: number;
  /** Taps the controller has delivered but the simulation has not judged yet. */
  inbox: (Side | Exclude<FootAction, 'L' | 'R'>)[];
  /** A first tour waits for kicks. Old replays may show hints over the ordinary chart. */
  tutorial: boolean | 'hints';
}
