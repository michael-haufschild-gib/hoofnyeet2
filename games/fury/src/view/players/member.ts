import { climateRole } from '../../content/climate';
import { seatRound, type HatSpot } from '../gear/tinhats';
import { type Container, Graphics, Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { CONTACT_LANE, CONTACT_TIME } from '../pony/strike';
import { STEP } from '../../sim/tuning';
import {
  type EnemyPlacement,
  placeEnemy,
  sampleEnemy,
} from '../../sim/combat/paths';
import { hasAct } from '../../sim/content/bosses';
import { bossAmmo, realmAt } from '../../sim/content/realms';
import { isSprung, partnerOf, venueAt } from '../../sim/content/venues';
import {
  actorDef,
  isBank,
  type ActorDef,
  type ActorId,
} from '../../sim/content/roster';
import type { Enemy, FuryState, Side } from '../../sim/types/types';
import { SUN_LAP } from '../arena/doom';
import type { FuryArt } from '../art';
import { shootsHoops } from '../halftime/hogball';
import { Headliner } from '../headliners/headliner';
import { sealHeart } from '../headliners/collector';
import { fitHeadliner, perchPull, seatHeadliner } from '../headliners/dais';
import { SunDisc } from '../fx/sun';
import { alleyRise, alleyScale } from './alley';
import { cloakAlpha, flightTurn, gaitPose, tintFor } from './motion';
import { carryLob, Pitch, type Release } from './pitch';
import { Player } from './player';
import { PERFORMERS } from './roles';
import { approachDepth, approachFloor, approachLane } from './runway';
import { type FaceCover, wearMask } from '../ward/fittings';

type Picture = Sprite | SunDisc['view'];

function loadFor(s: FuryState, e: Enemy) {
  if (e.kind === 'thrower') return realmAt(s.route, s.stop).shot;
  if (e.kind === 'bearer' || e.kind === 'spring') return partnerOf(e.actor);
  return null;
}

function bossRound(actor: ActorId, art: FuryArt, smog: boolean) {
  if (smog) return new Player('smog', art);
  if (actor === 'turkey') return new Player('broccoli', art);
  const ammo = bossAmmo(actor);
  return PERFORMERS[ammo] ? new Player(ammo, art) : art.actor(ammo);
}

function roleFor(s: FuryState, actor: ActorId, undead: boolean) {
  if (undead) return 'guest';
  return climateRole(venueAt(s.route, s.stop).level, actor)
    ? 'climate'
    : 'principal';
}

function picture(e: Enemy, art: FuryArt, s: FuryState, undead: boolean) {
  const actor = e.actor;
  if (e.kind === 'boss' && hasAct(actor)) {
    const role = roleFor(s, actor, undead);
    const round = bossRound(actor, art, role === 'climate');
    return new Headliner(actor, art.headliner(actor), round, art, role, s.stop);
  }
  // A shot can outlive its shooter between two draws. The bill still identifies the factory.
  if (actor === 'boiledOrb' && roleFor(s, actor, undead) === 'climate')
    return new Player('smog', art);
  if (actor === 'skeleton') return new Player('drummer', art);
  if (
    actor === 'tomato' &&
    e.kind === 'shot' &&
    s.enemies.some((owner) => owner.uid === e.owner && owner.actor === 'turkey')
  )
    return new Player('broccoli', art);
  if (shootsHoops(s.stop, actor)) return new Player('hogball', art);
  if (PERFORMERS[actor]) return new Player(actor, art);
  return new Sprite({ texture: art.actor(actor), anchor: 0.5 });
}

function patient(s: FuryState, actor: ActorId, art: FuryArt, body: Container) {
  if (venueAt(s.route, s.stop).level !== 16) return;
  const who = shootsHoops(s.stop, actor) ? 'hogball' : actor;
  if (who === 'frostbite') wearMask(art, body, 'goose');
  if (who === 'popcorn') wearMask(art, body, 'smooch');
  return wearMask(art, body, who);
}

/** One ticket owns one costume. Its centre is the pivot used for hits, shadows and exits. */
export class CastMember {
  readonly sprite: Container;
  readonly player: Picture | Player | Headliner;
  /** Perfect counter confirmed between the projectile's death and the shoe letting go. */
  recipient?: Headliner;
  /** Keep the firing hand while a pitch can still burst against it. */
  readonly lob?: { owner: number; through: number };
  readonly pitch: Pitch | null;
  release: Release | null = null;
  readonly actor: ActorId;
  readonly shadow: Graphics;
  readonly def: ActorDef;
  readonly lane: number;
  readonly kind: Enemy['kind'];
  readonly undead: boolean;
  readonly cover?: FaceCover;
  private readonly disc: SunDisc | null;
  private readonly art: FuryArt;
  private clippedAt = -1;
  private bank?: { approach: Enemy; step: number; span: number };
  readonly at: EnemyPlacement = { x: 0, y: 0, d: 0, side: 1 };
  x = 0;
  y = 0;

  /** Painted span before the temporary impact squash, in fighting units. */
  h: number;

  constructor(
    art: FuryArt,
    s: FuryState,
    e: Enemy,
    undead: boolean,
    held?: Player,
    shade?: Graphics['context'],
  ) {
    // The first actor draws the ellipse. Only position, scale and alpha vary per actor.
    this.shadow = new Graphics(shade);
    if (!shade?.instructions.length)
      this.shadow.ellipse(0, 0, 40, 9).fill(0x000000);
    this.art = art;
    this.actor = e.actor;
    this.kind = e.kind;
    if (e.kind === 'shot')
      this.lob = { owner: e.owner, through: Math.round(e.born / STEP) + 12 };
    this.def = actorDef(e.actor);
    this.h = this.def.h * e.size;
    this.undead = undead;
    this.disc = e.actor === 'sun' && e.kind === 'shot' ? new SunDisc() : null;
    const player = held ?? this.disc?.view ?? picture(e, art, s, undead);
    this.player = player;
    const sprite = 'view' in player ? player.view : player;
    this.sprite = sealHeart(art, s, e, sprite);
    if (player instanceof Headliner) this.sprite.pivot.y = -this.def.h * 0.47;
    this.lane = approachLane(s, e);
    this.sprite.label = e.actor;
    this.sprite.zIndex = e.kind === 'boss' ? 3 : this.lane;
    this.cover = patient(s, this.actor, art, this.sprite);
    const load = loadFor(s, e);
    this.pitch =
      load && player instanceof Player
        ? new Pitch(player, art, load, !!this.cover)
        : null;
  }

  /** More than half a turn between pictures would read as spinning backwards. */
  bridgeTurn(previous: number, time: number) {
    const { sprite } = this;
    if (this.clippedAt === time) {
      sprite.rotation = previous;
      return;
    }
    // A bank can turn back just short of a full revolution. Count from
    // that tilt and split a missed crest evenly on the way to upright.
    const direction = Math.sign(sprite.rotation);
    let from = direction * previous;
    if (from < -Math.PI) from += Math.PI * 2;
    const travel = Math.abs(sprite.rotation) - from;
    if (travel < 0) sprite.rotation = from * direction;
    if (travel <= Math.PI) return;
    sprite.rotation = direction * (Math.PI + from * 0.5);
    this.clippedAt = time;
  }

  private rememberBank(e: Enemy, step: number, span: number) {
    if (!isBank(e.actor)) return;
    const bank = (this.bank ??= { approach: { ...e }, step, span });
    // A nearby kick can move the arrival without replacing the path.
    if (bank.approach.path !== e.path || bank.approach.at !== e.at)
      Object.assign(bank.approach, e);
    bank.step = step;
    bank.span = span;
  }

  /** A flip has already replaced the inbound arc by the time the hoof lands. */
  catchBank(s: FuryState) {
    const bank = this.bank;
    if (!bank) return;
    const e = bank.approach;
    if (bank.step + 1 < s.step) {
      // Restore the last pre-impact pose. Landing between draws starts a
      // new march on that exact tick, so advance the private copy through it.
      for (
        let tick = bank.step + 1;
        tick < s.step && e.path.type === 'arc';
        tick++
      )
        placeEnemy(e, tick * STEP);
      this.place(s, e, (s.step - 1) * STEP, bank.span);
    }
    // A short flight can reach the other hoof before another free draw.
    const next = s.enemies.find((other) => other.uid === e.uid);
    if (next) this.rememberBank(next, s.step, bank.span);
  }

  /** A point on painted flesh in the costume’s local axes, relative to its pivot. */
  flank(side: Side, returned = false) {
    const { player, sprite } = this;
    if (player instanceof Player) return player.contact;
    if (player instanceof Headliner) {
      const hit = { x: player.contact.x, y: player.contact.y };
      if (returned) {
        player.aim(hit);
        hit.x -= sprite.pivot.x;
      }
      hit.y -= sprite.pivot.y;
      return hit;
    }
    // The Maître Dead's wrist sits below the midline. Aim through his
    // knuckles to avoid the gap above the knife.
    const { width, height } = player.texture;
    if (this.actor === 'spareArm') return { x: -width * 0.1, y: height * 0.1 };
    return {
      x: -side * Math.sign(sprite.scale.x) * width * 0.15,
      y: -height * 0.04,
    };
  }

  private pose(
    s: FuryState,
    e: Enemy,
    time: number,
    image: Picture,
    span: number,
  ) {
    const { sprite, shadow, def, at, disc } = this;
    if (disc) disc.update(time, s.stop >= SUN_LAP ? 1 : 0);
    else if (image.texture.width <= 1) image.texture = this.art.actor(e.actor);
    const gait =
      e.kind === 'shot' ? { lift: 0, tilt: 0 } : gaitPose(def, e, at, time);
    const grow = e.kind === 'shot' ? 1 : Math.min(1, (time - e.born) / 0.18);
    const tall = def.h * e.size * fitHeadliner(e, at, span);
    this.h = tall * grow;
    const scale = (tall / Math.max(1, image.texture.height)) * grow;
    const faceTo: Side = at.side === 1 ? -1 : 1;
    const flip = def.face !== 0 && def.face !== faceTo ? -1 : 1;
    sprite.scale.set(scale * flip, scale);
    const depth = approachDepth(e, span, at.d);
    const floor = approachFloor(e, this.lane, depth, at.d, span);
    this.x = at.x - at.side * depth;
    this.y = -(at.y + gait.lift + tall * 0.47) + floor;
    sprite.rotation = flightTurn(e, time, gait.tilt * flip);
    const height = at.y + gait.lift;
    const size = (tall / 110) * Math.max(0.35, 1 - height / 420);
    shadow.position.set(this.x, floor);
    shadow.scale.set(size);
  }

  private act(e: Enemy, actor: Player, time: number, beat: number) {
    if (this.pitch) this.pitch.pose(e, this.at.d, time, beat);
    else if (e.path.type === 'lob' || isSprung(e.actor))
      actor.flail(time * 2.2);
    else actor.update(e, this.at.d, time);
  }

  private perform(
    e: Enemy,
    time: number,
    actor: Player,
    span: number,
    beat: number,
  ) {
    const { sprite, shadow, def, at } = this;
    const rolling = e.actor === 'gutterBall' || e.actor === 'pulletPin';
    const depth = approachDepth(e, span, at.d);
    const tall =
      def.h *
      e.size *
      (rolling ? alleyScale(depth) : fitHeadliner(e, at, span));
    this.h = tall;
    const scale = tall / 100;
    const flip = actor.facing === at.side ? -1 : 1;
    const yaw =
      e.path.type === 'arc' ? 0.66 + 0.34 * ease.smoothstep(at.d / 61) : 1;
    const floor = rolling
      ? this.lane - alleyRise(depth)
      : approachFloor(e, this.lane, depth, at.d, span);
    this.act(e, actor, time, beat);
    if (this.release) carryLob(e, time, this.release, at, span);
    this.x = at.x - at.side * depth;
    this.y = floor - at.y - tall * 0.47;
    sprite.scale.set(scale * flip * yaw, scale);
    sprite.rotation = flightTurn(e, time, 0);
    if (this.release && e.path.type === 'arc')
      this.spring(e.path, time, this.release);
    shadow.position.set(this.x, floor);
    shadow.scale.set((tall / 110) * Math.max(0.26, 1 - at.y / 385));
  }

  /** The foot held the loaded spring for six ticks. Catch up by the crest. */
  private spring(
    path: Extract<Enemy['path'], { type: 'arc' }>,
    time: number,
    seat: Release,
  ) {
    const t = ease.linear(
      (time - path.at - CONTACT_TIME) / (path.span * 0.43 - CONTACT_TIME),
    );
    const u = 1 - t;
    this.x += (seat.x - this.x) * u;
    this.y += (seat.y - this.y) * u * u;
    this.sprite.rotation *= t;
  }

  private headline(e: Enemy, boss: Headliner, span: number, room: number) {
    const { at, shadow, sprite } = this;
    const scale = seatHeadliner(boss, e, at, span, room);
    this.h = this.def.h * scale;
    this.x = at.x;
    this.y = -at.y + sprite.pivot.y * scale;
    sprite.scale.set(scale);
    shadow.position.set(this.x, 0);
    const width = (this.h / 118) * Math.max(0.3, 1 - at.y / 390);
    shadow.scale.set(width, 1.4 * scale);
  }

  /** The passenger's crown or a bare actor's own head supplies the seat. */
  seat(e: Enemy, layer: Container, spot: HatSpot, span: number) {
    const { sprite, player } = this;
    const grip = this.pitch?.grip;
    spot.x = this.x;
    spot.y = this.y;
    // The last plate is full size at either perch, even on a narrow phone.
    spot.tall =
      e.kind === 'boss' ? this.h / (1 - perchPull(span)) : this.def.h * e.size;
    spot.side = e.side;
    spot.lean = sprite.rotation;
    spot.alpha = sprite.alpha;
    spot.lane = sprite.zIndex;
    if (
      e.kind === 'shot' &&
      (player instanceof Sprite || e.actor === 'boiledOrb')
    ) {
      const h = player instanceof Sprite ? player.texture.height : 100;
      spot.tall = sprite.scale.y * h;
      return seatRound(spot, e.actor, 1);
    }
    if (grip?.seatHelmet(layer, spot))
      spot.tall = 100 * grip.view.scale.y * sprite.scale.y;
    else if (!(player instanceof Player && player.seatHelmet(layer, spot))) {
      const up = spot.tall * 0.36;
      spot.x += Math.sin(spot.lean) * up;
      spot.y -= Math.cos(spot.lean) * up;
    }
  }

  private foreground(e: Enemy, first: boolean) {
    // The tandem already has a lead. Allow room for a soloist's helmet
    // below the next physical impact.
    if (e.kind === 'boss' || e.kind === 'tandem') return;
    // The next barrel can fire before the first shot lands. Keep it in
    // front of the throwing hand and rear spray, behind Buttercup.
    const fromBoss = e.path.type === 'lob' && e.path.height !== undefined;
    this.sprite.zIndex = first ? CONTACT_LANE - 1 : fromBoss ? 6.5 : this.lane;
  }

  /** Play at render time. Report a lid strike even when its exact pose fell between draws. */
  place(
    s: FuryState,
    e: Enemy,
    time: number,
    span: number,
    first = false,
    room = 0,
  ) {
    const { player, sprite } = this;
    const drummer =
      this.actor === 'skeleton' && player instanceof Player ? player : null;
    const beat = drummer?.drumStroke ?? -1;
    this.rememberBank(e, s.step, span);
    sampleEnemy(e, time, this.at);
    if (player instanceof Player)
      this.perform(e, time, player, span, s.grid.beat);
    else if (player instanceof Headliner) {
      player.update(s, e, time);
      this.headline(e, player, span, room);
    } else this.pose(s, e, time, player, span);
    sprite.position.set(this.x, this.y);
    this.foreground(e, first);
    sprite.alpha = cloakAlpha(e, this.at.d);
    const tint = tintFor(e, this, time);
    if (player instanceof Headliner) player.tint(tint);
    else sprite.tint = tint;
    this.cover?.breathe(time + e.uid * 0.63, e.shove ? time - e.shove.at : 1);
    this.shadow.alpha = 0.3 * sprite.alpha;
    return beat >= 0 && drummer !== null && drummer.drumStroke > beat;
  }
}
