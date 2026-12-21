import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import type { Layout } from '../../controls/layout';
import { midwayArc, midwayJoint, midwayMount } from './mechanism';
import type { MidwaySheet } from './pages';
import type { MidwayWreck } from './wreck';

class Peppermill {
  readonly pivot: Container;
  private readonly pin: Sprite;
  private readonly glass: Sprite;
  private readonly pepper: Sprite[] = [];
  lipX = 0;
  lipY = 0;

  constructor(layer: Container, art: MidwaySheet) {
    this.pivot = layer.addChild(new Container({ label: 'pepper telescope' }));
    this.pivot.pivot.set(1157, 439);
    this.pivot.position.copyFrom(this.pivot.pivot);
    this.glass = midwayJoint(this.pivot, art, 'tube', 1200, 333);
    midwayJoint(this.pivot, art, 'scope', 1134, 349);
    this.pin = midwayJoint(layer, art, 'pin', 1130, 393);
    for (let i = 0; i < 7; i++)
      this.pepper.push(midwayJoint(layer, art, 'pepper', 0, 0, 5.5, 5.5));
  }

  /** Swing over the cup. The centre of the moving brass lens is (116, 20) on its own slide. */
  jam(turn: number, pitch: number, rack: number, reach: number) {
    const { pivot, glass } = this;
    const length = 1 + turn * reach;
    pivot.scale.set(length);
    pivot.zIndex = turn > 0.5 ? 1 : -3;
    this.pin.zIndex = turn > 0.5 ? 2 : -2;
    if (turn <= 0) return;
    pivot.rotation += (pitch - pivot.rotation) * turn;
    glass.x += (1200 + rack - glass.x) * turn;
    glass.y += (333 - 0.55 * rack - glass.y) * turn;
    const dx = glass.x + 116 - pivot.pivot.x;
    const dy = glass.y + 20 - pivot.pivot.y;
    const c = Math.cos(pivot.rotation);
    const s = Math.sin(pivot.rotation);
    this.lipX = pivot.x + (c * dx - s * dy) * length;
    this.lipY = pivot.y + (s * dx + c * dy) * length;
    for (let i = 0; i < this.pepper.length; i++) {
      const grain = this.pepper[i];
      if (!grain) continue;
      if (turn === 1) grain.visible = false;
      else grain.scale.set(grain.scale.x * (1 - turn));
    }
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
  readonly egg: Container;
  private readonly cup: Sprite;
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
    this.cup = midwayJoint(layer, art, 'cup', 896, 480, 0, 118);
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
    return this.egg.y - 39 * this.egg.scale.y;
  }

  /** The pedestal telescopes into its foot so the eyes stay above the rim. */
  crouch(top: number, seat: number) {
    const sink = Math.max(0, top + 124 - this.egg.y) * seat;
    this.egg.y += sink;
    // Below y430 the yolk squashes against the fixed foot of the cup.
    this.egg.scale.y = 1 - Math.min(0.46, Math.max(0, this.egg.y - 430) / 50);
    this.cup.scale.y = 1 - Math.min(0.83, sink / 118);
  }

  /** The shutters slam on an empty cup. The yolk still tries to sneeze inside its collar. */
  strain(pull: number, tug: number, tilt: number, crop: number) {
    this.egg.zIndex = pull > 0.12 ? 3 : -1;
    const scale = this.egg.scale;
    scale.x = 1 + pull * (0.31 - 0.13 * tug - crop);
    scale.y += (1.28 + 0.1 * tug - crop - scale.y) * pull;
    if (pull <= 0) return;
    this.cup.scale.y += (1 - this.cup.scale.y) * pull;
    this.egg.rotation += (tilt - this.egg.rotation) * pull;
    this.brows.scale.y += (0.92 - 0.62 * tug - this.brows.scale.y) * pull;
    this.mouth.scale.x += (0.53 + 0.27 * tug - this.mouth.scale.x) * pull;
    this.mouth.scale.y += (0.39 + 0.69 * tug - this.mouth.scale.y) * pull;
    this.mouth.x += (57 - this.mouth.x) * pull;
    this.left.scale.x += (2.91 - this.left.scale.x) * pull;
    this.right.scale.x += (2.66 - this.right.scale.x) * pull;
    this.spray.visible = false;
    this.reply.visible = false;
  }

  private sneeze(spray: Sprite, u: number, strength: number) {
    const arc = midwayArc(u, 1);
    spray.visible = arc > 0;
    spray.position.set(997 + 160 * u, 354 + 85 * u - 46 * arc);
    spray.scale.set(1.42 * arc * strength, 0.76 * arc * strength);
    spray.rotation = 0.03 + 1.48 * u;
  }

  frame(t: number) {
    this.cup.scale.y = 1;
    this.egg.scale.y = 1;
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
  private court: 'ordinary' | 'armed' | number = 'ordinary';
  private pitch = -2.18;
  private ceiling = 0;
  private narrow = 0;
  private reach = 0;
  private shallow = 0;
  private crowded = 0;
  private opening = 0;
  private across = 0;
  private pressure = 0;

  constructor(art: MidwaySheet) {
    this.scope = new Peppermill(this.view, art);
    this.royal = new Sneeze(this.view, art);
    this.crown = midwayJoint(this.view, art, 'finial', 970, 161, 32, 47);
    this.drops.push(midwayJoint(this.view, art, 'syrup', 1046, 473, 20, 0));
    this.drops.push(midwayJoint(this.view, art, 'syrup', 1072, 474, 20, 0));
  }

  /** The egg must stay below the crop even when the main dome is above a landscape phone. */
  fitSky(top: number, visible: number) {
    this.crowded = 0;
    this.pressure = 0;
    this.across = 1536 * visible;
    this.ceiling = Math.max(0, -1024 * top);
    this.opening = this.ceiling;
    this.shallow = ease.smoothstep((this.ceiling - 248) / 98);
    const wide = ease.smoothstep((visible - 0.76) / 0.12);
    const tablet = ease.smoothstep((visible - 0.59) / 0.12) - wide;
    const compact = ease.smoothstep((visible - 0.47) / 0.12);
    this.narrow = compact - wide;
    // Reach past centred fight calls on phones. Tall crops already put the lens to the left.
    const phone = ease.smoothstep((visible - 0.31) / 0.12) - compact;
    this.reach = 0.38 * phone + 0.08 * this.narrow + 0.25 * tablet;
    const upper = 0.46 - 0.105 * phone - 0.13 * this.narrow - 0.06 * tablet;
    this.pitch =
      -2.64 +
      Math.max(-0.02, Math.min(upper, (140 - 0.45 * this.ceiling) / 250));
  }

  /** Only the full bill's curtain releases the egg, never the first of a pair. */
  reign(freed?: number, layout?: Layout) {
    if (typeof this.court !== 'number') this.court = freed ?? 'armed';
    if (!layout) return;
    // When a cutout pushes the right boss inboard, set the brass stop
    // deeper and swing under its plate before the king ever leaves his cup.
    const { board, width, ui } = layout;
    const edge = board.bout.right - board.bout.flank;
    this.crowded = board.split
      ? (ease.smoothstep((0.67 - edge / width) / 0.055) * ui) / board.plateScale
      : 0;
    this.pressure = board.shallow ? 1 : this.crowded;
    // The crown's centre sits 51 design units below the highest arc.
    // A shallow board puts its coin across that arc instead of the gun.
    const row = board.shallow
      ? board.numbersY + 15 * ui
      : board.gaugeY + 13 * ui;
    const space = (row * this.across) / width - 51;
    const drop = Math.min(
      329 - this.ceiling,
      space * Math.min(1, 1.4 * this.pressure),
    );
    this.opening = this.ceiling + Math.max(0, drop);
  }

  private cork(age: number, lock: number, throwTo: number) {
    const { crown, scope } = this;
    const seat = ease.smoothstep((age - 0.57) / 0.35) * lock;
    this.royal.crouch(this.opening, seat);
    crown.x += (this.royal.egg.x - crown.x) * seat;
    crown.y += (this.royal.crownLine - crown.y) * seat;
    const arc = midwayArc(age - 1.06, 0.66) * lock;
    const headroom = Math.max(0, crown.y - this.opening - 90);
    crown.x += (scope.lipX - crown.x) * throwTo - (88 - 18 * this.narrow) * arc;
    crown.y +=
      (scope.lipY - crown.y) * throwTo -
      Math.min(61 - 48 * this.narrow, headroom) * arc;
    crown.rotation +=
      (scope.pivot.rotation + 4.21 - crown.rotation) * throwTo - 0.6 * arc;
    crown.scale.set(1 + 0.29 * seat, 1 + 0.26 * arc - 0.18 * throwTo);
    crown.zIndex = 4;
  }

  private yank(age: number, lock: number, tug: number, tilt: number) {
    const pull = ease.smoothstep((age - 1.72) / 0.57) * lock;
    const { egg } = this.royal;
    const crop = Math.max(this.shallow, this.pressure);
    this.royal.strain(pull, tug, tilt, 0.27 * crop);
    if (pull <= 0) return;
    const jump = midwayArc(age - 1.72, 0.57) * lock;
    const direction = this.scope.pivot.rotation - 0.5;
    // Keep the lip inside the yolk even at maximum extension on an ultrawide crop.
    const stretch = (42 + 10 * tug) * (1 - 0.24 * crop);
    const x = this.scope.lipX + Math.cos(direction) * stretch;
    const y = this.scope.lipY + Math.sin(direction) * stretch;
    egg.x += (x - egg.x) * pull - 68 * jump;
    egg.y += (y - egg.y) * pull - (36 - 22 * crop) * jump;
  }

  /** Rack, catch the crown prongs first, swallow the king and strain against the lodged yolk. */
  private imprison(time: number, wreck: MidwayWreck | null) {
    const free =
      typeof this.court === 'number' ? Math.max(0, time - this.court) : 0;
    if (!wreck || wreck.elapsed <= 0.57 || free >= 0.65) {
      if (this.crown.scale.x === 1) return;
      this.scope.jam(0, 0, 0, 0);
      this.royal.strain(0, 0, 0, 0);
      this.crown.scale.set(1);
      return;
    }
    const age = wreck.elapsed - free;
    const lock = 1 - ease.smoothstep(free / 0.65);
    const turn = ease.smoothstep((age - 0.57) / 0.58) * lock;
    const plug = ease.smoothstep((age - 1.06) / 0.66) * lock;
    const recoil = midwayArc(age - 1.72, 0.33) + midwayArc(age - 2.29, 0.4);
    const effort = Math.max(0, age - 2.29) % 2.08;
    const tug = midwayArc(effort, 0.82) + 0.68 * midwayArc(effort - 1.05, 0.47);
    const shove = wreck.swing;
    const fight = Math.sin(13 * effort) * tug;
    const pitch =
      this.pitch -
      0.18 * this.pressure +
      (0.08 * recoil + 0.061 * fight + 0.047 * shove) *
        (1 - 0.6 * Math.max(this.shallow, this.pressure));
    this.scope.jam(
      turn,
      pitch,
      17 - 14 * recoil + 9 * tug - 5 * shove,
      this.reach + 0.28 * this.crowded,
    );
    this.cork(age, lock, plug);
    this.yank(age, lock, tug, -0.23 + 0.55 * fight + 0.27 * shove);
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
    if (this.court !== 'ordinary') this.imprison(time, wreck);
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
