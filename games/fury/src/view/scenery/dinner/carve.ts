import { Container, Graphics, type MeshSimple, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { RunningLeg } from './leg';
import { dinnerJoint } from './pieces';

/** Seconds into the 1.8 s road. Let the player see the raised blade after the tray leaves. */
export const CARVING_TIME = 0.36;

/** Rig coordinates and the two crop weights, refitted together on a phone turn. */
export type CarvingFit = Readonly<{
  joint: number;
  wide: number;
  short: number;
  ceiling: number;
}>;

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
    this.arm.label = 'carving arm';
    this.leg = new RunningLeg(body, art);
  }

  private chop(age: number, road: number, hip: MeshSimple, table: CarvingFit) {
    const reach = ease.smoothstep((age - 0.18) / 0.31);
    const fall = ease.inQuad((road - CARVING_TIME + 0.2) / 0.2);
    const lift = ease.smoothstep((road - 0.49) / 0.15);
    const retract = ease.smoothstep((road - 0.64) / 0.21);
    const open = reach - retract;
    const up = 1 - fall + 0.53 * lift;
    const angle = 0.45 * up + 0.25 * (1 - open);
    this.blade.rotation = angle;
    const size = open * (1 - 0.22 * table.short);
    this.blade.scale.set(size);
    this.blade.x = this.arm.x + open * (hip.x - this.arm.x + 73 * up);
    const cos = size * Math.cos(angle);
    const sin = size * Math.sin(angle);
    // Reserve the tilted upper corner, including the ink, without moving the joint.
    const room = hip.y - table.ceiling - 82 * sin - 100 * cos;
    const height = Math.min(152 - 89 * table.short, room);
    this.blade.y = this.arm.y + open * (hip.y - this.arm.y - height * up);
    const dx = this.blade.x + 102 * cos + 66 * sin - this.arm.x;
    const dy = this.blade.y + 102 * sin - 66 * cos - this.arm.y;
    this.arm.rotation = Math.atan2(dy, dx);
    this.arm.scale.set(Math.sqrt(dx * dx + dy * dy) / 89, open);
  }

  /** Pull out of the paper frill, somersault, then accelerate down the banquet table. */
  private escape(road: number, hip: MeshSimple, short: number, wide: number) {
    const t = road - CARVING_TIME;
    const flight = ease.linear(t / 0.49);
    const run = ease.inQuad((t - 0.49) / 0.89);
    const pop = ease.smoothstep(t / 0.16);
    const leg = this.leg.view;
    hip.scale.set(1 - pop);
    hip.visible = pop < 1;
    leg.visible = t > 0 && run < 1;
    if (!leg.visible) return;
    leg.scale.set(pop * (1 - 0.2 * short));
    leg.rotation = 2 * Math.PI * ease.smoothstep(flight) + 0.21 * run;
    // Turn back out of the somersault. The path to the right runs straight into the hats.
    const turn = (96 * wide - 16 - 120 * (1 - flight)) * flight;
    leg.x = hip.x + turn - (400 + 1650 * run) * run;
    leg.y =
      hip.y -
      (362 - 175 * short) * flight * (1 - flight) -
      9 * Math.abs(Math.sin(t * 23));
    this.leg.pedal(t);
  }

  /** Restore the original silhouette during a dissolve or an unsafe crop. @hot */
  frame(age: number, road: number, hip: MeshSimple, table: CarvingFit) {
    this.hand.visible = age > 0.18 && road < 0.85;
    if (this.hand.visible) this.chop(age, road, hip, table);
    if (road <= CARVING_TIME) {
      this.leg.view.visible = false;
      hip.visible = true;
      return;
    }
    this.escape(road, hip, table.short, table.wide);
  }
}
