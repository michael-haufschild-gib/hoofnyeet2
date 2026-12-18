import { Container, Graphics, type Texture } from 'pixi.js';
import type { PadBox } from '../controls';
import { laneDepth } from './players/runway';
import { strikeBeat, weighKick } from '../sim/combat/kick';
import { rampage } from '../sim/combat/slay';
import { driveReady } from '../sim/combat/strike';
import { REACH, STRIKE } from '../sim/tuning';
import type { Enemy, FuryState, Side } from '../sim/types/types';
import type { FuryArt } from './art';
import type { CastView } from './cast';
import { fitWord, Keycap, inkLabel } from './controls/keycap';
import { SpecialPad } from './controls/special-pad';
import { PadStains } from './gear/stains';
import type { Layout } from './stage';

const HOOF = 0xe32e4e;
const YEET = 0x15afa5;
const HOT = 0xfff3a0;
const GOLD = 0xffc51d;
const INK = 0x210e21;
/** Seconds before a strike that its timing ring starts growing. */
const CUE = 0.9;
const MAX_RINGS = 6;

function landingSide(e: Enemy): Side {
  if (e.path.type !== 'arc') return e.side;
  return e.path.to < 0 ? -1 : 1;
}

/** One read of a lane drives the ground ring, thumb cue and off-screen alert together. */
export class Incoming {
  readonly times: number[] = [];
  live = false;
  loaded = false;
  beyond: 'clear' | 'ordinary' | 'urgent' = 'clear';

  read(s: FuryState, side: Side, span: number, cast: CastView) {
    this.times.length = 0;
    let target: Enemy | undefined;
    this.beyond = 'clear';
    for (const e of s.enemies) {
      if (landingSide(e) !== side || e.crossed) continue;
      target = weighKick(s, side, e, target);
      this.arrival(s, e, span, cast);
    }
    this.live = !!target && target.kind !== 'vip';
    this.loaded = !!target && driveReady(s, target);
    this.times.sort((a, b) => a - b);
  }

  private arrival(s: FuryState, e: Enemy, span: number, cast: CastView) {
    if (e.kind === 'vip') return;
    if (cast.outside(e.uid, span + 20))
      this.warn(e.kind === 'runner' || e.kind === 'boss');
    const at = strikeBeat(s, e);
    if (at === null) return;
    const due = at - s.time;
    if (due <= CUE && due >= -0.12) this.times.push(due);
  }

  private warn(urgent: boolean) {
    if (urgent) this.beyond = 'urgent';
    else if (this.beyond === 'clear') this.beyond = 'ordinary';
  }
}

class LegPad {
  readonly cap = new Keycap();
  readonly stains: PadStains;
  private readonly rings = new Graphics();
  private readonly arrow = new Graphics();
  private readonly word = inkLabel('', 64);
  private readonly side: Side;

  constructor(side: Side, blot: Texture, roll: () => number) {
    this.side = side;
    this.stains = new PadStains(blot, roll);
    this.word.text = side === -1 ? 'HOOF' : 'YEET';
    this.cap.top.addChild(this.stains.view, this.rings, this.arrow, this.word);
  }

  private resize(box: PadBox, density: number) {
    const { w } = box;
    const h = this.cap.faceHeight;
    const x = w * (0.5 - this.side * 0.063);
    fitWord(this.word, x, h * 0.49, w * 0.69, h * 0.72, density);
    this.word.rotation = this.side * 0.024;
    const radius = Math.min(h * 0.19, w * 0.066);
    this.arrow
      .clear()
      .poly([-0.4, -1, 0.64, 0, -0.4, 1, -1, 0.57, -0.4, 0, -1, -0.57])
      .fill(0xfff3d8)
      .stroke({ color: INK, width: 0.3, join: 'round' });
    this.arrow.position.set(w * (0.5 + this.side * 0.37), h * 0.5);
    this.arrow.scale.set(this.side * radius, radius);
  }

  private timing(box: PadBox, lane: Incoming) {
    const w = box.w;
    const h = this.cap.faceHeight;
    const r = this.cap.radius;
    const unit = Math.min(box.ui, h / 62);
    this.rings.clear();
    const count = Math.min(lane.times.length, MAX_RINGS);
    for (let i = 0; i < count; i += 1) {
      const due = lane.times[i] ?? CUE;
      const full = 1 - Math.max(0, due) / CUE;
      const pad = 4 * unit + (1 - full) * (h * 0.4 - 4 * unit);
      this.rings
        .roundRect(pad, pad, w - 2 * pad, h - 2 * pad, Math.max(2, r - pad))
        .stroke({
          color: 0xfff9d8,
          width: unit * (i === 0 ? 3 : 2),
          alpha: 0.25 + full * 0.5,
        });
    }
    if (lane.live) {
      const edge = 3.5 * unit;
      this.rings
        .roundRect(edge, edge, w - edge * 2, h - edge * 2, r - edge)
        .stroke({ color: HOT, width: 5 * unit });
    }
  }

  update(s: FuryState, layout: Layout, lane: Incoming, dt: number) {
    const side = this.side;
    const box = layout.pads[side === -1 ? 'L' : 'R'];
    if (s.pony.queued[side]) this.cap.press();
    if (this.cap.lay(box, side === -1 ? HOOF : YEET, dt))
      this.resize(box, layout.board.density);
    this.stains.lay(box, this.cap.faceHeight, dt);
    this.word.tint = s.meter.armed ? HOT : 0xffffff;
    const last = s.pony.lastKick;
    const locked =
      s.time < s.pony.locks[side] &&
      last.side === side &&
      last.grade === 'whiff';
    this.arrow.tint = locked ? 0x9b778f : lane.loaded ? GOLD : 0xffffff;
    this.timing(box, lane);
  }
}

/** The three arcade keys and the two lanes that cue each kick. */
export class Pads {
  readonly view = new Container();
  readonly marks = new Graphics();
  private readonly arrows = new Graphics();
  private readonly legs: Record<Side, LegPad>;
  private readonly special: SpecialPad;
  private readonly lane = new Incoming();
  private stop = -1;

  constructor(art: FuryArt, roll: () => number) {
    const blot = art.common('carnage/splat');
    this.legs = {
      [-1]: new LegPad(-1, blot, roll),
      1: new LegPad(1, blot, roll),
    };
    this.special = new SpecialPad(art);
    this.view.addChild(
      this.legs[-1].cap.view,
      this.special.view,
      this.legs[1].cap.view,
      this.arrows,
    );
  }

  /** Somebody has died on `side`, and some of them is now on the button. */
  splash(side: Side) {
    this.legs[side].stains.splash();
  }

  /** Drive the key down to the rim the instant the kick lands. */
  press(side: Side) {
    this.legs[side].cap.press();
  }

  private drawMark(side: Side, reach: number) {
    const { live, times, loaded } = this.lane;
    const color = side === -1 ? HOOF : YEET;
    const hot = loaded ? GOLD : live ? HOT : color;
    this.marks
      .ellipse(side * (reach + 60) * 0.5, 10, (reach - 60) * 0.5, 12)
      .fill({ color, alpha: live ? 0.22 : 0.1 })
      .ellipse(side * STRIKE, 10, 30, 9)
      .fill({ color: hot, alpha: live ? 0.7 : 0.32 })
      .ellipse(side * STRIKE, 10, 30, 9)
      .stroke({ color: 0xffffff, width: 3, alpha: live ? 0.86 : 0.4 });
    if (loaded) {
      const x = side * STRIKE;
      this.marks
        .poly([
          x - side * 10,
          1,
          x + side * 9,
          10,
          x - side * 10,
          19,
          x - side * 5,
          10,
        ])
        .fill(GOLD)
        .stroke({ color: INK, width: 3, join: 'round' });
    }
    const next = times[0];
    if (next === undefined) return;
    const early = Math.max(0, next);
    const open = early * 150;
    this.marks.ellipse(side * STRIKE, 10, 30 + open, 9 + open * 0.3).stroke({
      color: live ? HOT : 0xffffff,
      width: 4,
      alpha: 0.9 - early * 0.7,
    });
  }

  private warn(side: Side, layout: Layout, time: number) {
    if (this.lane.beyond === 'clear') return;
    const { ui, safe } = layout;
    const edge = (23 - Math.sin(time * 9) * 4) * ui;
    const x = side === -1 ? safe.left + edge : layout.width - safe.right - edge;
    const y = layout.ground - 70 * layout.zoom;
    const r = 16 * ui;
    this.arrows
      .poly([x - side * r, y - r, x + side * r, y, x - side * r, y + r])
      .fill(this.lane.beyond === 'urgent' ? 0xff5640 : 0xffe066)
      .stroke({ color: INK, width: 3, join: 'round' });
  }

  /** Settle the springs, update the special bank and read both approaches. */
  update(s: FuryState, layout: Layout, cast: CastView, dt: number) {
    this.marks.clear();
    this.arrows.clear();
    const reach = REACH * s.mods.reach * (rampage(s) ? 1.5 : 1);
    for (const side of [-1, 1] as const) {
      const leg = this.legs[side];
      if (this.stop !== s.stop) leg.stains.wash();
      this.lane.read(s, side, layout.span, cast);
      this.drawMark(side, reach - laneDepth(layout.span, reach));
      this.warn(side, layout, s.time);
      leg.update(s, layout, this.lane, dt);
    }
    this.stop = s.stop;
    this.special.update(s, layout, dt);
  }
}
