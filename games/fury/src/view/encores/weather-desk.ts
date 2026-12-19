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

function warning() {
  return new Graphics()
    .poly([-6, -21, 6, -21, 3, 0, -3, 0])
    .fill(0xffdb42)
    .stroke({ width: 2.3, color: 0x3a0f2a })
    .circle(0, 7, 4.1)
    .fill(0xffdb42)
    .stroke({ width: 2.3, color: 0x3a0f2a });
}

/** Leah wags a warning finger, yanks it back before the peck and plants it on her forehead. */
export class WeatherDesk {
  private readonly view = new Container({ label: 'weather desk' });
  private readonly bust = new Container({ label: 'Leah' });
  private readonly head = new Container({ label: 'headset' });
  private readonly calm: Sprite;
  private readonly aghast: Sprite;
  private readonly hand: Sprite;
  private readonly forearm = sleeve();
  private readonly button: Sprite;
  private readonly alert = warning();
  private readonly plunger = new Graphics()
    .poly([-14, 0, -32, -10, -30, -14])
    .fill(0xffe270)
    .stroke({ width: 1.2, color: 0x3d1530 })
    .poly([16, -6, 25, -19, 30, -15])
    .fill(0xffe270)
    .stroke({ width: 1.2, color: 0x3d1530 });
  keyX = 0;
  keyY = 0;

  constructor(art: FuryArt, layer: Container) {
    layer.addChild(this.view);
    this.view.addChild(this.bust);
    stuntProp(art, 'orbital', this.bust, 0, 73, 'flight suit');
    this.bust.addChild(this.head);
    this.calm = stuntProp(art, 'orbital', this.head, 1, 84, 'sceptic');
    this.aghast = stuntProp(art, 'orbital', this.head, 2, 84, 'horrified');
    this.calm.anchor.set(0.34, 0.81);
    this.aghast.anchor.set(0.34, 0.81);
    this.bust.addChild(this.forearm);
    this.hand = stuntProp(art, 'orbital', this.bust, 3, 55, 'stop');
    this.hand.anchor.set(0.51, 0.89);
    this.view.addChild(consoleRail(), this.alert, this.plunger);
    this.button = stuntProp(art, 'orbital', this.view, 7, 66, 'panic button');
    this.button.anchor.set(67 / 144, 136 / 144);
    this.button.position.set(0, 25);
  }

  private warn(t: number, alarm: number, palm: number, tap: number) {
    const wag = Math.sin(56 * t);
    const flinch = alarm * (1 - ease.smoothstep((t - 0.37) / 0.17));
    const wave = 0.24 * wag * (1 - palm);
    const hand = this.hand;
    hand.position.set(
      -30 - 5 * flinch + 16 * palm,
      -6 - 11 * alarm - 12 * palm - 4 * tap + 3 * wave,
    );
    hand.rotation = -0.24 + wave + 0.32 * flinch + 0.71 * palm;
    const elbowX = -17;
    const elbowY = 5;
    this.forearm.position.set(elbowX, elbowY);
    this.forearm.rotation = Math.atan2(hand.y - elbowY, hand.x - elbowX);
    this.forearm.scale.x = Math.hypot(hand.y - elbowY, hand.x - elbowX) / 30;
    this.alert.visible = flinch > 0;
    this.alert.position.set(21 - 8 * flinch, -63 - 12 * flinch);
    this.alert.rotation = -0.32 + 0.2 * wag;
    this.alert.scale.set(flinch);
  }

  /** Track the real button cap through its short throw. Only the beak gets down this far. @hot */
  pose(t: number, x: number, y: number, scale: number, tap: number) {
    const enter = ease.outBack(t / 0.11);
    const leave = ease.inQuad((t - 0.88) / 0.12);
    const startled = ease.outBack((t - 0.184) / 0.104);
    const shame = ease.smoothstep((t - 0.575) / 0.142);
    const bob = Math.sin(28 * t);
    this.view.position.set(
      x + 45 * (1 - enter) + 36 * leave,
      y + 24 * (1 - enter) + 32 * leave,
    );
    this.view.scale.set(scale);
    this.view.alpha = ease.outQuad(t / 0.068) * (1 - leave);
    this.bust.position.set(
      64 + 7 * startled - 4 * shame,
      1 - 4 * startled + 3 * shame + 2 * bob,
    );
    this.bust.rotation =
      0.11 * startled - 0.2 * shame - 0.07 * tap + 0.025 * bob;
    this.head.position.set(-7 + 5 * startled, -20 - 4 * startled + 7 * shame);
    this.head.rotation = 0.07 * bob + 0.25 * startled - 0.64 * shame;
    this.aghast.visible = t >= 0.201 && t < 0.723;
    this.calm.visible = !this.aghast.visible;
    this.warn(t, startled, shame, tap);
    const press =
      ease.outQuad((t - FORECAST.peck) / 0.04) -
      ease.smoothstep((t - 0.288) / 0.076);
    const height = 66 - 17 * press;
    this.button.setSize(66 + 6 * press, height);
    const cap = this.button.y - ((136 - 62) * height) / 144;
    this.plunger.position.set(0, cap);
    this.plunger.scale.set(0.8 + press * 0.7);
    this.plunger.alpha = press;
    this.keyX = this.view.x;
    this.keyY = this.view.y + scale * cap;
  }
}

function claw() {
  return new Graphics()
    .poly([-2, 0, 2, 0, 2, 10, 9, 15, 2, 14, -1, 18, -2, 14, -8, 16, -2, 10])
    .fill(0xf3ab28)
    .stroke({ width: 2, color: 0x34172d });
}

/** One foil hat all the way from the red switch to the yolk of the planet. */
export class ButtonPecker {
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
    this.toe.position.set(16, 37);
    this.heel.position.set(31, 37);
    const bird = stuntProp(art, 'orbital', this.view, 11, 99, 'conspiracist');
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
    this.eyelid.visible = egg > 0.8 || t >= 0.829;
    const bead = ease.linear((t - 0.764) / 0.184);
    this.sweat.visible = bead > 0 && bead < 1;
    this.sweat.position.set(45 + 6 * bead, -19 + 31 * bead * bead);
    this.sweat.rotation = -0.46 + 0.69 * bead;
    this.sweat.scale.set(4 * bead * (1 - bead));
  }

  /** Pin one claw to the live hinge as the foil hat hangs in shame. @hot */
  private perch(t: number, panel: Sprite) {
    const hop = ease.smoothstep((t - 0.623) / 0.15);
    if (hop <= 0) return;
    const seat = this.seat;
    const nail = this.nail;
    seat.x = (0.82 - panel.anchor.x) * panel.texture.width;
    seat.y = (0.28 - panel.anchor.y) * panel.texture.height;
    nail.x = 0;
    nail.y = 13;
    this.layer.toLocal(seat, panel, seat);
    this.layer.toLocal(nail, this.toe, nail);
    this.view.x += (seat.x - nail.x) * hop;
    this.view.y += (seat.y - nail.y) * hop - 79 * hop * (1 - hop);
  }

  /** Lunge, bottom out the switch, recoil straight into the globe and hatch red-faced. @hot */
  pose(
    t: number,
    desk: WeatherDesk,
    earth: Container,
    tap: number,
    panel: Sprite,
    sizeAtDesk: number,
  ) {
    const peck = ease.inCubic((t - 0.123) / (FORECAST.peck - 0.123));
    const push = ease.smoothstep((t - FORECAST.peck) / 0.039);
    const launch = ease.linear((t - 0.288) / 0.191);
    const arc = 4 * launch * (1 - launch);
    const recoil = push * (1 - ease.outQuad(launch * 4));
    const shame = ease.outQuad((t - 0.804) / 0.104);
    const hatch = ease.outBack((t - 0.59) / 0.15);
    const egg = ease.smoothstep((t - 0.397) / 0.071) * (1 - hatch);
    const bob = Math.sin(t * 27);
    const lean = (1 - peck) * sizeAtDesk;
    const x = desk.keyX - (10 + 5 * bob) * lean;
    const y = desk.keyY - (28 + 8 * bob) * lean;
    const landX = earth.x + 18 * (1 - egg);
    const landY = earth.y + 4 - 17 * hatch + 12 * shame + 3 * bob - 8 * tap;
    this.view.position.set(
      x + (landX - x) * launch,
      y + (landY - y) * launch - 47 * arc,
    );
    const size =
      (0.72 + 0.28 * ease.outQuad(t / 0.09)) *
      (1 - 0.88 * egg) *
      (sizeAtDesk + (1 - sizeAtDesk) * launch);
    this.view.scale.set(
      -size * (1 + 0.19 * recoil),
      size * (1 - 0.19 * recoil + 0.05 * bob),
    );
    this.view.rotation =
      -0.16 + 0.91 * peck - 7.09 * launch + 0.4 * shame + 0.09 * bob;
    this.view.alpha =
      ease.linear(t / 0.065) *
      (1 - ease.inQuad((t - 0.914) / 0.086)) *
      (1 - ease.smoothstep((egg - 0.36) / 0.49));
    this.regret(t, egg, tap);
    this.perch(t, panel);
  }
}
