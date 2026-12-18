import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../packages/core/src/index';
import {
  type EnemyPlacement,
  LUNGE_TIME,
  sampleEnemy,
} from '../sim/combat/paths';
import { SUN_LAP } from './arena/doom';
import { plusOneAt } from '../sim/content/realms';
import { actorDef, type ActorDef, type ActorId } from '../sim/content/roster';
import type { Enemy, FuryState, Side } from '../sim/types/types';
import type { FuryArt } from './art';
import { TinHats } from './gear/tinhats';
import { Torches } from './gear/torches';
import { alleyDepth, alleyRise, alleyScale } from './players/alley';
import { wardrobe } from './players/pages';
import { Player } from './players/player';
import { Tethers } from './players/tethers';
import { PERFORMERS } from './players/roles';
import { SunDisc } from './shaders/sun';

interface Member {
  sprite: Container;
  player: Sprite | Player;
  actor: ActorId;
  shadow: Graphics;
  def: ActorDef;
  /** Lane offset towards the camera, so a crowd does not stack on one line. */
  lane: number;
  /** Seconds of white flash left after taking a hit. */
  flash: number;
  /** A boss that has already been yeeted once and looks it. */
  undead: boolean;
  x: number;
  y: number;
}

/** What is left of an attacker's sprite when the director takes it away. */
export interface Remains {
  texture: Texture;
  x: number;
  y: number;
  width: number;
  height: number;
  flip: number;
  blood: number;
}

/** Vertical lift and tilt a gait adds on top of where the attacker stands (`at`). */
function gaitPose(def: ActorDef, e: Enemy, at: EnemyPlacement, time: number) {
  const stride = at.d / 44;
  const wobble = Math.sin(stride * Math.PI);
  if (def.gait === 'hop')
    return { lift: Math.abs(wobble) * 24, tilt: wobble * 0.1 };
  if (def.gait === 'roll') return { lift: 0, tilt: at.x / (def.h * 0.5) };
  if (def.gait === 'fly')
    return { lift: 26 + Math.sin(time * 5 + e.uid) * 9, tilt: wobble * 0.05 };
  if (def.gait === 'float')
    return { lift: 12 + Math.sin(time * 2.6 + e.uid) * 8, tilt: wobble * 0.04 };
  if (def.gait === 'drive')
    return { lift: Math.abs(Math.sin(time * 31)) * 1.5, tilt: 0 };
  return { lift: Math.abs(wobble) * 7, tilt: wobble * 0.08 };
}

/** Momentum follows the throw, even as the body crosses over Buttercup. @hot */
export function flightTurn(e: Enemy, time: number, tilt: number) {
  const path = e.path;
  if (path.type === 'arc') {
    const turn = ease.smoothstep((time - path.at) / path.span);
    return Math.sign(path.to - path.from) * turn * (Math.PI * 2);
  }
  if (path.type === 'lob') return (time - e.born) * 11 * -e.side;
  return tilt;
}

/** Opacity of a cloaked attacker `d` units out: it fades out mid-approach and back in late. */
function cloakAlpha(e: Enemy, d: number) {
  if (!e.cloak) return 1;
  if (d > 420) return 1;
  if (d > 340) return 0.5 + ((d - 340) / 80) * 0.5;
  if (d > 270) return 0.5;
  return Math.min(1, 0.5 + ((270 - d) / 50) * 0.5);
}

/** True while a boss is rearing back before its lunge lands. */
export function windingUp(e: Enemy, time: number) {
  return e.path.type === 'lunge' && e.at - time > LUNGE_TIME;
}

/** The colour of something that has been dead for one level. */
const UNDEAD = 0x8fe07a;

/** What colour an attacker is when nothing is making it blink. */
function restTint(e: Enemy, member: Member) {
  if (e.hard) return TINNED;
  if (e.kind === 'tank' && e.hp < e.maxHp)
    return e.hp === 1 ? 0xd08a8a : 0xeab4b4;
  return member.undead ? UNDEAD : 0xffffff;
}

function tintFor(e: Enemy, member: Member, time: number) {
  if (member.flash > 0) return 0xff8a8a;
  if (e.kind === 'bomber' && Math.floor(time * 8) % 2 === 0) return 0xff6a4a;
  if (windingUp(e, time) && Math.floor(time * 14) % 2 === 0) return 0xff5a5a;
  return restTint(e, member);
}

/** The helmet worn by attackers that machines and blasts cannot kill. */
export const TIN_HAT = '/art/sprites/helmet.webp';

/** Steel, for whoever is under one. */
const TINNED = 0xbfd8ff;

/** Kinds that do not catch fire when the whole level is flammable. */
const FIREPROOF: readonly Enemy['kind'][] = ['boss', 'vip', 'shot', 'pinata'];

/** Sprites for everyone the simulation currently has in play. */
export class CastView {
  private readonly members = new Map<number, Member>();
  private readonly seen = new Set<number>();
  private readonly lit = new Set<number>();
  private readonly helmeted = new Set<number>();
  /** The sun and its children, which a shader draws instead of a picture. */
  private readonly suns = new Map<number, SunDisc>();
  private readonly layer: Container;
  private readonly shadows: Container;
  private readonly art: FuryArt;
  private readonly tethers = new Tethers();
  private readonly torches: Torches;
  private readonly tins: TinHats;
  /** Where the attacker being posed stands at the time drawn. */
  private readonly at: EnemyPlacement = { x: 0, y: 0, d: 0, side: 1 };

  constructor(layer: Container, shadows: Container, art: FuryArt) {
    this.layer = layer;
    this.shadows = shadows;
    this.art = art;
    this.torches = new Torches(layer);
    this.tins = new TinHats(layer, art.get(TIN_HAT));
  }

  private picture(e: Enemy) {
    if (PERFORMERS[e.actor])
      return new Player(e.actor, wardrobe(this.art, e.actor));
    if (e.actor !== 'sun') return new Sprite(this.art.actor(e.actor));
    const disc = new SunDisc();
    this.suns.set(e.uid, disc);
    return disc.view;
  }

  private join(e: Enemy, undead: boolean) {
    const prior = this.members.get(e.uid);
    if (prior) {
      if (prior.actor === e.actor) return prior;
      // A discharged spring keeps its ticket for the catch on the far side.
      this.drop(e.uid);
    }
    const def = actorDef(e.actor);
    const player = this.picture(e);
    const sprite = player instanceof Player ? player.view : player;
    if (player instanceof Sprite) player.anchor.set(0.5);
    const shadow = new Graphics().ellipse(0, 0, 40, 9).fill(0x000000);
    const lane = ((e.uid * 7) % 5) * 3;
    sprite.label = e.actor;
    sprite.zIndex = e.kind === 'boss' ? 3 : lane;
    this.layer.addChild(sprite);
    this.shadows.addChild(shadow);
    const at = { flash: 0, x: 0, y: 0 };
    const member = {
      sprite,
      player,
      actor: e.actor,
      shadow,
      def,
      lane,
      undead,
      ...at,
    };
    this.members.set(e.uid, member);
    return member;
  }

  /** Keeps a sun boiling at `time`, or swaps in a picture that has finished loading. */
  private refresh(s: FuryState, e: Enemy, sprite: Sprite, time: number) {
    const disc = this.suns.get(e.uid);
    if (disc) disc.update(time, 1, s.stop >= SUN_LAP ? 1 : 0);
    else if (sprite.texture.width <= 1)
      sprite.texture = this.art.actor(e.actor);
  }

  private pose(e: Enemy, member: Member, time: number, image: Sprite) {
    const { sprite, shadow, def } = member;
    const at = this.at;
    const gait = gaitPose(def, e, at, time);
    const grow = Math.min(1, (time - e.born) / 0.18);
    const rear = windingUp(e, time) ? 1 + Math.sin(time * 40) * 0.03 : 1;
    const tall = def.h * e.size;
    const scale = (tall / Math.max(1, image.texture.height)) * grow * rear;
    const faceTo: Side = at.side === 1 ? -1 : 1;
    const flip = def.face !== 0 && def.face !== faceTo ? -1 : 1;
    sprite.scale.set(scale * flip, scale);
    const jolt = member.flash > 0 ? Math.sin(time * 90) * 5 : 0;
    member.x = at.x + jolt;
    member.y = -(at.y + gait.lift + tall * 0.47) + member.lane;
    sprite.position.set(member.x, member.y);
    sprite.rotation = flightTurn(e, time, gait.tilt * flip);
    const height = at.y + gait.lift;
    const size = (tall / 110) * Math.max(0.35, 1 - height / 420);
    shadow.position.set(at.x, member.lane);
    shadow.scale.set(size);
  }

  private perform(
    e: Enemy,
    member: Member,
    time: number,
    actor: Player,
    span: number,
  ) {
    const { sprite, shadow, def } = member;
    const at = this.at;
    const rolling = e.actor === 'gutterBall' || e.actor === 'pulletPin';
    const depth = rolling ? alleyDepth(span, at.d) : 0;
    const tall = def.h * e.size * alleyScale(depth);
    const scale = tall / 100;
    const flip = actor.facing === at.side ? -1 : 1;
    const yaw =
      e.path.type === 'arc' ? 0.66 + 0.34 * ease.smoothstep(at.d / 61) : 1;
    const floor = member.lane - alleyRise(depth);
    actor.update(e, at.d, time);
    member.x = at.x - at.side * depth;
    member.y = floor - at.y - tall * 0.47;
    sprite.position.set(member.x, member.y);
    sprite.scale.set(scale * flip * yaw, scale);
    sprite.rotation = flightTurn(e, time, 0);
    shadow.position.set(member.x, floor);
    shadow.scale.set((tall / 110) * Math.max(0.26, 1 - at.y / 385));
  }

  /**
   * Matches the sprites to the simulation, each attacker drawn where it
   * stands at `time` (sampleEnemy): the frame's render time, up to a step
   * past the sim's, so attackers move on every display frame, also on one
   * that steps no tick. `dt` is the time the frame stepped, which hit
   * flashes and loose helmets run on.
   */
  update(s: FuryState, time: number, dt: number, span: number) {
    const seen = this.seen;
    seen.clear();
    this.lit.clear();
    this.helmeted.clear();
    const burning = s.muts.includes('volatile');
    const guest = plusOneAt(s.route, s.stop)?.actor;
    for (const e of s.enemies) {
      seen.add(e.uid);
      const undead = e.kind === 'boss' && e.actor === guest;
      const member = this.join(e, undead);
      const { player, sprite } = member;
      member.flash = Math.max(0, member.flash - dt);
      sampleEnemy(e, time, this.at);
      if (player instanceof Player) this.perform(e, member, time, player, span);
      else {
        this.refresh(s, e, player, time);
        this.pose(e, member, time, player);
      }
      sprite.alpha = cloakAlpha(e, this.at.d);
      sprite.tint = tintFor(e, member, time);
      member.shadow.alpha = 0.3 * sprite.alpha;
      this.dress(e, member, burning);
    }
    for (const uid of this.members.keys()) {
      if (!seen.has(uid)) this.drop(uid);
    }
    if (s.stop >= s.route.length)
      this.tethers.update(
        this.art,
        this.layer,
        this.members,
        s.enemies,
        span,
        time,
      );
    this.torches.update(time, this.lit);
    this.tins.update(this.helmeted, dt);
  }

  /** Whatever an attacker has on its head this frame: fire, a helmet, both. */
  private dress(e: Enemy, member: Member, burning: boolean) {
    if (burning && !FIREPROOF.includes(e.kind)) this.ignite(e, member);
    if (e.hard) this.helmet(e, member);
  }

  private helmet(e: Enemy, member: Member) {
    this.helmeted.add(e.uid);
    const { sprite, lane } = member;
    this.tins.hold(e.uid, {
      x: member.x,
      y: member.y,
      tall: member.def.h * e.size,
      lean: sprite.rotation,
      alpha: sprite.alpha,
      lane,
    });
  }

  private ignite(e: Enemy, member: Member) {
    this.lit.add(e.uid);
    const tall = member.def.h * e.size;
    const top = member.y - tall * 0.2;
    // A linked pair's fire sits behind the rope so it never hides the connection.
    const lane = e.link === undefined ? member.lane : -1;
    this.torches.hold(e.uid, member.x, top, tall, lane);
  }

  private drop(uid: number) {
    const member = this.members.get(uid);
    if (!member) return;
    member.sprite.destroy();
    member.shadow.destroy();
    this.members.delete(uid);
    this.suns.delete(uid);
  }

  /** Flashes an attacker that took a hit and lived. */
  flash(uid: number) {
    const member = this.members.get(uid);
    if (member && !(member.player instanceof Player)) member.flash = 0.16;
  }

  /** Where an attacker's sprite is, in world units, if it is on stage. */
  where(uid: number) {
    const member = this.members.get(uid);
    return member ? { x: member.x, y: member.y, h: member.def.h } : null;
  }

  /** Pass an actor to the short-lived effects layer, preserving the running pose. */
  release(uid: number) {
    const member = this.members.get(uid);
    if (!member || !(member.player instanceof Player)) return null;
    this.members.delete(uid);
    member.shadow.destroy();
    member.sprite.removeFromParent();
    return member.player;
  }

  /** Removes an attacker's sprite and returns what the gore needs of it. */
  take(uid: number): Remains | null {
    const member = this.members.get(uid);
    if (!member) return null;
    const { sprite, def, player } = member;
    // A sun leaves no body behind, only a small mushroom cloud.
    const solar = this.suns.has(uid);
    const remains = {
      texture:
        solar || player instanceof Player
          ? this.art.actor(member.actor)
          : player.texture,
      x: member.x,
      y: member.y,
      width:
        player instanceof Player
          ? Math.abs(sprite.scale.x) * 100
          : Math.abs(sprite.width),
      height: player instanceof Player ? sprite.scale.y * 100 : sprite.height,
      flip: Math.sign(sprite.scale.x) || 1,
      blood: def.blood,
    };
    this.drop(uid);
    return remains;
  }

  /** Clears the stage between worlds. */
  clear() {
    const everyone = [...this.members.keys()];
    for (const uid of everyone) this.drop(uid);
    this.tins.clear();
    this.tethers.clear();
  }
}
