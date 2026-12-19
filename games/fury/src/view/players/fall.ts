import { type Container, Sprite, type Texture } from 'pixi.js';
import { actorDef, type ActorId } from '../../sim/content/roster';
import type { FuryArt } from '../art';
import { Headliner } from '../headliners/headliner';
import type { Flung } from '../pony/tumble';
import type { CastMember } from './member';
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
  struck?: boolean;
}

/** Keep the joints for weapons and launches. Only the final debris needs the portrait. */
export function fallen(
  actor: ActorId,
  body: CastMember['player'],
  art: FuryArt,
  struck: boolean,
  tumble: boolean,
): Remains {
  const rigged = 'view' in body;
  const sprite = rigged ? body.view : body;
  const size = body instanceof Headliner ? actorDef(actor).h : 100;
  return {
    texture: body instanceof Sprite ? body.texture : art.actor(actor),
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
