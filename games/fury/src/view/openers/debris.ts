import { type Container, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';

/** One short ballistic burst in the moving weapon's own axes. */
export class Debris {
  private readonly bits: {
    sprite: Sprite;
    begin: number;
    span: number;
    size: number;
    vx: number;
    vy: number;
    gravity: number;
    spin: number;
  }[] = [];

  private readonly layer: Container;

  constructor(layer: Container) {
    this.layer = layer;
  }

  /** Velocities and gravity are per flight. The caller supplies the shared launch point. */
  toss(
    texture: Texture,
    label: string,
    begin: number,
    span: number,
    size: number,
    vx: number,
    vy: number,
    gravity: number,
    spin: number,
  ) {
    const sprite = new Sprite(texture);
    sprite.label = label;
    sprite.anchor.set(0.5);
    sprite.visible = false;
    this.layer.addChild(sprite);
    this.bits.push({
      sprite,
      begin,
      span,
      size: size / Math.max(1, texture.width, texture.height),
      vx,
      vy,
      gravity,
      spin,
    });
  }

  /** A dropped frame sees the same spray, even if it skipped the moment of impact. @hot */
  update(progress: number, x: number, y: number) {
    for (const part of this.bits) {
      const { sprite, begin, span, size, vx, vy, gravity, spin } = part;
      const t = (progress - begin) / span;
      sprite.visible = t >= 0 && t < 1;
      if (!sprite.visible) continue;
      sprite.position.set(x + vx * t, y + t * (vy + gravity * t));
      sprite.rotation = t * spin;
      sprite.scale.set(size * (1 - ease.smoothstep((t - 0.69) / 0.31)));
    }
  }
}
