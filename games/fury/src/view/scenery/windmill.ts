import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { FlywheelHen, millPart } from './sails';

/** Local 144px mill model. The weathercock twitches as the sails pick up speed. */
export class Windmill {
  readonly view = new Container({ label: 'borrowed farm' });
  private readonly tower = new Container({ label: 'mill' });
  readonly axle = new Container({ label: 'axle' });
  readonly rotor = new Container({ label: 'capstan' });
  readonly hen: FlywheelHen;
  driven = false;
  private readonly vane = new Container({ label: 'weathercock' });
  private readonly arrow = new Container();
  private readonly rooster: Sprite;

  constructor(art: FuryArt) {
    this.hen = new FlywheelHen(art);
    const shade = new Graphics()
      .ellipse(-5, 105, 72, 8)
      .fill({ color: 0x3a641f, alpha: 0.15 })
      .ellipse(-6, 104, 51, 5)
      .fill({ color: 0x36391b, alpha: 0.33 });
    const paint = millPart(art, 0, 77, 34);
    this.axle.scale.x = 0.94;
    for (let i = 0; i < 4; i++) {
      const sail = millPart(art, 1, 72, 145);
      sail.rotation = (i * Math.PI) / 2;
      sail.scale.set(0.71, 0.82);
      this.rotor.addChild(sail);
    }
    const hub = millPart(art, 2);
    hub.scale.set(0.17);
    this.axle.addChild(this.rotor, hub, this.hen.view);
    this.tower.addChild(shade, paint, this.axle);
    const post = millPart(art, 5, 72, 138);
    post.scale.set(0.68);
    this.rooster = millPart(art, 3, 62, 136);
    this.rooster.scale.set(-0.58, 0.58);
    this.rooster.position.set(7, -1.7);
    this.arrow.y = -66;
    this.arrow.addChild(millPart(art, 4, 74, 71), this.rooster);
    this.vane.addChild(post, this.arrow);
    this.view.addChild(this.tower, this.vane);
  }

  /** Move the mill along the ridge into the open space between the accident board and barn on narrow crops. */
  fit(w: number, h: number, visible: number, air: number) {
    const gap = 0.079 + 0.083 * ease.smoothstep((visible - 0.42) / 0.48);
    const x = 0.5 - gap * visible;
    const size = Math.min(air / 271, ((0.82 + visible * 0.33) * h) / 912);
    this.tower.scale.set(size);
    this.tower.position.set(x * w, 0.656 * h - 105 * size);
    this.vane.position.set(0.625 * w, 0.596 * h);
    this.vane.scale.set((0.3 * h) / 912);
  }

  /** The chicken catches the lowest sail on alternate turns, even through a hitch. */
  frame(t: number) {
    const wind =
      t * 1.34 - 0.27 * Math.sin(t * 1.37) - 0.17 * Math.sin(2.57 * t);
    const angle = wind + Math.PI * 3;
    if (!this.driven) this.rotor.rotation = angle;
    if (this.hen.view.visible) this.hen.frame(this.rotor.rotation, t);
    this.arrow.scale.x = Math.tanh(3.2 * Math.cos(t * 0.92 + 0.5));
    this.arrow.rotation = 0.052 * Math.sin(t * 2.93);
    this.rooster.rotation =
      0.095 * Math.sin(t * 4.1) - 0.22 * Math.max(0, Math.sin(t * 2.3));
  }
}
