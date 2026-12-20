import { Container, Sprite, type Texture } from 'pixi.js';
import { ease, type Tier } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import { flungActor, type Remains, type TicketHolder } from '../players/fall';
import { RubberDuck, type Breaststroke } from './float';
import type { MidwaySheet } from '../scenery/midway/pages';

function rise(seconds: number) {
  return seconds * (213 + 1080 * seconds);
}

/** A single live victim. The duck does the rescue backwards, dragging it UP by the feet. */
export class FlumeRocket {
  readonly view = new Container({ label: 'bubble rocket', visible: false });
  private ticket: TicketHolder | null = null;
  private readonly trail: Sprite[] = [];
  private float: RubberDuck;
  private from = { x: 0, y: 0, width: 0, height: 0, turn: 0 };

  private x = 0;
  private y = 0;
  private spin = 0;
  private drift = 0;
  private at = -1;
  private side: Side = 1;
  private high = 0;

  constructor(bubble: Texture, sheet: MidwaySheet) {
    for (let i = 0; i < 11; i++) {
      const pearl = new Sprite(bubble);
      pearl.anchor.set(0.5);
      pearl.label = 'jet bubble';
      pearl.visible = false;
      this.trail.push(this.view.addChild(pearl));
    }
    this.float = new RubberDuck(sheet);
    this.view.addChild(this.float.view);
  }

  launch(
    remains: Remains,
    side: Side,
    time: number,
    span: number,
    dock: Breaststroke | null,
  ) {
    const sprite = flungActor(remains);
    this.view.addChildAt(sprite, this.trail.length);
    this.ticket = { sprite, player: remains.player };
    this.x = sprite.x;
    this.y = sprite.y;
    this.spin = sprite.rotation;
    this.high = remains.height;
    this.at = time;
    this.side = side;
    this.drift = side * Math.min(77, Math.max(0, span - Math.abs(this.x) - 46));
    this.view.visible = true;
    if (dock) this.float = dock.transfer(this.view, this.float);
    const source = this.float.view;
    source.label = 'rescue duck';
    source.visible = !!dock;
    this.from.x = source.x;
    this.from.y = source.y;
    this.from.width = dock ? source.scale.x : 0;
    this.from.height = dock ? source.scale.y : 0;
    this.from.turn = dock ? source.rotation : 0;
    return this.ticket;
  }

  private horizontal(age: number) {
    return this.x + this.drift * (0.83 * age + 0.092 * Math.sin(age * 6.4));
  }

  /** Plume samples the previous positions of this body, also on a late frame or rotation. @hot */
  private wake(age: number, tier: Tier) {
    const count = tier < 2 ? this.trail.length : 5;
    for (let i = 0; i < this.trail.length; i++) {
      const pearl = this.trail[i];
      if (!pearl) continue;
      const distance = (i + 1) / count;
      const t = age - 0.31 * distance;
      pearl.visible = i < count && t >= 0;
      if (!pearl.visible) continue;
      pearl.position.set(
        this.horizontal(t) + Math.cos(i * 2.47 + age * 6) * (9 + distance * 31),
        this.y - rise(t) + this.high * 0.29,
      );
      const size = (1.54 - distance) * (i % 3 === 1 ? 0.67 : 1);
      pearl.scale.set(size * 0.9, size * 1.15);
    }
  }

  /** Preserve the actor and its ticket until it has cleared even a tall phone. @hot */
  frame(time: number, tier: Tier) {
    const body = this.ticket;
    if (!body) return;
    const t = time - this.at;
    if (t <= 0) return;
    if (t >= 1.26) {
      this.view.visible = false;
      for (const pearl of this.trail) pearl.visible = false;
      this.ticket = null;
      body.sprite.removeFromParent();
      if (body.catch) body.catch(body);
      else body.sprite.destroy();
      return;
    }
    this.wake(t, tier);
    body.player?.tumble(t, false);
    const sprite = body.sprite;
    const turn =
      this.side *
      (Math.PI * ease.smoothstep(t / 0.38) + 0.32 * Math.sin(t * 14));
    sprite.rotation = this.spin + turn;
    sprite.position.set(this.horizontal(t), this.y - rise(t));
    this.raise(sprite, t);
  }

  /** First the ring snags a foot. By the time it turns the wearer upside down the duck is steering. */
  private raise(sprite: Container, t: number) {
    const { view, head, ring } = this.float;
    const { from, high } = this;
    const k = high * 0.39;
    const hold = from.height ? 1 - ease.outQuad(t / 0.13) : 0;
    const x = sprite.x - k * Math.sin(sprite.rotation);
    const y = sprite.y + k * Math.cos(sprite.rotation);
    view.visible = !!hold || t > 0.031;
    view.position.set(x + (from.x - x) * hold, y + (from.y - y) * hold);
    const size =
      Math.min(1.72, high / 69) *
      (from.height ? 1 : ease.outQuad((t - 0.031) / 0.121));
    view.scale.set(
      size * this.side * (1 - hold) + from.width * hold,
      size * (1 - hold) + from.height * hold,
    );
    view.rotation =
      0.22 * Math.sin(12 * t) * this.side * (1 - hold) + from.turn * hold;
    ring.scale.set(1 + 0.58 * hold, 1 - 0.11 * hold);
    head.position.set(-22 - 9 * hold, -3 * hold);
    head.rotation = 0.48 * Math.cos(16 * t);
  }
}
