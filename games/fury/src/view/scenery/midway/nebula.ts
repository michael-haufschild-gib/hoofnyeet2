import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import type { MidwaySheet } from './pages';
import type { MidwayWreck } from './wreck';
import { midwayArc, midwayJoint, midwayLink } from './mechanism';

/** A toast soldier plants the flag and gets sucked under the crust. */
class Toastonaut {
  private readonly suit = new Container({ label: 'toast soldier' });
  private readonly face: Sprite;
  private readonly fore: Sprite;
  private readonly hind: Sprite;
  private readonly knee: Sprite;
  private readonly heel: Sprite;
  private readonly lead: Sprite;
  private readonly staff = new Container({ label: 'flagstaff' });
  private readonly cloth: Sprite;

  constructor(layer: Container, art: MidwaySheet) {
    this.lead = midwayJoint(layer, art, 'line', 0, 0, 0, 2.5);
    this.lead.scale.y = 0.39;
    layer.addChild(this.suit);
    this.hind = midwayJoint(this.suit, art, 'sleeve', -23, 6, 16, 30);
    this.knee = midwayJoint(this.suit, art, 'boot', -12, 18, 28, 9);
    this.heel = midwayJoint(this.suit, art, 'boot', 13, 18, 28, 9);
    this.knee.scale.set(0.73);
    this.heel.scale.set(-0.73, 0.73);
    midwayJoint(this.suit, art, 'toast', 0, 0, 30, 30);
    this.face = midwayJoint(this.suit, art, 'face', 0, -3, 25, 25);
    this.face.scale.set(0.82);
    this.fore = midwayJoint(this.suit, art, 'sleeve', 22, 6, 16, 30);
    layer.addChild(this.staff);
    midwayJoint(this.staff, art, 'pole', 0, 0, 4, 58).scale.x = 0.38;
    this.cloth = midwayJoint(this.staff, art, 'pennant', 0, -55, 2, 7);
  }

  /** The pennant slips through the stream after its owner, then bobs out of the cup. */
  private plant(t: number, sink: number) {
    const planted = ease.smoothstep((t - 2.63) / 0.39);
    const vanish = ease.inQuad((t - 3.85) / 0.93);
    const bob = midwayArc(t - 5.1, 1.72);
    const hand = this.suit.x + 28;
    const grip = this.suit.y + 19;
    this.staff.x = hand + (977 - hand) * planted + 22 * sink;
    this.staff.y = grip + (388 - grip) * planted + 115 * vanish - 54 * bob;
    this.staff.rotation =
      0.42 * (1 - planted) + Math.sin(10 * t) * (0.06 + 0.21 * bob);
    this.staff.scale.set(0.78 - 0.42 * vanish + 0.26 * bob);
    this.cloth.skew.y = 0.21 * Math.sin(t * 9.6);
    this.cloth.scale.x = 0.75 + 0.1 * Math.cos(t * 7.3);
    this.staff.visible = t < 6.84;
  }

  plantFace(w: MidwayWreck) {
    const cycle = Math.sin(w.elapsed * 7.8 + 0.6 * w.left.travel);
    if (!this.suit.visible) this.suit.scale.set(0);
    this.suit.visible = true;
    this.suit.x = w.mix(this.suit.x, 951 + 9 * w.swing);
    this.suit.y = w.mix(this.suit.y, 371 - 15 * w.lift) - 52 * w.impact;
    this.suit.rotation = w.mix(
      this.suit.rotation,
      Math.PI + 0.09 * cycle + 0.23 * w.swing,
    );
    this.suit.scale.set(w.mix(this.suit.scale.x, 0.91));
    this.knee.rotation = w.mix(
      this.knee.rotation,
      -0.4 + 0.47 * cycle - 1.41 * w.right.pulse,
    );
    this.heel.rotation = w.mix(
      this.heel.rotation,
      0.41 - 0.47 * cycle + 1.41 * w.left.pulse,
    );
    this.hind.rotation = w.mix(this.hind.rotation, 0.42 * cycle + w.left.pulse);
    this.fore.rotation = w.mix(
      this.fore.rotation,
      -0.53 * cycle - w.right.pulse,
    );
    this.lead.scale.x *= 1 - w.entered;
    if (!this.staff.visible) this.staff.scale.set(0);
    this.staff.visible = true;
    this.staff.x = w.mix(this.staff.x, 991);
    this.staff.y = w.mix(this.staff.y, 401 - 12 * w.lift);
    this.staff.rotation = w.mix(this.staff.rotation, 0.31 + 0.17 * cycle);
    this.staff.scale.set(w.mix(this.staff.scale.x, 0.66));
    this.cloth.skew.y = 0.21 * Math.sin(w.elapsed * 11);
  }

  frame(t: number) {
    const leap = midwayArc(t, 1.46);
    const rise = ease.outQuad(t / 1.46);
    const sink = ease.inQuad((t - 3.25) / 1.07);
    const struggle = midwayArc(t - 3.04, 1.22);
    const step = Math.sin(t * 8) + 0.4 * struggle * Math.sin(20 * t);
    this.suit.visible = t < 4.32;
    this.suit.position.set(
      884 + 62 * rise + 16 * sink,
      402 - 65 * rise - 97 * leap + 92 * sink + 3 * step,
    );
    this.suit.scale.set(0.8 - 0.45 * sink);
    this.suit.rotation = -0.48 * leap + 0.13 * step - 0.73 * sink;
    this.face.y = -4 - 2 * step;
    this.hind.rotation = -0.7 + 0.8 * step - 0.6 * struggle;
    this.fore.rotation = 0.32 - 0.41 * step + 0.72 * struggle;
    this.heel.rotation = 0.63 * step;
    this.knee.rotation = -0.71 * step;
    const retract = ease.smoothstep((t - 3.33) / 0.49);
    midwayLink(
      this.lead,
      861,
      308,
      861 + (this.suit.x - 867) * (1 - retract),
      308 + (this.suit.y - 300) * (1 - retract),
    );
    this.plant(t, sink);
  }
}

/** The jagged front crust and the cup rim cover both ends of the fall. */
export class EggCupNebula {
  readonly view = new Container({ label: 'Egg Cup Nebula' });
  private readonly visitor: Toastonaut;
  private readonly stream: Sprite[] = [];
  private readonly spray: Sprite;
  private readonly ripple: Sprite;
  private readonly geyser: Sprite;
  private readonly highlight: Sprite;

  constructor(art: MidwaySheet) {
    this.highlight = midwayJoint(this.view, art, 'glint', 1002, 352, 16, 15);
    this.visitor = new Toastonaut(this.view, art);
    midwayJoint(this.view, art, 'crust', 807, 297);
    this.ripple = midwayJoint(this.view, art, 'pool', 965, 381, 23, 13);
    for (let i = 0; i < 4; i++)
      this.stream.push(midwayJoint(this.view, art, 'droplet', 0, 0, 10, 17));
    this.spray = midwayJoint(this.view, art, 'splat', 958, 392, 5, 36);
    this.geyser = midwayJoint(this.view, art, 'splat', 995, 472, 5, 36);
    this.geyser.label = 'geyser';
    midwayJoint(this.view, art, 'lip', 900, 412);
  }

  private splash(impact: number, upper: boolean) {
    this.spray.visible = impact > 0;
    this.spray.position.set(
      upper ? 958 : 995,
      (upper ? 393 : 472) - 14 * impact,
    );
    this.spray.scale.set(impact * (upper ? -1 : 1), impact);
  }

  /** Carry the little swell down the throat and behind the cup. @hot */
  frame(time: number, tier: Tier, wreck: MidwayWreck | null) {
    const t = time % 7.3;
    this.visitor.frame(wreck ? Math.max(0, time - wreck.elapsed) % 7.3 : t);
    if (wreck) this.visitor.plantFace(wreck);
    const impact = wreck
      ? wreck.impact + 0.76 * wreck.lift
      : midwayArc(t - 3.31, 0.53) + midwayArc(t - 4.69, 0.38);
    this.ripple.y = 381 - 4 * impact + 2 * Math.sin(time * 3);
    this.ripple.rotation = 0.08 * Math.cos(time * 3);
    this.highlight.position.set(
      1000 + 4 * Math.sin(1.35 * time),
      349 + 4 * Math.cos(2.8 * time),
    );
    this.splash(impact, wreck !== null || t < 4.2);
    this.geyser.visible = false;
    if (wreck) {
      const u = Math.min(wreck.left.flight, wreck.right.flight);
      const burst = midwayArc(u, 1);
      this.geyser.visible = burst > 0;
      this.geyser.position.set(
        996 + 39 * u,
        468 - (63 + 53 * wreck.power) * burst,
      );
      this.geyser.rotation = 1.66 * u - 0.94;
      this.geyser.scale.set(1.31 * burst, 1.23 * burst);
    }
    for (let i = 0; i < this.stream.length; i++) {
      const mark = this.stream[i];
      if (!mark) continue;
      const u = (time * 0.78 + i * 0.25) % 1;
      const bulge = midwayArc(u, 1);
      mark.visible = tier < 2 || i % 2 === 0;
      mark.position.set(1001 - 3.5 * bulge, 400 + 78 * u * u);
      mark.scale.set((0.7 + 0.66 * impact) * bulge, bulge * (0.59 + u * 0.4));
    }
  }
}
