import { Container, Point, Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { Debris } from '../../openers/debris';
import { costumePath } from '../../players/program';
import { midwayArc } from '../midway/mechanism';
import type { RidgeFrame } from '../showground/ridge';
import { ventImpulse } from '../vents/marks';

const DROP = 0.519;
const EXIT = 0.42;

class Crystal {
  private readonly half;
  private readonly side;
  constructor(layer: Container, art: FuryArt, side: Side) {
    this.side = side;
    const x = side === 1 ? 216 : 144;
    this.half = new Sprite(art.frame(costumePath('lastbell'), x, 144, 72, 144));
    this.half.label = 'broken crystal';
    this.half.anchor.set(side === 1 ? 0 : 1, 0.5);
    layer.addChild(this.half);
  }

  /** Split along the stem. The two arms hang clear of the mouth for the last note. @hot */
  split(age: number, exit: number) {
    const shatter = ease.outCubic((age + 0.035) / 0.16);
    const ring = shatter * Math.sin(age * 25) * (1 - ease.linear(age / 0.55));
    const sway = 0.058 * Math.sin(age * 6 + this.side);
    const side = this.side;
    const away = ease.linear(exit / EXIT);
    const shift = 42 * shatter + ring * 4 + away * 155;
    this.half.position.set(
      side * shift,
      shatter * (11 + side * 4) + ring * 7 + away * (away * 347 - 159),
    );
    this.half.rotation =
      side * ((0.67 + sway) * shatter + 0.24 * ring + away * 6);
    this.half.scale.set(1 - ease.smoothstep((away - 0.79) / 0.21));
  }
}

function diamonds(layer: Container, art: FuryArt) {
  const bits = new Debris(layer);
  const jewel = art.frame(costumePath('lastbell'), 146, 224, 12, 24);
  for (let i = 0; i < 7; i++) {
    const dx = i % 2 === 0 ? -1 : 1;
    bits.toss(
      jewel,
      'shower of diamonds',
      i * 0.012,
      0.38 + 0.012 * i,
      18 + 2 * i,
      dx * (46 + 19 * i),
      -216 - i * 17,
      401 + i * 10,
      dx * (7 + i),
    );
  }
  return bits;
}

/** Follow the live head slot across lunges and resizes until the two halves fly apart. */
export class FallenLight {
  private readonly stage;
  private readonly lamp = new Container({ label: 'opera wreck' });
  private readonly left;
  private readonly right;
  private readonly pieces;
  private readonly pin = new Point();
  private chin: Container | null = null;
  private neck: Container | null = null;
  private drop: number | null = null;
  private dismissal: number | null = null;
  private landed = false;
  private size = 1;

  constructor(stage: RidgeFrame, layer: Container, art: FuryArt) {
    this.stage = stage;
    layer.addChild(this.lamp);
    this.left = new Crystal(this.lamp, art, -1);
    this.right = new Crystal(this.lamp, art, 1);
    this.pieces = diamonds(stage.flight, art);
  }

  release(seconds: number, body: Container) {
    if (this.drop !== null) return;
    const chin = body.getChildByLabel('face', true);
    if (!chin) return;
    this.chin = chin;
    this.neck = body;
    this.drop = seconds;
  }

  age(seconds: number) {
    return this.drop === null ? -1 : seconds - this.drop;
  }

  curtain(seconds: number) {
    this.dismissal = Math.max(
      seconds + 0.07,
      (this.drop ?? seconds) + DROP + 0.147,
    );
    return this.dismissal - seconds + 0.095;
  }

  /** @hot */
  private follow() {
    if (!this.chin || !this.neck || this.neck.destroyed || this.chin.destroyed)
      return;
    this.stage.locate(this.pin, this.chin, 0, -38);
    this.size = this.stage.front * this.neck.scale.y * 1.21;
  }

  /** @hot */
  private impact(age: number) {
    if (!this.landed && age >= 0) {
      this.stage.release(this.pin);
      this.landed = true;
    }
    if (this.landed) {
      const at = this.stage.contact;
      this.pieces.update(age, at.x, at.y);
    }
  }

  /** @hot */
  frame(x: number, y: number, sway: number, drop: number, seconds: number) {
    const exit = this.dismissal === null ? -1 : seconds - this.dismissal;
    const age = drop - DROP;
    const k = ease.linear(drop / DROP);
    const panel = this.lamp;
    panel.visible = exit < EXIT;
    if (!panel.visible) {
      if (this.landed) this.pieces.update(1, 0, 0);
      this.landed = false;
      return;
    }
    if (drop >= 0) {
      if (panel.parent !== this.stage.flight) this.stage.flight.addChild(panel);
      this.follow();
      this.impact(age);
    }
    const move = ease.smoothstep(k * 1.46);
    const skip = midwayArc(k, 1);
    const high = Math.max(34, Math.min(104, y - this.stage.roof - 59));
    const latch = ventImpulse(age, -0.05, 0.055, 0.19);
    const width = 0.84 + (this.size - 0.84) * k;
    panel.position.set(
      x + (this.pin.x - x) * move,
      y + (this.pin.y - y) * k * k - high * skip,
    );
    panel.scale.set(width * (1 + 0.23 * latch), width * (1 - 0.31 * latch));
    panel.rotation = (1 - k) * sway + 0.43 * skip;
    this.left.split(age, exit);
    this.right.split(age, exit);
  }
}
