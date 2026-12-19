import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { midwayArc, midwayJoint } from '../midway/mechanism';
import type { MidwaySheet } from '../midway/pages';
import type { MidwayWreck } from '../midway/wreck';

/** The crematorium lid flips a sausage. Overcooking reveals the previous customer. */
export class WidowsGrill {
  readonly view = new Container({ label: 'Ash Wednesday' });
  private readonly lid: Sprite;
  private readonly flame: Sprite[] = [];
  private readonly ash: Sprite[] = [];
  private readonly customer = new Container({ label: 'hot seat' });
  private readonly sausage = new Container({ label: 'rare' });
  private readonly bones = new Container({ label: 'well done' });
  private readonly face: Sprite;
  private readonly skull: Sprite;
  private readonly jaw: Sprite;
  private readonly left: Sprite;
  private readonly right: Sprite;

  constructor(art: MidwaySheet) {
    for (let i = 0; i < 4; i++)
      this.flame.push(
        midwayJoint(this.view, art, 'flame', 913 + i * 46, 370, 32, 59),
      );
    this.view.addChild(this.customer);
    this.customer.addChild(this.sausage, this.bones);
    midwayJoint(this.sausage, art, 'banger', 0, 0, 50, 50).scale.set(1.4, 1.17);
    this.face = midwayJoint(this.sausage, art, 'panic', 3, 0, 31, 31);
    this.left = midwayJoint(this.bones, art, 'bone', -15, 13, 22, 5);
    this.right = midwayJoint(this.bones, art, 'bone', 18, 13, 22, 5);
    midwayJoint(this.bones, art, 'ribs', 0, 15, 29, 14);
    this.skull = midwayJoint(this.bones, art, 'skull', 0, 1, 42, 59);
    this.jaw = midwayJoint(this.bones, art, 'jaw', 5, 0, 47, 25);
    midwayJoint(this.view, art, 'embers', 814, 357);
    this.lid = midwayJoint(this.view, art, 'kettle lid', 824, 380, 18, 172);
    for (let i = 0; i < 6; i++)
      this.ash.push(midwayJoint(this.view, art, 'cinder', 0, 0, 9, 9));
  }

  private stoke(time: number, tier: Tier, aperture: number, flare: number) {
    let i = 0;
    for (const jet of this.flame) {
      const flick = Math.sin(6.5 * time + i * 2.2);
      jet.visible = aperture > 0.07;
      jet.rotation = 0.17 * flick;
      jet.scale.set(1.03, aperture * (1.13 + 0.22 * flick + flare));
      i++;
    }
    i = 0;
    for (const spark of this.ash) {
      const u = (time * 1.28 + i * 0.173) % 1;
      const arc = midwayArc(u, 1);
      spark.visible = (tier < 2 || i % 2 === 0) && aperture > 0.28;
      const side = i % 2 === 0 ? 1 : -1;
      spark.position.set(
        986 + side * (52 + u * 98),
        356 - arc * (110 + 20 * i + flare * 45),
      );
      spark.rotation = side * (u * 5.2 + 0.3);
      spark.scale.set(arc * (0.37 + flare * 0.32));
      i++;
    }
  }

  private cook(time: number, t: number, wreck: MidwayWreck | null) {
    const leap = midwayArc(t - 0.64, 1.76);
    const rise =
      ease.smoothstep((t - 0.2) / 0.74) - ease.inQuad((t - 2.1) / 0.67);
    const normal = 409 - 63 * rise - 63 * leap;
    const hot = wreck?.lift ?? 0;
    const swing = wreck?.swing ?? 0;
    const popping = Math.sin(time * 4.1);
    const y = wreck?.mix(normal, 314 - 11 * popping - 31 * hot) ?? normal;
    this.customer.position.set(988 - 14 * leap + 22 * swing, y);
    this.customer.rotation = 0.16 * popping + 0.27 * swing;
    this.sausage.visible = !wreck || wreck.elapsed < 0.26;
    this.sausage.rotation = 6.283185 * ease.inOutQuad((t - 0.78) / 1.36) - 0.27;
    this.face.rotation = 0.13 * Math.sin(17 * time);
    this.bones.visible = !this.sausage.visible;
    if (!this.bones.visible) return;
    const scream = 0.5 + 0.5 * Math.sin(11 * time);
    this.skull.rotation = -0.25 * scream - 0.11 * hot;
    this.jaw.rotation = -0.48 * scream - 0.26 * hot;
    this.left.rotation = 2 + 0.57 * popping + hot * 0.36;
    this.right.rotation = -2.4 + 0.45 * popping - hot * 0.32;
  }

  /** The hinge stays on the left handle even when the whole venue is mirrored. @hot */
  frame(time: number, tier: Tier, wreck: MidwayWreck | null) {
    const t = time % 4.24;
    const open = ease.outCubic(t / 0.94) - ease.inQuad((t - 2.41) / 0.57);
    const knock = midwayArc(t - 2.98, 0.37);
    const lift = open + 0.12 * knock;
    const pressure =
      0.91 + Math.sin(4.1 * time) * 0.058 + (wreck?.lift ?? 0) * 0.11;
    const aperture = wreck?.mix(lift, pressure) ?? lift;
    this.lid.rotation = -0.755 * aperture;
    this.cook(time, t, wreck);
    this.stoke(
      time,
      tier,
      aperture,
      (wreck?.impact ?? 0) + 0.7 * (wreck?.lift ?? 0),
    );
  }
}
