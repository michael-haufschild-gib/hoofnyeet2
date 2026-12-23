import { Container, Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import {
  attachmentAt,
  type Pose,
  type Rig,
  slotAt,
} from '../../../../../packages/rig/src/index';
import { PONY_BENT_LENGTH } from '../../rigs/pony';
import type { PerkId } from '../../sim/types/perk-ids';
import type { FuryState } from '../../sim/types/types';
import type { FuryArt } from '../art';

/** Centre of the strike, in the local axes of games/fury/src/view/pony/strike.ts#StrikingHoof. */
const ACROSS = -2.5;
const PAIRS = ['heavy', 'pinball', 'rubber', 'trifle'] as const;
type Shoe = (typeof PAIRS)[number];

/** The sole row on each 144 px cell anchors even the squishiest shoe to the hit. */
const CUT = {
  heavy: { cell: 0, sole: 124, w: 34, h: 30, give: 0.08 },
  pinball: { cell: 1, sole: 114, w: 33, h: 31, give: 0.13 },
  rubber: { cell: 2, sole: 129, w: 32, h: 29, give: 0.22 },
  trifle: { cell: 3, sole: 127, w: 33, h: 29, give: 0.29 },
};

function fitting(
  art: FuryArt,
  label: PerkId | 'spark' | 'drip',
  cell: number,
  w: number,
  h: number,
  pivot = 72,
) {
  const part = new Sprite({ texture: art.cutout('farrier', cell), label });
  part.anchor.set(0.5, pivot / 144);
  part.setSize(w, h);
  return part;
}

/** A sole in the leg slot, downstream of the knee swap, reach solver and split kick. */
class Foot {
  readonly gear = new Container({ label: 'pony:farrier' });
  private readonly limb: Container;
  private readonly slot: number;
  private readonly straight: number;
  readonly boot = new Sprite();
  private cut: (typeof CUT)[Shoe] | null = null;

  constructor(
    rig: Rig,
    drawn: Container,
    name: 'backLeg2' | 'backLeg1' | 'frontLeg2' | 'frontLeg1',
  ) {
    const limb = drawn.getChildByLabel(name);
    if (!limb) throw new RangeError('Missing pony leg ' + name);
    this.limb = limb;
    this.slot = slotAt(rig, name);
    this.straight = rig.length[rig.slotBone[this.slot] ?? 0] ?? 0;
    this.gear.rotation = -Math.PI / 2;
    this.gear.y = ACROSS;
  }

  clear() {
    if (!this.gear.children.length) return;
    this.gear.removeFromParent();
    this.gear.removeChildren();
    this.cut = null;
  }

  wear(art: FuryArt, kind: Shoe | undefined) {
    if (!kind) return;
    const cut = CUT[kind];
    this.cut = cut;
    this.boot.texture = art.cutout('farrier', cut.cell);
    this.boot.label = kind;
    this.boot.anchor.set(0.5, cut.sole / 144);
    this.gear.addChild(this.boot);
  }

  /** A skin swap puts the leg pictures and the stretching shin back on top. @hot */
  follow(pose: Pose, bent: number) {
    const gear = this.gear;
    if (gear.children.length === 0) return;
    if (this.limb.children.at(-1) !== gear) this.limb.addChild(gear);
    gear.x =
      pose.attachment[this.slot] === bent ? PONY_BENT_LENGTH : this.straight;
  }

  squash(press: number) {
    const cut = this.cut;
    if (!cut) return;
    const squash = press * cut.give;
    this.boot.setSize(cut.w * (1 + 0.55 * squash), cut.h * (1 - squash));
  }
}

/** Buttercup keeps both striking feet shod alike, even with a full wardrobe. */
export class Farrier {
  private readonly art: FuryArt;
  private readonly bent: number;
  private readonly hind: Foot;
  private readonly farHind: Foot;
  private readonly front: Foot;
  private readonly farFront: Foot;
  private readonly piston: Sprite;
  private readonly spring: Sprite;
  private readonly studs: Sprite;
  private readonly farStuds: Sprite;
  private readonly charge = new Container({ label: 'dynamite' });
  private readonly spark: Sprite;
  private readonly beater: Sprite;
  private readonly charm: Sprite;
  private readonly lining: Sprite;
  private readonly drip: Sprite;
  private cuff?: Sprite;
  private settled = false;

  constructor(rig: Rig, drawn: Container, art: FuryArt) {
    this.art = art;
    this.bent = attachmentAt(rig, 'bentLeg');
    this.hind = new Foot(rig, drawn, 'backLeg2');
    this.farHind = new Foot(rig, drawn, 'backLeg1');
    this.front = new Foot(rig, drawn, 'frontLeg2');
    this.farFront = new Foot(rig, drawn, 'frontLeg1');
    this.piston = fitting(art, 'long', 6, 32, 23, 139);
    this.spring = fitting(art, 'spring', 7, 23, 23, 139);
    this.studs = fitting(art, 'spikes', 4, 33, 24, 96);
    this.farStuds = fitting(art, 'spikes', 4, 33, 24, 96);
    this.studs.y = this.farStuds.y = 1.25;
    this.piston.x = -3.5;
    this.spark = fitting(art, 'spark', 10, 11, 11);
    this.spark.x = -16;
    this.charge.addChild(fitting(art, 'dynamite', 5, 35, 34), this.spark);
    this.beater = fitting(art, 'beater', 8, 26, 25, 10);
    this.charm = fitting(art, 'lucky', 9, 19, 18, 18);
    this.lining = fitting(art, 'trifle', 3, 25, 29, CUT.trifle.sole);
    this.lining.position.set(-3, -2);
    this.drip = fitting(art, 'drip', 11, 15, 16);
    this.drip.anchor.x = 14 / 144;
  }

  /** Move each fitted shoe with its own leg, preserving the last bend and squash. */
  handOver(drawn: Container) {
    for (const { gear } of [
      this.hind,
      this.farHind,
      this.front,
      this.farFront,
    ]) {
      if (!gear.parent) continue;
      const name = gear.parent.label;
      const limb = drawn.getChildByLabel(name);
      if (!limb) throw new RangeError('Missing pony leg ' + name);
      limb.addChild(gear);
    }
  }

  /** The fourth pair turns into pink galoshes under the laces of the front boot. */
  private shoes(held: readonly PerkId[]) {
    const pairs = PAIRS.filter((id) => held.includes(id));
    this.beater.position.set(pairs[0] ? -10 : -6, -16);
    if (pairs[3]) this.front.gear.addChild(this.lining);
    this.hind.wear(this.art, pairs[0]);
    this.farHind.wear(this.art, pairs[0]);
    this.front.wear(this.art, pairs[1]);
    this.farFront.wear(this.art, pairs[2] ?? pairs[1]);
    if (held.includes('trifle')) this.jelly(pairs);
    if (held.includes('spikes')) this.treads(pairs[0] !== undefined);
  }

  /** Hang the drop in the gap between the front feet when the far boot wears it. */
  private jelly(pairs: readonly Shoe[]) {
    const cuff = pairs[0] === 'trifle' ? this.hind : this.front;
    const far = pairs[2] === 'trifle';
    const foot = far ? this.farFront : cuff;
    foot.gear.addChild(this.drip);
    this.cuff = pairs[3] ? this.lining : foot.boot;
    this.drip.scale.x =
      Math.abs(this.drip.scale.x) * (far || pairs[3] ? -1 : 1);
  }

  /** A bare hoof is narrower than a lead boot and has no toe plate to cover. */
  private treads(shod: boolean) {
    const width = shod ? 33 : 27;
    const height = shod ? 20 : 28;
    this.studs.setSize(width, height);
    this.farStuds.setSize(width, height);
    this.hind.gear.addChild(this.studs);
    this.farHind.gear.addChild(this.farStuds);
  }

  /** Purchases append between levels. A restart can replace the whole inventory. */
  dress(held: readonly PerkId[]) {
    this.settled = false;
    this.cuff = undefined;
    this.hind.clear();
    this.farHind.clear();
    this.front.clear();
    this.farFront.clear();
    if (held.length === 0) return;
    this.knees(held);
    this.shoes(held);
    if (held.includes('dynamite')) this.hind.gear.addChild(this.charge);
    if (held.includes('beater')) this.hind.gear.addChild(this.beater);
    if (held.includes('lucky')) this.front.gear.addChild(this.charm);
  }

  /** A loaded knee pushes its straps out to the side so the metal can travel. */
  private knees(held: readonly PerkId[]) {
    const long = held.includes('long');
    const spring = held.includes('spring');
    if (long) this.hind.gear.addChild(this.piston);
    if (spring) {
      const foot = long ? this.front : this.hind;
      this.spring.x = long ? -5 : -3;
      foot.gear.addChild(this.spring);
    }
    this.charge.x = long || spring ? -15 : -8;
    this.charm.x = long && spring ? 6 : 1;
  }

  /** A loaded heel drives in the piston, trips the fuse and flicks the whisk clear. @hot */
  private recoil(press: number, swing: number) {
    if (this.piston.parent) {
      this.piston.y = -14 + 2 * press;
      this.piston.height = (this.charge.parent ? 28 : 24) - 7 * press;
    }
    if (this.spring.parent) {
      this.spring.y = -15 + 2 * press;
      this.spring.setSize(23 + 2 * press, 23 - 10 * press);
    }
    if (this.charge.parent) {
      this.charge.y = -25 + 3 * press;
      this.charge.rotation = 0.16 + 0.17 * swing;
      this.spark.rotation = 1.1 * swing;
    }
    if (this.beater.parent) this.beater.rotation = 1.16 + 0.47 * swing;
    if (this.charm.parent) {
      this.charm.y = -29 + 3 * press;
      this.charm.rotation = -0.18 + 0.52 * swing;
    }
    if (this.cuff) this.wobble(this.cuff, swing);
  }

  /** The blob grows out of the rolled rim even as the sole flattens. @hot */
  private wobble(cuff: Sprite, swing: number) {
    if (cuff === this.lining) {
      // Tuck the smaller toe inside the laces throughout compression.
      cuff.setSize(this.front.boot.width * 0.75, this.front.boot.height * 0.93);
    }
    const side = Math.sign(this.drip.scale.x);
    const rim = side > 0 ? 86 : 16;
    this.drip.x = cuff.x + ((rim - 72) * cuff.width) / 144;
    this.drip.y = cuff.y + ((30 - CUT.trifle.sole) * cuff.height) / 144;
    this.drip.rotation = side * (0.76 - 0.65 * swing);
  }

  /** Each kill burns a section of wick, even during a long pause between taps. @hot */
  private fuse(s: FuryState) {
    const every = s.mods.blastEvery;
    if (this.charge.parent && every > 1)
      this.spark.x = -16 + 7 * ((s.tally.kills % every) / (every - 1));
  }

  /** Follow the solved legs. Only actual kicks compress a sole. @hot */
  update(s: FuryState, pose: Pose, time: number) {
    if (!this.hind.gear.children.length && !this.front.gear.children.length)
      return;
    this.hind.follow(pose, this.bent);
    this.farHind.follow(pose, this.bent);
    this.front.follow(pose, this.bent);
    this.farFront.follow(pose, this.bent);
    this.fuse(s);
    this.animate(s.pony.lastKick, time);
  }

  /** A short double take at the ankle dies out before the foot plants. @hot */
  private animate(kick: FuryState['pony']['lastKick'], time: number) {
    const age = time - kick.at;
    const still = age >= 0.28 || age < 0;
    if (still && this.settled) return;
    this.settled = still;
    const hit = age < 0 ? 0 : 1 - ease.smoothstep(age / 0.071);
    const lift =
      ease.smoothstep((age - 0.026) / 0.06) *
      (1 - ease.smoothstep((age - 0.085) / 0.1));
    const settle =
      ease.smoothstep((age - 0.09) / 0.08) *
      (1 - ease.smoothstep((age - 0.17) / 0.11));
    const press = hit * (kick.grade === 'whiff' ? 0.32 : 1) - 0.51 * lift;
    const swing = hit - 0.76 * lift + 0.27 * settle;
    this.hind.squash(press);
    this.farHind.squash(press);
    this.front.squash(0.6 * swing);
    this.farFront.squash(0.6 * swing);
    this.recoil(press, swing);
  }
}
