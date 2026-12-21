import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { midwayArc, midwayJoint } from '../midway/mechanism';
import type { MidwaySheet } from '../midway/pages';
import type { MidwayWreck } from '../midway/wreck';

const FLIP = 0.56;
const COOKED = 0.78;
// The string at (90, 67) changes hands. Spin about the middle of the meat in flight.
const KNOT_X = (90 - 50) * 1.4 * COOKED;
const KNOT_Y = (67 - 50) * 1.17 * COOKED;

/** The previous customer fishes the hot dog out of the coals and smokes it like a cigar. */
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
  private readonly blast: Sprite;
  private readonly rim: Sprite;
  private ceiling = 0;
  private size = 1;
  private throwHeight = 1;
  private fold = false;

  constructor(art: MidwaySheet) {
    for (let i = 0; i < 4; i++)
      this.flame.push(
        midwayJoint(this.view, art, 'flame', 913 + i * 46, 370, 32, 59),
      );
    this.view.addChild(this.customer);
    this.customer.addChild(this.bones, this.sausage);
    this.blast = midwayJoint(
      this.sausage,
      art,
      'flame',
      -42 * 1.4,
      -32 * 1.17,
      32,
      59,
    );
    this.blast.label = 'afterburner';
    midwayJoint(this.sausage, art, 'banger', 0, 0, 50, 50).scale.set(1.4, 1.17);
    this.face = midwayJoint(this.sausage, art, 'panic', 3, 0, 31, 31);
    this.left = midwayJoint(this.bones, art, 'bone', -15, 13, 22, 5);
    this.right = midwayJoint(this.bones, art, 'bone', 18, 13, 22, 5);
    midwayJoint(this.bones, art, 'ribs', 0, 15, 29, 14);
    this.skull = midwayJoint(this.bones, art, 'skull', 0, 1, 42, 59);
    this.jaw = midwayJoint(this.bones, art, 'jaw', 5, 0, 47, 25);
    this.rim = midwayJoint(this.view, art, 'embers', 814, 357);
    this.lid = midwayJoint(this.view, art, 'kettle lid', 824, 380, 18, 172);
    for (let i = 0; i < 6; i++)
      this.ash.push(midwayJoint(this.view, art, 'cinder', 0, 0, 9, 9));
  }

  /** With too little sky above the rim, the ribs catch on it and the diner tips over the front. */
  fitSky(top: number, visible: number) {
    this.ceiling = Math.max(0, 4 - top * 1024);
    const rim = (357 - this.ceiling) / 144;
    // Leave the last puff inside the far edge on narrow phones.
    this.size = Math.max(0.28, Math.min(1, rim, (768 * visible - 65) / 191));
    this.fold = this.ceiling > 140;
    this.throwHeight = this.fold
      ? 0
      : 1 - ease.smoothstep((this.ceiling - 104) / 108);
  }

  private stoke(time: number, tier: Tier, aperture: number, flare: number) {
    let i = 0;
    for (const jet of this.flame) {
      const flick = Math.sin(6.5 * time + i * 2.2);
      jet.visible = aperture > 0.07;
      jet.rotation = 0.17 * flick;
      jet.scale.set(
        1.03,
        Math.min(
          (367 - this.ceiling) / 64,
          aperture * (1.13 + 0.22 * flick + flare),
        ),
      );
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
        356 - arc * Math.min(346 - this.ceiling, 110 + 20 * i + flare * 45),
      );
      spark.rotation = side * (u * 5.2 + 0.3);
      spark.scale.set(arc * (0.37 + flare * 0.32));
      i++;
    }
  }

  private toast(t: number, plunge: number, popping: number) {
    const leap = midwayArc(t - 0.64, 1.76);
    const rise =
      ease.smoothstep((t - 0.2) / 0.74) - ease.inQuad((t - 2.1) / 0.67);
    const y = 404 - (58 * rise + 63 * leap) * (1 - plunge);
    this.customer.position.set(
      988 - 14 * leap,
      Math.max(this.ceiling + 92 * this.size, y),
    );
    this.customer.scale.set(this.size);
    this.customer.rotation = 0.16 * popping;
    this.sausage.visible = true;
    this.sausage.position.set(0, 0);
    this.sausage.scale.set(1);
    this.sausage.rotation = 6.283185 * ease.inOutQuad((t - 0.78) / 1.36) - 0.27;
    this.blast.visible = false;
  }

  private toss(
    w: MidwayWreck,
    u: number,
    arc: number,
    pop: number,
    choke: number,
  ) {
    const handX = this.left.x - 34 * Math.sin(this.left.rotation);
    const handY = this.left.y + 34 * Math.cos(this.left.rotation);
    const c = Math.cos(this.jaw.rotation);
    const s = Math.sin(this.jaw.rotation);
    const biteX = this.jaw.x - 32 * c + 7 * s;
    const biteY = this.jaw.y - 32 * s - 7 * c;
    const x = handX + (biteX - handX) * u - (48 - 20 * this.throwHeight) * arc;
    const y = handY + (biteY - handY) * u - (6 + 54 * this.throwHeight) * arc;
    const wrist = this.fold
      ? 0.08 - 0.66 * w.power
      : -0.78 + 0.41 * w.power + 0.1 * w.left.pulse;
    const tilt = this.fold
      ? -0.16 + 0.03 * pop + 0.02 * w.swing
      : -0.37 + 0.09 * pop + 0.18 * w.swing - 0.28 * choke;
    const angle = wrist + (tilt - wrist) * u;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    this.sausage.scale.set(COOKED);
    this.sausage.position.set(
      x - dx * KNOT_X + dy * KNOT_Y,
      y - dy * KNOT_X - dx * KNOT_Y,
    );
    this.sausage.rotation = angle - 2 * Math.PI * ease.inOutQuad(u);
    this.face.rotation += (this.fold ? Math.PI : 0) - angle;
    this.blast.visible = u === 1;
    if (!this.blast.visible) return;
    this.blast.rotation = -Math.PI / 2 - angle + 0.11 * pop;
    const spark = ease.outQuad((w.releaseAge - FLIP) / 0.1);
    const puff = 0.66 + 0.06 * pop + 0.54 * w.lift + 0.62 * choke;
    this.blast.scale.set(0.72 * spark, puff * spark);
  }

  private seat(w: MidwayWreck, pop: number, gasp: number, choke: number) {
    if (this.fold) {
      this.customer.position.set(963 + 10 * w.swing - 6 * choke, 374);
      this.customer.scale.set(
        -0.87,
        -0.87 * ease.outCubic((w.elapsed - 0.26) / 0.29),
      );
      this.customer.rotation =
        (0.04 + 0.019 * pop + 0.021 * w.swing) * (1 - gasp);
      return;
    }
    const rise = ease.outCubic((w.elapsed - 0.26) / 0.4);
    const height = 53 + 9 * w.power + 6 * pop + 14 * w.lift - 13 * choke;
    const y = Math.max(this.ceiling + 92 * this.size, 357 - this.size * height);
    this.customer.position.set(
      1001 + 16 * w.swing - 12 * choke,
      413 + (y - 413) * rise,
    );
    this.customer.rotation =
      (0.06 * pop + 0.09 * w.swing) * (1 - gasp) - 0.13 * choke;
    this.customer.scale.set(-this.size, this.size);
  }

  private serve(time: number, w: MidwayWreck, pop: number) {
    const u = ease.linear(w.releaseAge / FLIP);
    const gasp = midwayArc(u, 1);
    const choke = midwayArc(w.releaseAge - FLIP, 0.28);
    this.seat(w, pop, gasp, choke);
    const scream = 0.5 + 0.5 * Math.sin(11 * time);
    this.skull.rotation = -0.14 * scream + 0.4 * gasp + 0.19 * choke;
    this.jaw.rotation = -0.18 - 0.33 * w.power - 0.12 * scream - 0.46 * gasp;
    if (this.fold) this.jaw.rotation += 0.22 * u;
    const scoop =
      (this.fold ? 1.2 : 0.48) + 1.52 * w.power + 0.23 * w.left.pulse;
    this.left.rotation = scoop + 0.91 * gasp - u * (1.46 + 0.16 * pop);
    this.right.rotation = -1.1 - 1.12 * u - 0.38 * pop - 0.36 * w.right.pulse;
    this.sausage.visible = w.elapsed >= 0.36;
    this.toss(w, u, gasp, pop, choke);
  }

  private hook(elapsed: number) {
    this.bones.visible = elapsed >= 0.26;
    const front = this.fold && this.bones.visible;
    if (front === (this.customer.pivot.y !== 0)) return;
    this.view.swapChildren(this.customer, this.rim);
    this.customer.pivot.y = front ? 53 : 0;
  }

  /** The hinge stays on the left handle even when the whole venue is mirrored. @hot */
  frame(time: number, tier: Tier, wreck: MidwayWreck | null) {
    const t = time % 4.24;
    const open = ease.outCubic(t / 0.94) - ease.inQuad((t - 2.41) / 0.57);
    const knock = midwayArc(t - 2.98, 0.37);
    const lift = open + 0.12 * knock;
    const pop = Math.sin(4.1 * time);
    const pressure = 0.91 + pop * 0.058 + (wreck?.lift ?? 0) * 0.11;
    const aperture = wreck?.mix(lift, pressure) ?? lift;
    this.lid.rotation = -0.755 * aperture;
    this.face.rotation = 0.13 * Math.sin(17 * time);
    this.hook(wreck?.elapsed ?? 0);
    if (wreck && this.bones.visible) this.serve(time, wreck, pop);
    else this.toast(t, ease.inQuad((wreck?.elapsed ?? 0) / 0.26), pop);
    this.stoke(
      time,
      tier,
      aperture,
      (wreck?.impact ?? 0) + 0.7 * (wreck?.lift ?? 0),
    );
  }
}
