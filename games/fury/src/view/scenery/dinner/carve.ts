import { Container, Graphics, type MeshSimple, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { RunningLeg } from './leg';
import { dinnerJoint } from './pieces';

/** Bite just before the payout. Leave the upper sky for the verdict. */
export const CARVING_TIME = 0.73;

// Bevel, hanging hole, rivet. Origin on the sharp edge, grip at (102, -66).
function cleaver() {
  const ink = 0x351331;
  return new Graphics({ label: 'carving knife' })
    .roundRect(29, -82, 111, 32, 12)
    .fill(0xb12137)
    .stroke({ color: ink, width: 8 })
    .circle(122, -66, 6)
    .fill(0xffda4d)
    .moveTo(-77, -95)
    .lineTo(55, -95)
    .lineTo(55, 0)
    .lineTo(-49, 0)
    .quadraticCurveTo(-77, 0, -77, -28)
    .closePath()
    .fill(0xa8dafa)
    .stroke({ color: ink, width: 9 })
    .poly([-72, -89, 14, -89, -63, -16, -72, -24])
    .fill(0xdef9ff)
    .poly([-51, -19, 50, -19, 50, -5, -51, -5, -67, -19])
    .fill(0xffffff)
    .circle(-52, -72, 10)
    .fill(ink);
}

/** The turkey plants its own cleaver at the joint. Dinner escapes in borrowed shoes. */
export class SelfService {
  private readonly hand = new Container({
    label: 'self service',
    visible: false,
  });
  private readonly blade = this.hand.addChild(cleaver());
  private readonly arm: Sprite;
  private readonly leg: RunningLeg;

  constructor(body: Container, art: FuryArt) {
    body.addChild(this.hand);
    this.arm = dinnerJoint(
      this.hand,
      art.cutout('lunch', 11),
      523,
      525,
      18,
      76,
    );
    this.leg = new RunningLeg(body, art);
  }

  private chop(age: number, hip: MeshSimple, short: number) {
    const reach = ease.smoothstep((age - 0.18) / 0.31);
    const fall = ease.inQuad((age - CARVING_TIME + 0.2) / 0.2);
    const lift = ease.smoothstep((age - 0.86) / 0.22);
    const retract = ease.smoothstep((age - 1.13) / 0.37);
    const open = reach - retract;
    const up = 1 - fall + 0.53 * lift;
    const angle = 0.45 * up + 0.25 * (1 - open);
    this.blade.rotation = angle;
    const size = open * (1 - 0.22 * short);
    this.blade.scale.set(size);
    this.blade.x = this.arm.x + open * (hip.x - this.arm.x + 73 * up);
    this.blade.y =
      this.arm.y + open * (hip.y - this.arm.y - (152 - 89 * short) * up);
    const cos = size * Math.cos(angle);
    const sin = size * Math.sin(angle);
    const dx = this.blade.x + 102 * cos + 66 * sin - this.arm.x;
    const dy = this.blade.y + 102 * sin - 66 * cos - this.arm.y;
    this.arm.rotation = Math.atan2(dy, dx);
    this.arm.scale.set(Math.sqrt(dx * dx + dy * dy) / 89, open);
  }

  /** Pull out of the paper frill, somersault, then accelerate down the banquet table. */
  private escape(age: number, hip: MeshSimple, short: number) {
    const t = age - CARVING_TIME;
    const flight = ease.linear(t / 0.78);
    const run = ease.inQuad((t - 0.78) / 1.91);
    const pop = ease.smoothstep(t / 0.18);
    const leg = this.leg.view;
    hip.scale.set(1 - pop);
    hip.visible = pop < 1;
    leg.visible = t > 0 && run < 1;
    if (!leg.visible) return;
    leg.scale.set(pop * (1 - 0.2 * short));
    leg.rotation = 2 * Math.PI * ease.smoothstep(flight) + 0.21 * run;
    leg.x = hip.x + 178 * flight + (1136 + 1600 * short * run) * run;
    leg.y =
      hip.y -
      (362 - 175 * short) * flight * (1 - flight) -
      9 * Math.abs(Math.sin(t * 23));
    this.leg.pedal(t);
  }

  /** Restore the original silhouette during a dissolve or an unsafe crop. @hot */
  frame(age: number, hip: MeshSimple, short: number) {
    this.hand.visible = age > 0.18 && age < 1.5;
    if (this.hand.visible) this.chop(age, hip, short);
    if (age <= CARVING_TIME) {
      this.leg.view.visible = false;
      hip.visible = true;
      return;
    }
    this.escape(age, hip, short);
  }
}
