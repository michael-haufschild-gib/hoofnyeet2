import { Container, type Sprite, type Texture } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { Atlas } from '../../../../../../packages/render/src/index';
import type { FuryArt } from '../../art';
import { RoyalClaw } from './claw';
import { MilkOrbit } from './orbit';
import { dinnerJoint, ORBIT_PIECES, type OrbitArt } from './pieces';

const TAU = Math.PI * 2;
const LAP = 6.8;
const CART_SCALE = 0.84;
const DECK = 83;

function wheel(parent: Container, parts: OrbitArt, x: number, y: number) {
  const hub = parent.addChild(new Container({ x, y }));
  hub.scale.x = 0.83;
  return dinnerJoint(hub, parts.frame('spokes'), 0, 0, 16, 16);
}

class CheeseKing {
  readonly view = new Container({ label: 'dairy king' });
  private readonly hand: Sprite;
  private readonly tail: Sprite;
  private readonly crown: Sprite;
  private readonly front: Sprite;
  private readonly back: Sprite;
  gemX = 0;
  gemY = 0;

  constructor(parts: OrbitArt) {
    this.view.pivot.set(70, 81);
    this.view.scale.set(CART_SCALE);
    this.tail = dinnerJoint(this.view, parts.frame('curl'), 128, 98, 17, 66);
    this.hand = dinnerJoint(this.view, parts.frame('wave'), 45, 71, 38, 42);
    dinnerJoint(this.view, parts.frame('carriage'), 0, 0, 0, 0);
    this.crown = dinnerJoint(this.view, parts.frame('crown'), 96, 14, 21, 14);
    this.front = wheel(this.view, parts, 30, 130);
    this.back = wheel(this.view, parts, 108, 132);
  }

  /** Keep the gem under the pincers while the wheels are spinning in thin air. @hot */
  pose(t: number, spin: number, swing: number, lift: number, parade: number) {
    this.front.rotation = spin;
    this.back.rotation = spin;
    this.tail.rotation = Math.sin(t * 7.8) * 0.23 + 0.38 * swing;
    this.hand.rotation = Math.sin(t * 9.4) * 0.27 + 0.35 * swing;
    const toss = 35 * lift * parade;
    this.crown.y = 14 - toss;
    this.crown.rotation = 0.52 * swing * parade + 0.01 * toss;
    const cos = Math.cos(this.view.rotation) * CART_SCALE;
    const sin = Math.sin(this.view.rotation) * CART_SCALE;
    this.gemX = this.view.x + 26 * cos + (67 + toss) * sin;
    this.gemY = this.view.y + 26 * sin - (67 + toss) * cos;
  }
}

function chase(
  escort: Sprite,
  t: number,
  lead: Sprite,
  side: number,
  parade: number,
  span: number,
) {
  const curve = t * 0.85 + side;
  const wide = 795 + side * span * (423 + 195 * Math.cos(curve));
  const swoop = 362 + 94 * Math.sin(curve * 2);
  const x = lead.x + side * 165 + 19 * Math.sin(curve * 2);
  const y = lead.y - 21 + side * Math.sin(lead.rotation + 0.17) * 129;
  escort.x = wide + (x - wide) * parade;
  escort.y = swoop + (y - swoop) * parade;
  escort.rotation =
    0.14 * Math.cos(curve) +
    0.27 * side * Math.sin(curve) +
    lead.rotation * parade;
}

/** One lap of the royal cheese cart becomes a permanent, saucer-borne motorcade. */
export class RoyalHeist {
  readonly view = new Container({ label: 'Cheese Moon' });
  readonly rig = this.view.addChild(new Container({ label: 'court' }));
  private readonly left: Sprite;
  private readonly right: Sprite;
  private readonly scout: Sprite;
  private readonly shadow: Sprite;
  private readonly ship: Sprite;
  private readonly claw: RoyalClaw;
  private readonly rat: CheeseKing;
  readonly orbit: MilkOrbit;
  private rail = 1054;
  private road = this.rail - 195;

  constructor(sheet: Texture, art: FuryArt) {
    const parts = new Atlas(sheet, ORBIT_PIECES);
    this.view.once('destroyed', () => parts.destroy());
    const escort = parts.frame('escort');
    this.scout = dinnerJoint(this.rig, escort, 0, 0, 50, 42);
    this.scout.scale.set(0.6);
    this.left = dinnerJoint(this.rig, escort, 0, 0, 50, 42);
    this.right = dinnerJoint(this.rig, escort, 0, 0, 50, 42);
    this.shadow = dinnerJoint(this.rig, parts.frame('spokes'), 0, 603, 16, 16);
    this.shadow.label = 'tyre shadow';
    this.shadow.tint = 0x613322;
    this.shadow.alpha = 0.38;
    this.ship = dinnerJoint(this.rig, parts.frame('saucer'), 0, 0, 80, 64);
    this.ship.scale.set(1.16);
    this.rat = new CheeseKing(parts);
    this.rig.addChild(this.rat.view);
    this.claw = new RoyalClaw(this.rig, parts);
    this.orbit = new MilkOrbit(this.rig, art);
  }

  /** The pilot banks into the open shoulder. Leave a whole helmet inside a tall crop. */
  fitChase(visible: number, focus: number) {
    const span = (1536 * visible) / this.rig.scale.x;
    const centre = 850 + (1536 * focus - 850) / this.rig.scale.x;
    this.rail = Math.min(
      1350,
      centre + Math.min(span * 0.31, span * 0.5 - 100),
    );
    // Pay out the cable on wide stages so the king passes inside the track camera.
    this.road = Math.min(this.rail - 195, centre + Math.min(span * 0.13, 236));
  }

  /** The saucer stalks the cart. A stolen crown jerks it down for the rollicking takeover. */
  private sail(
    phase: number,
    t: number,
    rise: number,
    takeover: number,
    flip: number,
    parade: number,
    swing: number,
  ) {
    const curve = (TAU * phase) / LAP;
    const approach =
      ease.smoothstep(phase / 1.35) - ease.smoothstep((phase - 4.9) / 1.9);
    const span = 1 / this.rig.scale.x;
    const car = 860 + 128 * span * Math.cos(curve);
    const cruise =
      car + 23 + 31 * Math.sin(t * 2.3) - 247 * span * (1 - approach);
    const above = 323 + 13 * Math.sin(t * 1.93) - 85 * rise;
    const hauling =
      850 + parade * (140 * span * Math.sin(t * 1.31) + 27 * swing);
    const deck = 277 + 187 * flip + 28 * parade * Math.sin(t * 2.62);
    const bank = 0.15 * Math.cos(t * 1.31) + 0.15 * swing;
    this.ship.x = cruise + (hauling - cruise) * takeover;
    this.ship.y = above + (deck - above) * takeover;
    this.ship.rotation = bank - 0.17 - 0.34 * Math.sin(TAU * flip);
    return car;
  }

  /** Roll around the outside of the canopy, then seat both tyres on the rim. */
  private board(
    car: number,
    t: number,
    rise: number,
    takeover: number,
    flip: number,
    swing: number,
  ) {
    const sway = Math.sin(t * 3.88) - swing;
    const drive = car + rise * sway * 20;
    const hanging = 541 - 155 * rise;
    const bank = this.ship.rotation + 0.17;
    const arc = Math.sin(flip * Math.PI);
    const x = this.ship.x + 212 * arc + DECK * Math.sin(bank) * flip;
    const y =
      this.ship.y + 158 * (1 - flip) - DECK * Math.cos(bank) * flip - 99 * arc;
    const cart = this.rat.view;
    cart.x = drive + (x - drive) * takeover;
    cart.y = hanging + (y - hanging) * takeover;
    cart.rotation = 0.17 * sway * rise * (1 - takeover) + (bank - TAU) * flip;
  }

  /** The thief drags the king backwards under the opening bill before the hoist. */
  private tow(t: number, swing: number, pull: number) {
    const cart = this.rat.view;
    if (pull > 0) {
      const tug =
        68 * ease.smoothstep(t / 1.47) - 55 * ease.outBack((t - 1.44) / 0.62);
      const heave = Math.sin(t * 7.6);
      const road = Math.max(785, this.road - tug + 5 * heave);
      cart.x += (road - cart.x) * pull;
      cart.y += (541 - cart.y) * pull;
      cart.rotation *= 1 - pull;
      const ship = this.ship;
      const skid = 16 * (1 + Math.sin(t * 3.1));
      ship.x += (this.rail - skid - ship.x) * pull;
      ship.y += (499 + 5 * heave - ship.y) * pull;
      ship.rotation +=
        (1.35 + 0.08 * heave + 0.1 * swing - ship.rotation) * pull;
    }
    this.shadow.x = cart.x;
    this.shadow.scale.set(4.48 + (cart.y - 541) * 0.01, 0.24);
  }

  private snatch(
    grip: number,
    pull: number,
    t: number,
    age: number,
    takeover: number,
    swing: number,
  ) {
    const release = ease.smoothstep((age - 0.62) / 0.29);
    const attached = (grip + (1 - grip) * takeover) * (1 - release);
    const angle = Math.sin(t * 3.03) * 0.3 + swing * 0.32 + 1.27 * pull;
    const freeX = this.ship.x - Math.sin(angle) * 88;
    const freeY = this.ship.y + 78 - 59 * pull + 7 * Math.cos(3.45 * t);
    this.claw.reach(
      this.ship,
      freeX + (this.rat.gemX - freeX) * attached,
      freeY + (this.rat.gemY - freeY) * attached,
      angle * (1 - attached),
      (1 - attached) * (0.79 + 0.21 * Math.sin(t * 7.2)),
      Math.sin(t * 2.6) * 16 + swing * 17,
    );
  }

  /** The distant scout stays on patrol. Every tier keeps both escorts and the entire heist. @hot */
  frame(
    t: number,
    tier: Tier,
    age: number,
    left: number,
    right: number,
    lift: number,
    served: number,
  ) {
    const phase = t % LAP;
    const fall = t < LAP ? 4.7 : 4.05;
    const rise =
      ease.smoothstep((phase - 1.44) / 1.13) -
      ease.inQuad((phase - fall) / 0.66);
    const grip =
      ease.smoothstep((phase - 0.62) / 0.75) -
      ease.smoothstep((phase - fall - 0.01) / 0.58);
    const takeover = ease.smoothstep(age / 0.6);
    // A real hit can take over halfway through the chase, even before the hook lands.
    const pull = (1 - takeover) * ease.smoothstep((3.94 - t) / 0.8);
    const flip = ease.smoothstep((age - 0.76) / 1.23);
    const parade = ease.smoothstep((age - 1.9) / 0.73);
    const swing = right - left;
    const car = this.sail(phase, t, rise, takeover, flip, parade, swing);
    this.board(car, t, rise, takeover, flip, swing);
    this.tow(t, swing, pull);
    const loose = 5 * TAU * ease.smoothstep((phase - 1.44) / 3.27);
    const wheel = car + (this.rat.view.x - car) * pull;
    const spin = wheel / 18.4 + loose + 11 * Math.max(0, age - 0.62);
    this.rat.pose(t, spin, swing, lift, parade);
    this.snatch(grip, pull, t, age, takeover, swing);
    const span = 1 / this.rig.scale.x;
    chase(this.left, t, this.ship, -1, parade, span);
    chase(this.right, t, this.ship, 1, parade, span);
    this.scout.visible = tier < 2;
    this.scout.x = 790 + 472 * span * Math.sin(0.63 * t);
    this.scout.y = 313 + 108 * Math.sin(1.26 * t);
    this.scout.rotation = 0.31 * Math.cos(0.63 * t);
    this.orbit.frame(this.ship, age, served, lift);
  }
}
