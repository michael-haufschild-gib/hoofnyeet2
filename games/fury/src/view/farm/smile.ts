import { Container, Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import type { Layout } from '../stage';

const LAND = 0.17;
const TEETH = 40;
const TURN = 2.39996323;

/** The smile travels up from the actual kill. The next swing knocks the expensive half loose. */
export class HollywoodSmile {
  readonly view = new Container({ label: 'dental work', visible: false });
  private readonly jaw = new Container({ label: 'before and after' });
  private readonly stamp;
  private readonly model;
  private readonly wreck;
  private readonly teeth;
  private opened: number | null = null;
  private closed: number | null = null;
  private side: Side = 1;
  private from = 0;
  private done = false;

  constructor(art: FuryArt) {
    this.view.addChild(this.jaw);
    this.model = stuntProp(art, 'veneers', this.jaw, 0, 240, 'the good teeth');
    this.wreck = stuntProp(art, 'veneers', this.jaw, 1, 240, 'the real teeth');
    this.wreck.visible = false;
    this.stamp = stuntProp(art, 'veneers', this.jaw, 2, 240, 'hoofprint');
    this.stamp.rotation = -0.38;
    const chip = art.cutout('veneers', 3);
    this.teeth = Array.from({ length: TEETH }, (_, i) => {
      const tooth = this.view.addChild(new Sprite(chip));
      tooth.anchor.set(0.5);
      tooth.visible = false;
      const a = i * TURN;
      const speed = 0.44 + (i % 7) * 0.18;
      return { tooth, x: Math.cos(a) * speed, y: Math.sin(a) * speed - 0.42 };
    });
  }

  /** Only the first face gets the glass, even on a double. */
  show(time: number, side: Side, x: number) {
    if (this.opened !== null) return;
    this.opened = time;
    this.from = x;
    this.side = side;
  }

  /** Simultaneous hooves are one pose. Give the grin at least one readable frame before it breaks. */
  hit(time: number) {
    if (this.opened === null || this.closed !== null || time <= this.opened)
      return;
    this.closed = Math.max(time, this.opened + 0.265);
  }

  private shatter(age: number, unit: number) {
    for (let i = 0; i < this.teeth.length; i++) {
      const chip = this.teeth[i];
      if (!chip) continue;
      const t = age - 0.006 * (i % 6);
      const tooth = chip.tooth;
      tooth.visible = t >= 0 && t < 0.54;
      if (!tooth.visible) continue;
      const fly = 1 - Math.exp(-3 * t);
      tooth.position.set(
        unit * (chip.x * fly * 346 - ((i % 10) - 4.5) * 9),
        unit * (49 + chip.y * fly * 211 + t * t * 914),
      );
      tooth.rotation = i + chip.x * t * 18;
      const size = unit * (0.035 + (i % 4) * 0.009);
      tooth.scale.set(size * Math.cos(t * 18 + i), size);
      tooth.alpha = Math.min(1, (0.54 - t) * 8);
    }
  }

  /** A single edge for the sound, even across a skipped frame. */
  frame(time: number, layout: Layout) {
    if (this.opened === null || this.done) return false;
    const age = time - this.opened;
    const crack = this.closed === null ? -1 : time - this.closed;
    const hit = crack >= 0 && !this.wreck.visible;
    if (crack >= 0.58) {
      this.done = true;
      this.view.visible = false;
      return false;
    }
    const { width, cx, ground, lane, zoom } = layout;
    const unit = Math.min(width * 0.31, lane * 0.49, 197 * zoom) / 240;
    const fly = ease.outQuad((age - 0.05) / (LAND - 0.05));
    const wet = ease.outCubic((age - LAND) / 0.09);
    const thump = 1 - ease.outQuad(Math.abs(age - LAND) / 0.104);
    const creep = ease.smoothstep((age - 0.38) / 0.86);
    const leave = ease.smoothstep(crack / 0.44);
    const x = cx + this.from * zoom;
    const aim = cx + this.side * (width * 0.5 - unit * (119 - 36 * creep));
    this.view.position.set(
      x + (aim - x) * fly,
      ground -
        49 * zoom +
        (lane * 0.72 - ground + 49 * zoom) * fly -
        39 * zoom * Math.sin(fly * Math.PI),
    );
    this.view.visible = age >= 0.05;
    this.jaw.visible = leave < 1;
    this.jaw.rotation =
      this.side *
      (0.46 * (1 - fly) - 0.17 - wet * 0.12 - 0.08 * creep + 0.8 * leave);
    this.jaw.y = (26 * creep + 209 * leave) * unit;
    this.jaw.alpha = 1 - leave;
    const scale = unit * (0.33 + fly * 0.67 - 0.21 * creep);
    this.jaw.scale.set(scale * (1 + 0.28 * thump), scale * (1 - thump * 0.33));
    this.model.visible = crack < 0;
    this.wreck.visible = crack >= 0;
    this.stamp.visible = age >= LAND;
    this.stamp.scale.set(0.73 + 0.28 * (1 - wet));
    this.stamp.alpha = 0.86 - wet * 0.42;
    this.stamp.y = -14 + 29 * wet;
    if (crack >= 0) this.shatter(crack, unit);
    return hit;
  }
}
