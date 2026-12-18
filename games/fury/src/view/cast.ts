import { Container, Graphics, Sprite } from 'pixi.js';
import { ease } from '../../../../packages/core/src/index';
import { type EnemyPlacement, sampleEnemy } from '../sim/combat/paths';
import { SUN_LAP } from './arena/doom';
import { plusOneAt, realmAt } from '../sim/content/realms';
import { actorDef, type ActorDef, type ActorId } from '../sim/content/roster';
import type { Enemy, FuryState, Side } from '../sim/types/types';
import type { FuryArt } from './art';
import { TinHats } from './gear/tinhats';
import { Torches } from './gear/torches';
import { alleyRise, alleyScale } from './players/alley';
import { approachDepth, approachFloor, approachLane } from './players/runway';
import { fallen, type Remains } from './players/fall';
import { Blows, type Collision } from './players/impact';
import type { PonyView } from './pony-view';
import { wardrobe } from './players/pages';
import { Player } from './players/player';
import { carryLob, Pitch, type Release } from './players/pitch';
import { cloakAlpha, flightTurn, gaitPose, tintFor } from './players/motion';
import { Tethers } from './players/tethers';
import { PERFORMERS } from './players/roles';
import { SunDisc } from './shaders/sun';

interface Member {
  sprite: Container;
  player: Sprite | Player;
  pitch: Pitch | null;
  release: Release | null;
  actor: ActorId;
  shadow: Graphics;
  def: ActorDef;
  /** Lane offset towards the camera, so a crowd does not stack on one line. */
  lane: number;
  /** A boss that has already been yeeted once and looks it. */
  undead: boolean;
  x: number;
  y: number;
}

/** The helmet worn by attackers that machines and blasts cannot kill. */
export const TIN_HAT = '/art/sprites/helmet.webp';

/** Kinds that do not catch fire when the whole level is flammable. */
const FIREPROOF: readonly Enemy['kind'][] = ['boss', 'vip', 'shot', 'pinata'];

/** Sprites for everyone the simulation currently has in play. */
export class CastView {
  readonly blows = new Blows();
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

  private join(s: FuryState, e: Enemy, undead: boolean, held?: Player): Member {
    const prior = this.members.get(e.uid);
    if (prior) {
      if (prior.actor === e.actor) return prior;
      // A discharged spring keeps its ticket for the catch on the far side.
      this.drop(e.uid);
    }
    const def = actorDef(e.actor);
    const player = held ?? this.picture(e);
    const sprite = player instanceof Player ? player.view : player;
    if (player instanceof Sprite) player.anchor.set(0.5);
    const shadow = new Graphics().ellipse(0, 0, 40, 9).fill(0x000000);
    const lane = approachLane(s, e);
    sprite.label = e.actor;
    sprite.zIndex = e.kind === 'boss' ? 3 : lane;
    this.layer.addChild(sprite);
    this.shadows.addChild(shadow);

    const member = {
      sprite,
      player,
      pitch: this.pitch(s, e, player),
      release: null,
      actor: e.actor,
      shadow,
      def,
      lane,
      undead,
      x: 0,
      y: 0,
    };
    this.members.set(e.uid, member);
    return member;
  }

  private pitch(s: FuryState, e: Enemy, player: Player | Sprite) {
    if (e.kind !== 'thrower' || !(player instanceof Player)) return null;
    const round = realmAt(s.route, s.stop).shot;
    return PERFORMERS[round] ? new Pitch(player, this.art, round) : null;
  }

  /** Move the round from the throwing joint to the live lob on its launch tick. */
  fire(s: FuryState, owner: number, uid: number) {
    const e = s.enemies.find((candidate) => candidate.uid === owner);
    if (!e || e.kind !== 'thrower') return;
    const shot = s.enemies.find((candidate) => candidate.uid === uid);
    if (!shot) return;
    const member = this.join(s, e, false);
    const pin = member.pitch?.fire(e, shot.born, member.lane);
    if (!pin) return;
    const round = this.join(s, shot, false, pin.part);
    round.release = {
      x: pin.x - shot.x,
      y: pin.y - round.lane + shot.y + round.def.h * 0.47,
    };
    round.x = pin.x;
    round.y = pin.y;
  }

  /** Keeps a sun boiling at `time`, or swaps in a picture that has finished loading. */
  private refresh(s: FuryState, e: Enemy, sprite: Sprite, time: number) {
    const disc = this.suns.get(e.uid);
    if (disc) disc.update(time, 1, s.stop >= SUN_LAP ? 1 : 0);
    else if (sprite.texture.width <= 1)
      sprite.texture = this.art.actor(e.actor);
  }

  private pose(
    e: Enemy,
    member: Member,
    time: number,
    image: Sprite,
    span: number,
  ) {
    const { sprite, shadow, def } = member;
    const at = this.at;
    const gait = gaitPose(def, e, at, time);
    const grow = e.kind === 'shot' ? 1 : Math.min(1, (time - e.born) / 0.18);
    const tall = def.h * e.size;
    const scale = (tall / Math.max(1, image.texture.height)) * grow;
    const faceTo: Side = at.side === 1 ? -1 : 1;
    const flip = def.face !== 0 && def.face !== faceTo ? -1 : 1;
    sprite.scale.set(scale * flip, scale);
    const depth = approachDepth(e, span, at.d);
    const floor = approachFloor(e, member.lane, depth, at.d, span);
    member.x = at.x - at.side * depth;
    member.y = -(at.y + gait.lift + tall * 0.47) + floor;
    sprite.position.set(member.x, member.y);
    sprite.rotation = flightTurn(e, time, gait.tilt * flip);
    const height = at.y + gait.lift;
    const size = (tall / 110) * Math.max(0.35, 1 - height / 420);
    shadow.position.set(member.x, floor);
    shadow.scale.set(size);
  }

  private perform(
    e: Enemy,
    member: Member,
    time: number,
    actor: Player,
    span: number,
    beat: number,
  ) {
    const { sprite, shadow, def } = member;
    const at = this.at;
    const rolling = e.actor === 'gutterBall' || e.actor === 'pulletPin';
    const depth = approachDepth(e, span, at.d);
    const tall = def.h * e.size * (rolling ? alleyScale(depth) : 1);
    const scale = tall / 100;
    const flip = actor.facing === at.side ? -1 : 1;
    const yaw =
      e.path.type === 'arc' ? 0.66 + 0.34 * ease.smoothstep(at.d / 61) : 1;
    const floor = rolling
      ? member.lane - alleyRise(depth)
      : approachFloor(e, member.lane, depth, at.d, span);
    if (member.pitch) member.pitch.pose(e, at.d, time, beat);
    else if (e.path.type === 'lob') actor.flail(time * 2.2);
    else actor.update(e, at.d, time);
    if (member.release) carryLob(e, time, member.release, at, span);
    member.x = at.x - at.side * depth;
    member.y = floor - at.y - tall * 0.47;
    sprite.position.set(member.x, member.y);
    sprite.scale.set(scale * flip * yaw, scale);
    sprite.rotation = flightTurn(e, time, 0);
    shadow.position.set(member.x, floor);
    shadow.scale.set((tall / 110) * Math.max(0.26, 1 - at.y / 385));
  }

  private place(
    s: FuryState,
    e: Enemy,
    member: Member,
    time: number,
    span: number,
  ) {
    const { player, sprite } = member;
    sampleEnemy(e, time, this.at);
    if (player instanceof Player)
      this.perform(e, member, time, player, span, s.grid.beat);
    else {
      this.refresh(s, e, player, time);
      this.pose(e, member, time, player, span);
    }
    sprite.alpha = cloakAlpha(e, this.at.d);
    sprite.tint = tintFor(e, member, time);
    member.shadow.alpha = 0.3 * sprite.alpha;
  }

  /** A fast round can already meet a shoe before the next draw. */
  enter(s: FuryState, uid: number, span: number) {
    const e = s.enemies.find((n) => n.uid === uid);
    if (!e) return;
    const member = this.join(
      s,
      e,
      e.kind === 'boss' && e.actor === plusOneAt(s.route, s.stop)?.actor,
    );
    this.place(s, e, member, s.time, span);
  }

  /** Keep the actor on the strike line until the toe springs back. */
  contact(pony: PonyView, s: FuryState, ev: Collision) {
    const member = this.members.get(ev.uid);
    if (!member) return;
    const { player, sprite } = member;
    const flank =
      player instanceof Player
        ? player.contact
        : {
            x:
              -ev.side *
              Math.sign(sprite.scale.x) *
              player.texture.width *
              0.27,
            y: player.texture.height * 0.025,
          };
    const survivor =
      ev.type !== 'hit' && s.enemies.some((e) => e.uid === ev.uid);
    this.blows.land(member, flank, member.def.h, pony, ev, s.time, survivor);
  }

  /**
   * Matches the sprites to the simulation, each attacker drawn where it
   * stands at `time` (sampleEnemy): the frame's render time, up to a step
   * past the sim's, so attackers move on every display frame, also on one
   * that steps no tick. `dt` is the time the frame stepped, which loose helmets run on.
   */
  update(s: FuryState, time: number, dt: number, span: number) {
    this.blows.update(s.time, span);
    const seen = this.seen;
    seen.clear();
    this.lit.clear();
    this.helmeted.clear();
    const burning = s.muts.includes('volatile');
    const guest = plusOneAt(s.route, s.stop)?.actor;
    for (const e of s.enemies) {
      seen.add(e.uid);
      const held = this.blows.held(e.uid) ? this.members.get(e.uid) : null;
      const member =
        held ?? this.join(s, e, e.kind === 'boss' && e.actor === guest);
      if (!held) {
        this.place(s, e, member, time, span);
        this.blows.follow(e.uid);
      }
      this.dress(e, member, burning);
    }
    this.removeMissing();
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
    const { sprite } = member;
    this.tins.hold(e.uid, {
      x: member.x,
      y: member.y,
      tall: member.def.h * e.size,
      lean: sprite.rotation,
      alpha: sprite.alpha,
      lane: sprite.zIndex,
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

  private removeMissing() {
    for (const uid of this.members.keys()) {
      if (!this.seen.has(uid) && !this.blows.busy(uid)) this.drop(uid);
    }
  }

  private withdraw(uid: number, member: Member) {
    this.blows.forget(uid);
    this.members.delete(uid);
    this.suns.delete(uid);
    member.shadow.destroy();
  }

  private drop(uid: number) {
    const member = this.members.get(uid);
    if (!member) return;
    this.withdraw(uid, member);
    member.sprite.destroy();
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
    this.withdraw(uid, member);
    member.sprite.removeFromParent();
    return member.player;
  }

  /** Removes an attacker's sprite and returns what the gore needs of it. */
  take(uid: number, tumble = false): Remains | null {
    const member = this.members.get(uid);
    if (!member) return null;
    const remains = fallen(
      member.actor,
      member.player,
      this.art,
      this.blows.busy(uid),
      tumble,
    );
    if (remains.player) this.release(uid);
    else this.drop(uid);
    return remains;
  }

  /** Clears the stage between worlds. */
  clear() {
    this.blows.clear();
    const everyone = [...this.members.keys()];
    for (const uid of everyone) this.drop(uid);
    this.tins.clear();
    this.tethers.clear();
  }
}
