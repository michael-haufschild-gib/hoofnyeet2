import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { midwayArc, midwayJoint, midwayMount } from './mechanism';
import type { MidwaySheet } from './pages';
import type { MidwayWreck } from './wreck';

class Peppermill {
  private readonly pivot: Container;
  private readonly glass: Sprite;
  private readonly pepper: Sprite[] = [];

  constructor(layer: Container, art: MidwaySheet) {
    this.pivot = layer.addChild(new Container({ label: 'pepper telescope' }));
    this.pivot.pivot.set(1157, 439);
    this.pivot.position.copyFrom(this.pivot.pivot);
    this.glass = midwayJoint(this.pivot, art, 'tube', 1200, 333);
    midwayJoint(this.pivot, art, 'scope', 1134, 349);
    midwayJoint(layer, art, 'pin', 1130, 393);
    for (let i = 0; i < 7; i++)
      this.pepper.push(midwayJoint(layer, art, 'pepper', 0, 0, 5.5, 5.5));
  }

  frame(t: number, tier: Tier, wreck: MidwayWreck | null) {
    const rise = ease.smoothstep(t / 1.63) - ease.inOutQuad((t - 2.32) / 1.16);
    const kick = midwayArc(t - 1.85, 0.45);
    const recoil = midwayArc(t - 4.51, 0.69) - 0.27 * midwayArc(t - 5.2, 0.45);
    const rack = 18 * rise - 15 * kick + 8 * recoil;
    this.glass.position.set(1200 + rack, 333 - 0.55 * rack);
    const sneeze = wreck ? midwayArc(wreck.right.flight - 0.61, 0.39) : 0;
    this.pivot.rotation =
      -0.31 * rise + 0.098 * kick + 0.31 * recoil + 0.19 * sneeze;
    for (let i = 0; i < this.pepper.length; i++) {
      const grain = this.pepper[i];
      if (!grain) continue;
      const u = (t - 1.84 - 0.044 * i) / (0.88 - 0.036 * i);
      const h = midwayArc(u, 1);
      grain.visible = h > 0 && (tier < 2 || i % 2 === 0);
      grain.position.set(
        1137 - u * (146 + 4 * i),
        441 - 84 * u - (87 + 4.5 * i) * h,
      );
      grain.scale.set(0.95 * h);
    }
  }
}

class Sneeze {
  private readonly egg: Container;
  private readonly brows: Sprite;
  private readonly mouth: Sprite;
  private readonly left: Sprite;
  private readonly right: Sprite;
  private readonly spray: Sprite;
  private readonly reply: Sprite;

  constructor(layer: Container, art: MidwaySheet) {
    this.egg = midwayMount(layer, art, 'orb', 965, 373, 47, 47);
    this.brows = midwayJoint(this.egg, art, 'brow', 55, 22, 27, 27);
    this.mouth = midwayJoint(this.egg, art, 'gasp', 59, 40, 24, 24);
    midwayJoint(layer, art, 'cup', 896, 362);
    this.left = midwayJoint(layer, art, 'shutter', 879, 386, 15, 88);
    this.right = midwayJoint(layer, art, 'other', 1048, 386, 42, 88);
    this.spray = midwayJoint(layer, art, 'spritz', 0, 0, 9, 48);
    this.reply = midwayJoint(layer, art, 'spritz', 0, 0, 9, 48);
    this.reply.label = 'sneeze';
  }

  blowout(w: MidwayWreck) {
    const l = w.left.pulse,
      r = w.right.pulse;
    this.left.scale.x = w.mix(this.left.scale.x, 1.14 + 0.84 * l);
    this.right.scale.x = w.mix(this.right.scale.x, 1.11 + 0.81 * r);
    this.left.skew.x = w.mix(this.left.skew.x, 0.17 * l);
    this.right.skew.x = w.mix(this.right.skew.x, -0.15 * r);
    this.egg.rotation += 0.16 * w.swing;
    this.egg.y -= 7 * w.lift;
    this.mouth.scale.set(
      w.mix(this.mouth.scale.x, 0.47 + 0.35 * w.lift),
      w.mix(this.mouth.scale.y, 0.49 + 0.42 * w.lift),
    );
    this.sneeze(this.reply, w.right.flight, 1 + 0.46 * w.power);
  }

  get crownLine() {
    return this.egg.y - 39;
  }

  private sneeze(spray: Sprite, u: number, strength: number) {
    const arc = midwayArc(u, 1);
    spray.visible = arc > 0;
    spray.position.set(997 + 160 * u, 354 + 85 * u - 46 * arc);
    spray.scale.set(1.42 * arc * strength, 0.76 * arc * strength);
    spray.rotation = 0.03 + 1.48 * u;
  }

  frame(t: number) {
    const peek = midwayArc(t - 0.45, 2.39);
    const sniff = midwayArc(t - 2.51, 0.48);
    const hold =
      ease.smoothstep((t - 2.88) / 0.52) - ease.inQuad((t - 3.77) / 0.31);
    const blow = midwayArc(t - 3.89, 0.67);
    this.egg.x = 965 + 5 * peek - 5 * hold + 6 * blow;
    this.egg.y = 373 - 10 * peek + 6 * sniff + 8 * hold - 15 * blow;
    this.egg.rotation = 0.24 * peek - 0.22 * sniff - 0.49 * hold + 0.3 * blow;
    this.brows.scale.set(1.08, 0.91 - 0.74 * sniff - 0.51 * blow);
    this.mouth.scale.set(0.39 + 0.35 * blow, 0.28 + 0.61 * blow + 0.27 * sniff);
    this.mouth.x = 60 + 8 * blow;
    const shutter =
      ease.smoothstep((t - 2.94) / 0.49) - ease.outQuad((t - 3.89) / 0.23);
    this.left.scale.x = 1 + 1.91 * shutter;
    this.right.scale.x = 1 + 1.66 * shutter;
    this.left.skew.set(0.19 * shutter, -0.02 * shutter);
    this.right.skew.set(-0.15 * shutter, 0.02 * shutter);
    this.sneeze(this.spray, ease.linear((t - 4.1) / 0.51), 1);
    this.reply.visible = false;
  }
}

/** The observatory's pepper mill aims skyward. Its backblast blows the crown off the dome. */
export class OmeletteDome {
  readonly view = new Container({ label: 'Omelette Dome' });
  private readonly scope: Peppermill;
  private readonly royal: Sneeze;
  private readonly crown: Sprite;
  private readonly drops: Sprite[] = [];

  constructor(art: MidwaySheet) {
    this.scope = new Peppermill(this.view, art);
    this.royal = new Sneeze(this.view, art);
    this.crown = midwayJoint(this.view, art, 'finial', 970, 161, 32, 47);
    this.drops.push(midwayJoint(this.view, art, 'syrup', 1046, 473, 20, 0));
    this.drops.push(midwayJoint(this.view, art, 'syrup', 1072, 474, 20, 0));
  }

  /** The upper curl leaves its socket, spins once and bounces on the brass stem. @hot */
  frame(time: number, tier: Tier, wreck: MidwayWreck | null) {
    const t = time % 6.89;
    this.scope.frame(t, tier, wreck);
    this.royal.frame(t);
    const entry = wreck ? Math.max(0, time - wreck.elapsed) % 6.89 : t;
    const flight = midwayArc(entry - 4.02, 1.32);
    const bounce = midwayArc(entry - 5.34, 0.37);
    this.crown.y = 161 - 81 * flight - 12 * bounce;
    this.crown.rotation =
      Math.PI * 2 * ease.smoothstep((entry - 4.02) / 1.32) + 0.19 * bounce;
    if (wreck) {
      this.royal.blowout(wreck);
      this.crown.x = 970 - 5 * wreck.entered + 14 * wreck.swing;
      this.crown.y =
        wreck.mix(
          this.crown.y,
          this.royal.crownLine - (21 + 24 * wreck.power) * wreck.lift,
        ) -
        119 * wreck.impact;
      this.crown.rotation = wreck.mix(
        this.crown.rotation,
        0.18 + 0.54 * wreck.swing,
      );
    } else this.crown.x = 970;
    for (let i = 0; i < this.drops.length; i++) {
      const drop = this.drops[i];
      if (!drop) continue;
      const u = (time * 0.57 + i * 0.43) % 1;
      drop.rotation = -0.26;
      drop.scale.set(0.51 * midwayArc(u, 1), 0.84 * ease.inQuad(u));
      drop.y = 473 + 9 * ease.inQuad(u);
    }
  }
}
