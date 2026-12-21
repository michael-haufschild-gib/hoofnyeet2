import { Container, type Texture } from 'pixi.js';
import {
  type CapsPort,
  createScope,
  ease,
} from '../../../../../packages/core/src/index';
import {
  channelAt,
  createPose,
  IDENTITY_AFFINE,
  playClip,
  sample,
  slotAt,
  solveWorld,
  solveSocket,
  type Track,
} from '../../../../../packages/rig/src/index';
import { RigView } from '../../../../../packages/rig-pixi/src/index';
import { isBank } from '../../sim/content/roster';
import { BANK_FLIPS, SPAWN, STRIKE } from '../../sim/tuning';
import { DRUMMER, LID_STRIKE } from '../../rigs/players/supper';
import { HOTTAKES } from '../../rigs/soapbox/hottakes';
import type { Enemy } from '../../sim/types/types';
import type { HatSpot } from '../gear/tinhats';
import type { FuryArt } from '../art';
import { wardrobe } from './pages';
import { booking, type PlayerRole } from './roles';

const INHALE = 0.55;

// The gesture must leave both the flank and the firing arm planted.
const GESTURES: Readonly<Partial<Record<PlayerRole, string>>> = {
  sheep: 'face',
  hindMan: 'swing',
  foreMan: 'actor',
  rooster: 'toque',
  magicRabbit: 'whiskers',
  cheddar: 'moon',
  guinea: 'panic',
};

// The tutorial keeps moving the strike time forward as the sheep wait.
// Count from entry so each gets to ask the other one first.
function exchange(e: Enemy, d: number, time: number) {
  if (d > STRIKE || e.path.type !== 'march') return 0;
  const age = time - e.born - (SPAWN - STRIKE) / e.v;
  const t = Math.max(0, age - (e.side === 1 ? 0.53 : 0)) % 1.86;
  const dip = ease.smoothstep((t - 0.32) / 0.21);
  return (
    -0.37 * (ease.smoothstep(t / 0.19) - dip) +
    0.12 * (dip - ease.smoothstep((t - 0.53) / 0.16))
  );
}

function picture(pieces: readonly Texture[], name: string) {
  const cell = pieces[Number(name)];
  if (!cell) throw new RangeError('Missing costume cell ' + name);
  return cell;
}

/**
 * A single actor. The walk, look and reaction all keep their own time.
 * Pose coordinates are in hundredths of its standing height, before facing
 * and flight. There is no pose advance to catch up after a missed frame.
 */
export class Player {
  readonly view = new Container();
  private readonly puppet: RigView;
  private readonly role;
  readonly pose;
  readonly facing;
  /** A one-cell likeness for moves that cannot carry the full costume. */
  readonly souvenir?: Texture;
  private readonly tracks: Track[] = [];
  private readonly run = playClip(this.tracks, 0, 'run', { loop: true });
  private readonly near = playClip(this.tracks, 1, 'near');
  private readonly reaction;
  private glance: number;
  private readonly socket = new Float64Array(6);
  readonly contact = { x: 0, y: 0 };
  readonly muzzle = { x: 0, y: 0 };

  constructor(actor: PlayerRole, art: FuryArt) {
    const parts = wardrobe(art, actor);
    if (actor === 'smog' || actor === 'broccoli' || actor === 'hogball')
      this.souvenir = parts[1];
    this.role = booking(actor);
    const { rig, skin, plan } = this.role;
    this.view.label = actor;
    this.pose = createPose(rig);
    const joint = GESTURES[actor];
    this.glance = joint ? channelAt(rig, joint, 'rotate') : -1;
    this.facing = plan.facing;
    this.reaction = plan.reaction ? playClip(this.tracks, 2, 'reaction') : null;
    this.near.additive = true;
    if (this.reaction) this.reaction.additive = true;
    if (this.reaction && plan === DRUMMER) this.reaction.alpha = 0;
    const scope = createScope('fighter');
    this.puppet = new RigView(rig, (frame) => picture(parts, frame), scope);
    this.puppet.skin(skin);
    this.view.addChild(this.puppet.view);
    this.view.once('destroyed', () => scope.dispose());
  }

  /** On entry with reduced motion, leave the mic in hand, the clerk upright and the paperwork in the printer. */
  setMotion(motion: CapsPort['motion']) {
    if (motion !== 'reduced') return;
    this.glance = -1;
    const { plan } = this.role;
    if (plan === HOTTAKES.moderator) this.near.alpha = 0.45;
    else if (plan === HOTTAKES.podfather || plan === HOTTAKES.downsizer) {
      if (this.reaction) this.reaction.alpha = 0;
    } else return;
    this.run.alpha = 0.42;
  }

  /** Feet turn over with actual ground speed. Windsocks still flutter at a standstill. @hot */
  update(e: Enemy, d: number, time: number, charge = 0, look = 0) {
    const cycle = this.role.plan.cycle;
    const phase =
      'stride' in cycle
        ? (700 - d) / cycle.stride
        : (time - e.born) / cycle.period;
    this.run.time = phase + e.uid * 0.371;
    this.near.time = ease.smoothstep((340 - d) / 265);
    if (this.reaction) {
      if (isBank(e.actor))
        this.reaction.time = (BANK_FLIPS - e.flips) / BANK_FLIPS;
      else if (e.kind === 'bellows')
        this.reaction.time = INHALE * ease.smoothstep((395 - d) / 245);
      else this.reaction.time = charge;
    }
    this.solve(e.wait ? exchange(e, d, time) : look);
  }

  /** Blow out the last breath while the shoe squeezes the moving part. @hot */
  exhale(t: number) {
    if (!this.reaction) return;
    this.reaction.time = INHALE + 0.3 * ease.outCubic(t * 2.5) + 0.15 * t;
    this.solve();
  }

  /** The bowler has lost its footing. The ball, flame and tongue still turn independently. @hot */
  roll(d: number) {
    this.run.time = d / 236;
    this.near.time = 1;
    this.solve();
  }

  /** Keep the wings, jaws and wind-up key going after a launch. @hot */
  flail(phase: number) {
    this.run.time = phase;
    this.near.time = 1;
    this.solve();
  }

  /** A dropped bank panics on its current foot. A cracked one stays cracked. @hot */
  scramble(phase = this.run.time) {
    this.run.time = phase;
    this.near.time = 1;
    if (this.reaction) this.reaction.time = Math.max(0.2, this.reaction.time);
    this.solve(0, 'scramble');
    return phase % 1;
  }

  /** Count only forward crossings of the painted lid, independent of display frequency. */
  get drumStroke() {
    return Math.floor(this.run.time - LID_STRIKE);
  }

  /** On the line drive, fold the four running limbs onto one sliding spike. @hot */
  tumble(age: number, drive: boolean) {
    if (!drive || this.role.plan !== DRUMMER || !this.reaction)
      return this.flail(0.2 + age * (3.1 - 2.64 * age));
    const t = ease.linear(age / 0.119);
    this.run.alpha = this.near.alpha = 1 - ease.smoothstep(t * 3);
    this.reaction.alpha = 1;
    this.reaction.time = t;
    this.solve();
  }

  /** A helmet rides the live joint even on a passenger one rig deeper. */
  seatHelmet(layer: Container, spot: HatSpot) {
    const { plan, rig } = this.role;
    if (!plan.crown) return false;
    solveSocket(rig, this.pose, 'crown', this.socket);
    spot.x = this.socket[4] ?? 0;
    spot.y = this.socket[5] ?? 0;
    // A loose helmet rocks less than the part underneath it.
    spot.lean += 0.4 * spot.side * (this.socket[1] ?? 0);
    layer.toLocal(spot, this.view, spot);
    return true;
  }

  // Add to the sampled track, never to the last draw of a held pose.
  private gesture(turn: number) {
    if (this.glance < 0) return;
    const { local } = this.pose;
    local[this.glance] = (local[this.glance] ?? 0) + this.facing * turn;
  }

  private solve(look = 0, exit?: 'scramble') {
    const { rig, plan } = this.role;
    if (
      this.reaction &&
      (plan === HOTTAKES.podfather || plan === HOTTAKES.downsizer)
    )
      this.reaction.time = this.near.time;
    sample(rig, this.tracks, 0, this.pose);
    if (look) this.gesture(look);
    // Only a catch pays. Keep the loose coin tucked away even on a chipped bank.
    if (exit === 'scramble') this.pose.attachment[slotAt(rig, 'change')] = -1;
    solveWorld(rig, this.pose, IDENTITY_AFFINE);
    solveSocket(rig, this.pose, 'flank', this.socket);
    this.contact.x = this.socket[4] ?? 0;
    this.contact.y = this.socket[5] ?? 0;
    if (this.role.plan.muzzle) {
      solveSocket(rig, this.pose, 'muzzle', this.socket);
      this.muzzle.x = this.socket[4] ?? 0;
      this.muzzle.y = this.socket[5] ?? 0;
    }
    this.puppet.apply(this.pose);
  }
}
