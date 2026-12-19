import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { FORECAST } from '../../sim/types/special';

function consoleRail() {
  return new Graphics()
    .poly([-27, 20, 109, 20, 99, 31, -18, 31])
    .fill(0x404866)
    .stroke({ width: 3, color: 0x30132b })
    .poly([-27, 20, 109, 20, 105, 25, -23, 25])
    .fill(0xedb543)
    .poly([33, 24, 90, 24, 87, 30, 36, 30])
    .fill(0x252441)
    .roundRect(40, 25, 24, 3, 1)
    .fill(0xfd6644)
    .roundRect(68, 25, 13, 3, 1)
    .fill(0x67d9ff);
}

function sleeve() {
  return new Graphics()
    .roundRect(-3, -9, 38, 18, 9)
    .fill(0x9e8ba0)
    .stroke({ width: 2.5, color: 0x30132b })
    .roundRect(-2, -7, 35, 12, 6)
    .fill(0xfff2dd)
    .roundRect(8, -7, 4, 12, 2)
    .fill(0xc9bec2)
    .roundRect(19, -7, 4, 12, 2)
    .fill(0xc9bec2);
}

/** Avi hits the switch, loses his hat in the exhaust, then gives the hatchling a thumbs-up. */
export class WeatherDesk {
  private readonly view = new Container({ label: 'weather desk' });
  private readonly bust = new Container({ label: 'flight deck' });
  private readonly head = new Container({ label: 'Avi' });
  private readonly calm: Sprite;
  private readonly grin: Sprite;
  private readonly gale: Sprite;
  private readonly hat: Sprite;
  private readonly fist: Sprite;
  private readonly thumb: Sprite;
  private readonly forearm = sleeve();
  private readonly button: Sprite;
  private readonly plunger = new Graphics()
    .poly([-14, 0, -32, -10, -30, -14])
    .fill(0xffe270)
    .stroke({ width: 1.2, color: 0x3d1530 })
    .poly([16, -6, 25, -19, 30, -15])
    .fill(0xffe270)
    .stroke({ width: 1.2, color: 0x3d1530 });

  constructor(art: FuryArt, layer: Container) {
    layer.addChild(this.view);
    this.view.addChild(this.bust);
    const part = (i: number, h: number, label: string) =>
      stuntProp(art, 'orbital', this.head, i, h, label);
    stuntProp(art, 'orbital', this.bust, 4, 92, 'flight suit');
    this.bust.addChild(this.head);
    this.calm = part(0, 86, 'target acquired');
    this.grin = part(1, 89, 'fire at will');
    this.gale = part(2, 108, 'blast face');
    // Register the lenses of the spectacles. The wind takes a full third of the last cell.
    this.calm.anchor.set(47 / 144, 69 / 144);
    this.grin.anchor.set(32 / 144, 64 / 144);
    this.gale.anchor.set(28 / 144, 64 / 144);
    this.hat = part(3, 99, 'flight hat');
    this.hat.anchor.set(0.48, 0.704);
    this.view.addChild(this.forearm, consoleRail());
    this.button = stuntProp(art, 'orbital', this.view, 7, 72, 'panic button');
    this.button.anchor.set(0.5, 121 / 144);
    this.button.y = 25;
    this.fist = stuntProp(art, 'orbital', this.view, 5, 58, 'knuckles');
    this.fist.anchor.set(44 / 144, 100 / 144);
    this.thumb = stuntProp(art, 'orbital', this.view, 6, 59, 'all clear');
    this.thumb.anchor.set(49 / 144, 107 / 144);
    this.view.addChild(this.plunger);
  }

  /** Keep the arm connected to the wrist while the knuckles follow the moving cap. @hot */
  private slam(t: number, tap: number, recoil: number) {
    const press =
      ease.outQuad((t - FORECAST.press) / 0.04) -
      ease.smoothstep((t - 0.288) / 0.066);
    const height = 72 - 22 * press;
    this.button.setSize(72 + 5 * press, height);
    const cap = this.button.y - (81 * height) / 144;
    this.plunger.position.set(0, cap);
    this.plunger.scale.set(0.76 + press * 0.78);
    this.plunger.alpha = press;
    const wind = ease.outQuad(t / 0.129);
    const down = ease.inCubic((t - 0.13) / (FORECAST.press - 0.13));
    const up = ease.outBack((t - 0.306) / 0.135);
    const wave = ease.outBack((t - 0.722) / 0.113);
    const hand = t < 0.737 ? this.fist : this.thumb;
    this.fist.visible = hand === this.fist;
    this.thumb.visible = !this.fist.visible;
    const reach =
      24 * (wind * (1 - down * down * down) + up * (1 - 0.75 * wave));
    hand.position.set(
      (1 - down) * (4 + 12 * wind) + up * (11 + 9 * recoil) - wave * 11 - reach,
      cap -
        (1 - down) * (16 + 41 * wind) -
        up * (16 + 11 * recoil + tap * 5) -
        wave * 15,
    );
    hand.rotation =
      (1 - down) * (0.68 * wind - 0.25) +
      up * (0.29 * recoil - 0.21) +
      wave * (0.26 + 0.17 * Math.sin(57 * t));
    const cuffX = hand.x + 25 * Math.cos(hand.rotation);
    const cuffY = hand.y + 25 * Math.sin(hand.rotation);
    const dx = cuffX - this.bust.x + 29;
    const dy = cuffY - this.bust.y + 9;
    this.forearm.position.set(this.bust.x - 29, this.bust.y - 9);
    this.forearm.rotation = Math.atan2(dy, dx);
    this.forearm.scale.x = Math.hypot(dy, dx) / 30;
  }

  /** The blast bends the pilot, catches his hat a beat later and throws his beard sideways. @hot */
  pose(t: number, x: number, y: number, scale: number, tap: number) {
    const enter = ease.outBack(t / 0.128);
    const leave = ease.inQuad((t - 0.906) / 0.094);
    const shove =
      ease.outQuad((t - 0.185) / 0.066) *
      (1 - ease.smoothstep((t - 0.26) / 0.085));
    const recoil =
      ease.outBack((t - FORECAST.fire) / 0.09) *
      (1 - ease.smoothstep((t - 0.65) / 0.112));
    const toss = ease.linear((t - 0.364) / 0.366);
    const lift = 4 * toss * (1 - toss);
    const bob = Math.sin(28 * t);
    this.view.position.set(
      x + 45 * (1 - enter) + 76 * leave,
      y + 18 * (1 - enter) + 25 * leave,
    );
    this.view.scale.set(scale);
    this.view.alpha = ease.outQuad(t / 0.061) * (1 - leave);
    this.bust.position.set(
      67 - 6 * shove + 4 * recoil,
      -4 + 5 * shove - 3 * recoil + 1.8 * bob,
    );
    this.bust.rotation = -0.15 * shove + 0.097 * recoil - 0.052 * tap;
    this.head.position.set(
      -20 - 2 * shove + 3 * recoil,
      -49 + 4 * shove - 3 * recoil,
    );
    this.head.rotation =
      0.038 * bob - 0.22 * shove + 0.14 * recoil - 0.109 * tap;
    this.calm.visible = t < 0.164;
    this.gale.visible = t >= FORECAST.fire && t < 0.691;
    this.grin.visible = !this.calm.visible && !this.gale.visible;
    this.hat.position.set(14 + 14 * lift, -21 - 11 * lift - 3 * tap);
    this.hat.rotation = -0.038 + 0.33 * lift + 0.13 * recoil * Math.sin(t * 49);
    this.slam(t, tap, recoil);
  }
}

function claw() {
  return new Graphics()
    .poly([-2, 0, 2, 0, 2, 10, 9, 15, 2, 14, -1, 18, -2, 14, -8, 16, -2, 10])
    .fill(0xf3ab28)
    .stroke({ width: 2, color: 0x34172d });
}

/** One foil hat survives the end of the world. */
export class Hatchling {
  private readonly view = new Container({ label: 'tinfoil chicken' });
  private readonly layer: Container;
  private readonly nail = { x: 0, y: 0 };
  private readonly seat = { x: 0, y: 0 };
  private readonly toe = claw();
  private readonly heel = claw();
  private readonly blush = new Graphics()
    .ellipse(0, 0, 8, 4.6)
    .fill(0xf65151)
    .moveTo(-5, 2)
    .lineTo(-2, -2)
    .moveTo(0, 2)
    .lineTo(3, -2)
    .stroke({ width: 1.9, color: 0xffad81 });
  private readonly eyelid = new Graphics()
    .ellipse(0, 0, 6.8, 5.8)
    .fill(0x754632)
    .stroke({ width: 1.8, color: 0x2c1421 })
    .moveTo(-6, -2)
    .quadraticCurveTo(0, 4, 6, -1)
    .stroke({ width: 2.1, color: 0x271026 });
  private readonly sweat = new Graphics()
    .moveTo(0, -9)
    .quadraticCurveTo(10, 6, 1, 6)
    .quadraticCurveTo(-8, 5, 0, -9)
    .fill(0x70dcef)
    .stroke({ width: 1.7, color: 0x332340 })
    .ellipse(-1, 1, 1, 3)
    .fill(0xffffff);

  constructor(art: FuryArt, layer: Container) {
    this.layer = layer;
    layer.addChild(this.view);
    this.view.addChild(this.toe, this.heel);
    this.toe.label = 'guilty claw';
    this.toe.position.set(16, 34);
    this.heel.position.set(31, 34);
    const bird = stuntProp(art, 'orbital', this.view, 15, 92, 'conspiracist');
    bird.anchor.set(38 / 144, 69 / 144);
    this.blush.label = 'red cheeks';
    this.blush.position.set(26, 5);
    this.eyelid.position.set(20, -3);
    this.view.addChild(this.eyelid, this.blush, this.sweat);
  }

  private regret(t: number, egg: number, tap: number) {
    const kick =
      Math.sin(58 * t) * (1 - 0.87 * ease.smoothstep((t - 0.694) / 0.078));
    this.toe.rotation = 0.32 + 0.78 * kick + 0.4 * tap;
    this.heel.rotation = -0.33 - 0.81 * kick;
    this.blush.alpha = ease.outQuad((t - FORECAST.hatch) / 0.084);
    this.eyelid.visible = egg > 0.8 || t >= 0.809;
    this.eyelid.y = -5 + 2 * ease.smoothstep((t - 0.809) / 0.046);
    const bead = ease.linear((t - 0.764) / 0.184);
    this.sweat.visible = bead > 0 && bead < 1;
    // The tear keeps falling while the chicken swings upside down.
    const turn = this.view.rotation;
    const drop = 34 * bead * bead;
    this.sweat.position.set(
      40 - Math.sin(turn) * drop,
      -11 + Math.cos(turn) * drop,
    );
    this.sweat.rotation = turn - 0.46 + 0.69 * bead;
    this.sweat.scale.set(4 * bead * (1 - bead));
  }

  /** Catch the painted end of the solar panel with one claw. @hot */
  private perch(t: number, panel: Sprite) {
    const hop = ease.smoothstep((t - 0.623) / 0.15);
    if (hop <= 0) return;
    const seat = this.seat;
    const nail = this.nail;
    seat.x = (0.88 - panel.anchor.x) * panel.texture.width;
    seat.y = (0.72 - panel.anchor.y) * panel.texture.height;
    nail.x = 0;
    nail.y = 13;
    this.layer.toLocal(seat, panel, seat);
    this.layer.toLocal(nail, this.toe, nail);
    this.view.x += (seat.x - nail.x) * hop;
    this.view.y += (seat.y - nail.y) * hop - 46 * hop * (1 - hop);
  }

  /** The chicken was inside the planet all along. It claws its way out and grabs a solar panel. @hot */
  pose(t: number, earth: Container, tap: number, panel: Sprite, scale: number) {
    const hatch = ease.outBack((t - FORECAST.split - 0.021) / 0.163);
    const bob = Math.sin(27 * t);
    this.view.visible = t > FORECAST.split;
    this.view.position.set(
      earth.x + 17 * scale * hatch,
      earth.y + scale * (7 + 10 * hatch + 3 * bob - 7 * tap),
    );
    const size = scale * (0.21 + 0.76 * hatch);
    this.view.scale.set(-size, size * (1 + 0.05 * bob));
    // The foil hat sweeps outside the wing, then gravity catches the toe.
    const roll = ease.smoothstep((t - 0.602) / 0.196);
    const swing = ease.smoothstep((t - 0.757) / 0.19);
    this.view.rotation =
      0.41 * (1 - hatch) +
      0.072 * bob -
      3.06 * roll +
      1.9 * swing * (1 - swing);
    this.view.alpha =
      ease.outQuad((t - FORECAST.split - 0.021) / 0.085) *
      (1 - ease.smoothstep((t - 0.88) / 0.069));
    this.regret(t, 1 - hatch, tap);
    this.perch(t, panel);
  }
}
