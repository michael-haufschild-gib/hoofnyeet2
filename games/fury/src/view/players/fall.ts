import { Sprite, type Texture } from 'pixi.js';
import { actorDef, type ActorId } from '../../sim/content/roster';
import type { FuryArt } from '../art';
import { Headliner } from '../headliners/headliner';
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
  body: Player | Sprite | Headliner,
  art: FuryArt,
  struck: boolean,
  tumble: boolean,
): Remains {
  const sprite = body instanceof Sprite ? body : body.view;
  const size = body instanceof Headliner ? actorDef(actor).h : 100;
  return {
    texture:
      !(body instanceof Sprite) || actor === 'sun'
        ? art.actor(actor)
        : body.texture,
    x: sprite.x,
    y: sprite.y,
    width:
      body instanceof Sprite
        ? Math.abs(sprite.width)
        : Math.abs(sprite.scale.x) * size,
    height: body instanceof Sprite ? sprite.height : sprite.scale.y * size,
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
