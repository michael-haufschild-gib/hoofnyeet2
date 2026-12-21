import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Enemy, FuryState, Side } from '../../sim/types/types';

const INK = 0x2c101e;
const PIN = 81;

function arm() {
  const g = new Graphics({ label: 'cross arm' });
  g.poly([
    -9, -10, 119, -10, 136, -15, 150, -8, 150, 8, 136, 15, 119, 10, -9, 10,
  ])
    .fill(INK)
    .rect(0, -7, 125, 14)
    .fill(0xe62a43)
    .rect(0, -5, 121, 5)
    .fill(0xffefbc)
    .rect(0, 4, 124, 3)
    .fill(0xa41a3d)
    .poly([121, -7, 136, -11, 146, -6, 146, 6, 136, 11, 121, 7])
    .fill(0xffa51e)
    .rect(127, -6, 10, 4)
    .fill(0xffefbc)
    .circle(137, 1, 5)
    .fill(INK)
    .circle(0, 0, 14)
    .fill(INK)
    .circle(0, 0, 10)
    .fill(0xed942b)
    .circle(-2, -2, 6)
    .fill(0xffedcc);
  return g;
}

/** Two steel arms unfold from the bottom pin of the one occupied piston. */
export class PressLock extends Container {
  private readonly high = this.addChild(arm());
  private readonly low = this.addChild(arm());

  constructor() {
    super({ label: 'press lock', zIndex: 3.3 });
    this.high.y = -PIN;
  }

  /** The telescoping pair share a brace width while their pivots stay fixed on the jaw. @hot */
  close(jaw: Graphics, side: Side, span: number, grip: number) {
    this.visible = grip > 0;
    if (!this.visible) return;
    this.position.set(jaw.x + 23 * side, jaw.y + PIN);
    this.scale.x = -side;
    const wide = ease.smoothstep((span - 290) / 128);
    const room = Math.max(0, Math.abs(jaw.x) - 83);
    const reach = Math.min(room, 108 + wide * 44) * grip;
    const angle = Math.atan2(PIN, reach);
    const length = Math.hypot(PIN, reach) / 140;
    this.low.rotation = -angle;
    this.high.rotation = angle;
    this.low.scale.x = this.high.scale.x = length;
  }
}

function dentures(top: boolean) {
  const g = new Graphics({ label: top ? 'upper teeth' : 'lower teeth' });
  g.position.set(10, -13);
  g.roundRect(0, -24, 94, 19, 8)
    .fill(INK)
    .roundRect(3, -20, 87, 11, 5)
    .fill(0xd52a40)
    .roundRect(26, -19, 59, 5, 2)
    .fill(0xff9475);
  for (let i = 0; i < 4; i++) {
    const x = i * 18 + 16;
    g.roundRect(x, -13, 21, 16, 5)
      .fill(INK)
      .roundRect(x + 3, -10, 15, 11, 3)
      .fill(i === 2 && top ? 0xffbc0d : 0xfff5c7)
      .rect(x + 4, -9, 12, 4)
      .fill(0xffffff);
  }
  return g;
}

function drool() {
  return new Graphics({ label: 'tongue' })
    .moveTo(21, -14)
    .bezierCurveTo(73, -21, 61, 13, 99, 0)
    .bezierCurveTo(112, 19, 78, 32, 54, 15)
    .quadraticCurveTo(43, 4, 18, 0)
    .closePath()
    .fill(0xff4773)
    .stroke({ width: 5, color: INK, join: 'round' })
    .moveTo(28, -9)
    .quadraticCurveTo(46, -7, 60, 5)
    .stroke({ width: 4, color: 0xa51a45, cap: 'round' })
    .moveTo(70, 15)
    .quadraticCurveTo(81, 19, 88, 14)
    .stroke({ width: 5, color: 0xffb3ad, cap: 'round' });
}

/** The press bites down on a live charge. A stopped one leaves its tongue in the gears. */
export class PistonBite extends Container {
  /** The two kitchen machines also chew through their later volleys. */
  static kitchen(actor: Enemy['actor']) {
    return actor === 'toasterBoss' || actor === 'blender';
  }

  /**
   * At curtain-up each barrel still knows its last shot's deadline. If a
   * return straddles the first joint windup, a perfect can leave it armed.
   */
  static openingSide(s: FuryState, flight: number) {
    if (s.duel !== 'opening') return;
    let windup = s.time;
    for (const e of s.enemies)
      if (e.kind === 'boss') windup = Math.max(windup, e.next);
    return s.enemies.find(
      (e) => e.kind === 'boss' && Math.abs(e.at - windup) < flight,
    )?.side;
  }

  private readonly upper = this.addChild(dentures(true));
  private readonly tongue;
  private owner?: Container;
  private impact = 0;
  private rush?: number;

  constructor() {
    super({ label: 'piston bite', zIndex: 3.2, visible: false });
    const lower = this.addChild(dentures(false));
    lower.scale.y = -1;
    this.tongue = this.addChild(drool());
    // At full cock on a phone the outer pin is three units from the crop.
    this.addChild(new Graphics({ label: 'hinge' }))
      .circle(18, -6, 18)
      .fill(INK)
      .circle(18, -6, 14)
      .fill(0xed942b)
      .circle(18, -6, 9)
      .fill(INK)
      .circle(18, -6, 5)
      .fill(0xffcf71)
      .circle(16, -8, 2)
      .fill(0xfff5c7);
  }

  /** A batched draw can deliver the slap before the actor's contact clock. */
  catch(view: Container, impact: number) {
    this.owner = view;
    this.impact = impact;
    this.rush = undefined;
    this.visible = false;
  }

  // Count one is the opening volley. Only count two is its joint charge.
  private follows(e: Enemy, rush: number) {
    if (e.count !== 2 && !PistonBite.kitchen(e.actor)) return false;
    this.rush ??= rush;
    return this.rush === rush;
  }

  /** Read the actual rush at arrival. Never label the next charge with the old result. @hot */
  pose(
    jaw: Graphics,
    view: Container,
    e: Enemy | undefined,
    time: number,
    reduced: boolean,
  ) {
    const age = time - this.impact;
    if (!e || this.owner !== view || age < -1e-7) return;
    const armed = e.path.type === 'lunge';
    if (!this.follows(e, armed ? e.at : 0)) {
      this.owner = undefined;
      this.visible = false;
      return;
    }
    const out = armed ? 1 : 1 - ease.smoothstep((age - 0.42) / 0.11);
    this.visible = out > 0;
    if (!this.visible) return;
    const snap = reduced ? 0 : 1 - ease.smoothstep(age / 0.12);
    const pull = ease.outCubic(age / 0.072);
    jaw.y += (armed ? -8 : 9) * out * (1 + 0.24 * snap);
    const pin = jaw.x + 23 * e.side;
    this.position.set(pin, jaw.y + PIN);
    const reach = Math.min(1, Math.max(0, (Math.abs(pin) - 118) / 108));
    this.scale.x = -e.side * reach * out * (0.54 + 0.46 * pull);
    this.upper.rotation = armed ? -0.32 * snap : -0.44 + 0.1 * snap;
    this.tongue.visible = !armed;
    this.tongue.rotation = -0.13 * snap;
  }
}
