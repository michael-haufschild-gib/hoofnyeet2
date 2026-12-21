import { ease } from '../../../../../packages/core/src/index';
import { type Container, type PointData, Sprite, type Texture } from 'pixi.js';
import { CLIMATE, climateRole } from '../../content/climate';
import { venueAt } from '../../sim/content/venues';
import type { Enemy, FuryState, Missile, Side } from '../../sim/types/types';
import { shootsHoops } from '../halftime/hogball';
import { actorDef, type ActorId } from '../../sim/content/roster';
import type { FuryArt } from '../art';
import { Headliner } from '../headliners/headliner';
import { StampedHeart } from '../headliners/collector';
import type { Flung } from '../pony/tumble';
import type { CastMember } from './member';
import { approachDepth, approachFloor } from './runway';
import { Player } from './player';

/** How a dead attacker leaves the stage. */
export type Exit = 'fling' | 'drive' | 'lens' | 'pop';

/** One loose organ or droplet until the track, the lens or a weapon catches it. */
export interface Bit {
  sprite: Sprite;
  vx: number;
  vy: number;
  spin: number;
  life: number;
  /** Ground height for this bit, so a pile has some depth. */
  floor: number;
  gib: boolean;
  color: number;
}

function nearHeel(sprite: Sprite, heel?: PointData) {
  if (!heel) return false;
  const dx = sprite.x - heel.x;
  const dy = sprite.y - heel.y;
  // A shod heel reaches 17 units from the contact, with a little room for the treads.
  return dx * dx + dy * dy < 22 * 22;
}

function underBoot(
  sprite: Sprite,
  heels: Container,
  left?: PointData,
  right?: PointData,
) {
  if (sprite.parent === heels) return false;
  return nearHeel(sprite, left) || nearHeel(sprite, right);
}

/** Drops only move upstage. The same burst can start under the heel and pass behind the eye later. */
export function partDroplets(
  bits: readonly Bit[],
  back: Container,
  heels: Container,
  eye: PointData,
  jumpY?: number,
  left?: PointData,
  right?: PointData,
) {
  // Allow 24 units for the eyes and 24 for a fat drop. Protect the whole orbit in a flip.
  const radius = jumpY === undefined ? 48 : 128;
  const x = jumpY === undefined ? eye.x : 0;
  const y = jumpY ?? eye.y;
  for (const { sprite, gib } of bits) {
    if (gib || sprite.parent === back) continue;
    const dx = sprite.x - x;
    const dy = sprite.y - y;
    if (dx * dx + dy * dy < radius * radius) back.addChild(sprite);
    else if (underBoot(sprite, heels, left, right)) heels.addChild(sprite);
  }
}

/** Free fragments leave their source, move in arena coordinates, then land with a little depth. */
export function flingBit(
  layer: Container,
  texture: Texture,
  x: number,
  y: number,
  color: number,
  floor: number,
  spare?: Bit,
): Bit {
  // A recycled child must sort alongside other deaths at its new depth.
  spare?.sprite.removeFromParent();
  const sprite = layer.addChild(spare?.sprite ?? new Sprite(texture));
  sprite.position.set(x, y);
  if (!spare) {
    sprite.anchor.set(0.5);
    return { sprite, vx: 0, vy: 0, spin: 0, life: 4, floor, gib: false, color };
  }
  // A hidden droplet can return as an untinted organ, or vice versa.
  sprite.texture = texture;
  sprite.tint = 0xffffff;
  sprite.rotation = 0;
  sprite.alpha = 1;
  sprite.visible = true;
  spare.spin = 0;
  spare.floor = floor;
  spare.life = 4;
  spare.gib = false;
  spare.color = color;
  return spare;
}

/** An attack may reuse a launched actor after its exit. */
export interface TicketHolder {
  sprite: Container;
  player: Remains['player'];
  catch?: (body: TicketHolder) => void;
}

/** Flight state keeps the same rig until its last bounce or its exit. */
export interface Corpse extends TicketHolder {
  margin: number;
  angle: number;
  /** Its exit, or 'tumble': flung once physics has loaded, as `flung` in the world. */
  exit: Exit | 'tumble';
  flung: Flung | null;
  drive?: Missile;
  spentAt?: number;
  vx: number;
  vy: number;
  spin: number;
  /** Seconds the body hangs at the point of impact before it leaves. */
  hold: number;
  age: number;
  blood: number;
  base: number;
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
  rotation?: number;
  player?: Player;
  recipient?: Headliner;
  receipt?: ReturnType<StampedHeart['deliver']>;
  struck?: boolean;
}

/** Between draws the venue can identify a factory round. Only a live costume distinguishes the Turkey's shot from an ordinary tomato. */
export function borrowedFace(
  art: FuryArt,
  actor: ActorId,
  body: CastMember['player'] | undefined,
  s?: FuryState,
) {
  if (body instanceof Player && body.souvenir) return body.souvenir;
  const climate =
    body instanceof Headliner
      ? body.climate
      : !body && s && climateRole(venueAt(s.route, s.stop).level, actor);
  if (climate)
    return actor === CLIMATE.actor
      ? art.cutout('orbital', 12)
      : art.cutout('paddock', 3);
  if (!body && s && shootsHoops(s.stop, actor))
    return art.cutout('halftime', 7);
  return art.actor(actor);
}

/** Keep the joints for weapons and launches. Only the final debris needs the portrait. */
export function fallen(
  member: CastMember,
  art: FuryArt,
  struck: boolean,
  tumble: boolean,
): Remains {
  const { actor, player: body } = member;
  const rigged = 'view' in body;
  const sprite = member.sprite;
  const size = body instanceof Headliner ? actorDef(actor).h : 100;
  const remains: Remains = {
    texture:
      body instanceof Sprite ? body.texture : borrowedFace(art, actor, body),
    x: sprite.x,
    y: sprite.y,
    width: rigged ? Math.abs(sprite.scale.x) * size : sprite.width,
    height: rigged ? sprite.scale.y * size : sprite.height,
    flip: Math.sign(sprite.scale.x) || 1,
    blood: actorDef(actor).blood,
    rotation: sprite.rotation,
    struck,
    player: tumble && body instanceof Player ? body : undefined,
  };
  if (tumble && member.recipient && sprite instanceof StampedHeart)
    remains.receipt = sprite.deliver();
  return remains;
}

/** Preserve the struck pose, orientation and attachment through the physics handoff. */
export function flungActor(remains: Remains) {
  const sprite = remains.player?.view ?? new Sprite(remains.texture);
  if (sprite instanceof Sprite) {
    sprite.anchor.set(0.5);
    sprite.width = remains.width;
    sprite.height = remains.height;
    sprite.scale.x *= remains.flip;
  }
  sprite.position.set(remains.x, remains.y);
  sprite.rotation = remains.rotation ?? 0;
  return sprite;
}

/** A camera hit grows clear of the fight before its full-size smack. */
export function flyToGlass(
  corpse: Pick<Corpse, 'sprite' | 'age' | 'base' | 'spin' | 'margin'>,
  dt: number,
  span: number,
  sky: number,
) {
  const sprite = corpse.sprite;
  const k = Math.min(1, corpse.age / 0.3);
  // It leaves the fight at its own size and only swells once it is clear.
  const late = Math.max(0, (k - 0.35) / 0.65);
  const grow = corpse.base * (1 + late * late * 3.6);
  sprite.scale.set(Math.sign(sprite.scale.x) * grow, grow);
  sprite.alpha = 1 - 0.6 * late * late;
  // Give a widening silhouette its own side of the glass. A centred
  // severed head still comes straight down the middle.
  const edge = Math.min(span * 0.9, corpse.margin * 1.6);
  sprite.x += (Math.sign(sprite.x) * edge - sprite.x) * Math.min(1, dt * 7);
  sprite.y += (-sky * 0.7 - sprite.y) * Math.min(1, dt * 16);
  sprite.rotation += corpse.spin * dt * 0.5;
  return k >= 1;
}

/** The old draw may still be behind the wings when the incoming fighter meets the drive. */
export function alignBowl(
  member: CastMember,
  hit: Pick<Enemy, 'x' | 'y' | 'side'>,
  span: number,
) {
  const { lane, at, shadow } = member;
  const d = Math.abs(hit.x);
  const depth = approachDepth(member, span, d);
  const floor = approachFloor(member, lane, depth, d, span);
  member.x = hit.x - hit.side * depth;
  member.y += at.y - hit.y + floor - shadow.y;
  shadow.y = floor;
  at.y = hit.y;
}

const PIVOT = 0.225;

/** The stride and physical launch point caught at the end of a missed juggle. */
export type Runaway = { player: Player; phase: number; x?: number; y?: number };

/** Spring off the rump, turn in midair and plant both feet for the dash. */
export function bankGetaway(
  member: Pick<CastMember, 'actor' | 'sprite' | 'shadow' | 'x' | 'y'>,
  bank: Runaway,
  side: Side,
  elapsed: number,
  span: number,
) {
  const { actor, sprite, shadow } = member;
  bank.x ??= member.x;
  bank.y ??= member.y;
  const scale = sprite.scale.y;
  const t = ease.linear(elapsed / PIVOT);
  const hop = 4 * t * (1 - t);
  const turn = Math.cos(Math.PI * ease.smoothstep((t - 0.24) / 0.52));
  const profile = 1 - Math.abs(turn);
  const pilot = actor === 'biggles';
  const plant = pilot
    ? 0
    : 1 - ease.smoothstep(Math.abs(elapsed - PIVOT) / 0.063);
  const dash = Math.max(0, elapsed - PIVOT);
  const stride = dash * (pilot ? 5.2 : 4.4);
  const step = stride % 1;
  // Finish the stride we caught at the snout. The skates, plait and wings
  // then scramble at nearly twice the approach cadence.
  const cycles = bank.phase < 0.5 ? 1 : 2;
  bank.player.scramble(bank.phase * (1 - t) + cycles * t + stride);
  // Biggles needs enough height to clear the next live target.
  let lift = pilot ? 128 * ease.outQuad(elapsed / 0.28) : 48 * hop;
  if (actor === 'brunnhilde') lift += 94 * step * (1 - step);
  const high = scale * (1 + 0.12 * profile - 0.22 * plant);
  const wide = scale * (1 - 0.5 * profile + 0.16 * plant);
  // Travel in world units. A rotation of the phone can move the finish
  // line but must never restart the leap or teleport the actor.
  const run = 91 * t * (1.4 - 0.4 * t) + dash * (470 + 790 * dash);
  member.x = bank.x + side * run;
  member.y = bank.y + (shadow.y - high * 47 - bank.y) * t - lift;
  sprite.position.set(member.x, member.y);
  sprite.scale.set((turn < 0 ? -side : side) * wide, high);
  sprite.rotation = side * (0.52 * hop * turn + 0.2 * plant);
  shadow.x = member.x;
  shadow.scale.set((scale / 1.1) * (1 - lift / 385));
  return side * member.x > span + 130 * scale;
}
