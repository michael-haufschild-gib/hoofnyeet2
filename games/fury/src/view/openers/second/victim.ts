import { Container, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { BossActor } from '../../../sim/content/bosses';
import type { FuryArt } from '../../art';
import { Player } from '../../players/player';
import { Debris } from '../debris';

// The four costume sheets these actors share travel everywhere, even as guests.
type Victim =
  | 'flexPig'
  | 'sheep'
  | 'smooch'
  | 'goose'
  | 'panicEgg'
  | 'rooster'
  | 'rescue'
  | 'cake'
  | 'ghost'
  | 'skeleton';

/** A cue within the opening three beats. @hot */
export function matineePhase(p: number, start: number, end: number) {
  return ease.smoothstep((p - start) / (end - start));
}

/** The joint stays in the fight after its first victim is gone. */
export function matineeJoint(rig: Container, name: string) {
  const joint = rig.getChildByLabel(name);
  if (!joint) throw new Error('Missing matinee joint ' + name);
  return joint;
}

/** A prop in the moving joint's own axes. */
export function matineeProp(layer: Container, texture: Texture, label: string) {
  const sprite = new Sprite(texture);
  sprite.label = label;
  sprite.anchor.set(0.5);
  layer.addChild(sprite);
  return sprite;
}

/** The Blue Sun keeps a spare brother in the coffin until it fires. */
export function reserveEgg(actor: BossActor, rig: Container, shot: Container) {
  if (actor !== 'blueSun' || !(shot instanceof Sprite)) return;
  const egg = matineeProp(matineeJoint(rig, 'coffin'), shot.texture, 'brother');
  egg.visible = false;
  return egg;
}

/** The regular fighter's bones, mounted on a weapon instead of on the lane. */
export class MatineeVictim {
  readonly stage: Container;
  readonly debris: Debris;
  private readonly captive: Player;
  private readonly layers: Container[] = [];

  constructor(rig: Container, joint: string, art: FuryArt, actor: Victim) {
    this.stage = this.attach(rig, joint);
    this.captive = new Player(actor, art);
    this.stage.addChild(this.captive.view);
    this.debris = new Debris(this.stage);
  }

  /** Catch a loose part on another hand without translating through screen space. */
  attach(rig: Container, name: string) {
    const joint = matineeJoint(rig, name);
    const layer = new Container({ label: 'matinee' });
    joint.addChild(layer);
    this.layers.push(layer);
    return layer;
  }

  /** Hide whole subtrees once the fight takes over. @hot */
  playing(p: number) {
    const show = p < 0.9;
    if (this.stage.visible !== show) {
      for (const layer of this.layers) layer.visible = show;
    }
    return show;
  }

  /** A signed width turns the captive. Cull the last sliver of a squash. @hot */
  struggle(
    p: number,
    x: number,
    y: number,
    turn: number,
    w: number,
    h: number,
  ) {
    const body = this.captive.view;
    body.visible = h > 4;
    if (!body.visible) return;
    this.captive.flail(p * 3.9);
    body.position.set(x, y);
    body.rotation = turn;
    body.scale.set(w * 0.01, h * 0.01);
  }
}
