import { Container, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { BossActor } from '../../../sim/content/bosses';
import { headlinerPath } from '../../players/program';
import type { ActorId } from '../../../sim/content/roster';
import type { FuryArt } from '../../art';
import { Player } from '../../players/player';
import { Debris } from '../debris';

/** A gesture on the opening arc, held at either end. @hot */
export function gesture(t: number, from: number, to: number) {
  return ease.smoothstep((t - from) / (to - from));
}

/** A rig slot follows the full live pose, including wear, flinches and mirroring. */
export function stagePin(rig: Container, name: string) {
  const pin = rig.getChildByLabel(name, true);
  if (!pin) throw new Error('No opening pin ' + name + ' in ' + rig.label);
  return pin;
}

/** Paint on an existing moving part. The slot owns the prop for its lifetime. */
export function remnant(
  layer: Container,
  label: string,
  texture: Texture,
  size: number,
  x: number,
  y: number,
) {
  const picture = new Sprite(texture);
  picture.label = label;
  picture.anchor.set(0.5);
  picture.position.set(x, y);
  picture.scale.set(size / Math.max(1, texture.width, texture.height));
  picture.visible = false;
  layer.addChild(picture);
  return picture;
}

/**
 * A witness rides in with its host. Its gestures and the loose parts
 * follow the same clock as the weapon, even at a low display rate.
 */
export class Cameo {
  readonly layer = new Container({ label: 'overture' });
  readonly spray = new Debris(this.layer);
  private readonly actor: Player;
  private readonly point = { x: 0, y: 0 };
  readonly body: Container;

  constructor(pin: Container, art: FuryArt, id: ActorId) {
    this.actor = new Player(id, art);
    this.body = this.actor.view;
    this.layer.addChild(this.body);
    pin.addChild(this.layer);
  }

  /** Toss a souvenir off the guest and onto another turning bone. @hot */
  loft(
    prop: Sprite,
    t: number,
    x: number,
    y: number,
    toX: number,
    toY: number,
    lift: number,
  ) {
    const parent = prop.parent;
    if (!parent || !prop.visible) return;
    if (t === 1) {
      prop.position.set(toX, toY);
      return;
    }
    const pin = this.point;
    pin.x = x;
    pin.y = y;
    parent.toLocal(pin, this.layer, pin);
    prop.position.set(
      pin.x + (toX - pin.x) * t,
      pin.y + (toY - pin.y) * t - 4 * lift * t * (1 - t),
    );
  }

  /** Clamp a flailing limb at a fixed bite point. @hot */
  grip(limb: Container, x: number, y: number) {
    const pin = this.point;
    pin.x = x;
    pin.y = y;
    this.body.toLocal(pin, limb, pin);
    this.body.pivot.copyFrom(pin);
  }

  /** Keep the live cheek or lip against the weapon as the rest kicks. @hot */
  hook() {
    this.body.pivot.copyFrom(this.actor.contact);
  }

  /** Relative to the host's pin. A negative width turns the guest round. @hot */
  pose(x: number, y: number, sx: number, sy: number, turn: number) {
    this.body.position.set(x, y);
    this.body.scale.set(sx, sy);
    this.body.rotation = turn;
  }

  /** The prelude stops when the shot is ready. A souvenir can stay through the fight. */
  play(
    until: number,
    action: (p: number) => void,
    souvenir?: (p: number, seconds: number) => void,
  ) {
    const { actor, layer } = this;
    return {
      /** @hot */
      update(p: number, seconds: number) {
        layer.visible = p < 1;
        if (layer.visible) {
          actor.view.visible = p < until;
          if (actor.view.visible) actor.flail(p * 2.17);
          action(p);
        }
        souvenir?.(p, seconds);
      },
    };
  }
}

/** Cut one moving part out of the headliner's painted sheet. */
export function headlinerPiece(
  art: FuryArt,
  actor: BossActor,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  return new Sprite(art.frame(headlinerPath(actor), x, y, w, h));
}
