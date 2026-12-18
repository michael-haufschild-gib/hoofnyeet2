import { Sprite, type Texture } from 'pixi.js';
import { actorDef, type ActorId } from '../../sim/content/roster';
import type { FuryArt } from '../art';
import { Player } from './player';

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
  struck?: boolean;
}

/** Use a portrait for a super's meal, but let a launched actor keep its moving joints. */
export function fallen(
  actor: ActorId,
  body: Player | Sprite,
  art: FuryArt,
  struck: boolean,
  tumble: boolean,
): Remains {
  const animated = body instanceof Player;
  const sprite = animated ? body.view : body;
  return {
    texture: animated || actor === 'sun' ? art.actor(actor) : body.texture,
    x: sprite.x,
    y: sprite.y,
    width: animated ? Math.abs(sprite.scale.x) * 100 : Math.abs(sprite.width),
    height: animated ? sprite.scale.y * 100 : sprite.height,
    flip: Math.sign(sprite.scale.x) || 1,
    blood: actorDef(actor).blood,
    rotation: sprite.rotation,
    struck,
    player: tumble && animated ? body : undefined,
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
