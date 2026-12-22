import { Container, Graphics, GraphicsContext, Sprite } from 'pixi.js';
import type { Json } from '../../../../packages/core/src/index';
import type { PadBox } from '../controls';
import { approachesLane, laneDepth, tinWarning } from './players/runway';
import { STRIKE_CUE, type KickPreview } from '../sim/combat/carry';
import { specialRunning } from '../sim/combat/special';
import { LEGS, strikeBeat, weighKick } from '../sim/combat/kick';
import { oppositionLeft } from '../sim/combat/charge';
import { autoInSight } from '../sim/combat/supers';
import { awardWindow } from '../sim/types/lessons';
import { rampage } from '../sim/combat/slay';
import { driveReady } from '../sim/combat/strike';
import { REACH, STEP, STRIKE } from '../sim/tuning';
import type { Enemy, FuryState, Side } from '../sim/types/types';
import type { FuryArt } from './art';
import { TIN_HAT, type CastView } from './cast';
import { roadside } from './controls/pennant';
import { PowerPad, previewingPad } from './controls/power-pad';
import { fitWord, Keycap, inkLabel } from './controls/keycap';
import { LandingRing, STRIKE_MARK } from './controls/landing-ring';
import { ringLettering } from './controls/print';
import { StrikeRings } from './controls/shoe';
import { SpecialPad } from './controls/special-pad';
import { PadStains } from './gear/stains';
import type { Layout } from './stage';

const HOOF = 0xed2947;
const YEET = 0x08b8a9;
const HOT = 0xfff3a0;
const GOLD = 0xffc51d;
const INK = 0x210e21;
const COUNT_LIFT = 0.2;
const earlier = (a: number, b: number) => a - b;

/** One read of a lane drives the ground ring, thumb cue and off-screen alert together. */
export class Incoming {
  private readonly press: KickPreview = {
    d: 0,
    x: 0,
    y: 0,
    side: 1,
    at: 0,
    rank: 0,
    targetD: 0,
    special: false,
  };
  readonly times: number[] = [];
  live = false;
  loaded = false;
  lateShot = false;
  tin: ReturnType<typeof tinWarning> = '';
  beyond: 'clear' | 'ordinary' | 'urgent' = 'clear';

  get wait() {
    return this.tin === 'WAIT';
  }

  read(s: FuryState, side: Side, span: number, cast: CastView) {
    this.times.length = 0;
    // A press now lands after the next tick advances recovery and mercy.
    this.press.at = (Math.round(s.time / STEP) + 1) * STEP;
    this.press.special = specialRunning(s.meter.special, s.step + 1);
    let target: Enemy | undefined;
    let incoming: Enemy | undefined;
    let first = STRIKE_CUE;
    this.beyond = 'clear';
    for (const e of s.enemies) {
      if (!approachesLane(e, side)) continue;
      target = weighKick(s, side, e, target, this.press);
      const due = this.arrival(s, e, span, cast);
      if (due !== undefined && (!incoming || due < first)) {
        first = due;
        incoming = e;
      }
    }
    this.times.sort(earlier);
    this.aim(s, target, incoming);
  }

  private aim(s: FuryState, target?: Enemy, incoming?: Enemy) {
    this.tin = tinWarning(s, this.press, target, incoming);
    this.live = !this.wait && !!target && target.kind !== 'vip';
    this.loaded = !this.tin && !!target && driveReady(s, target, this.press);
    // The late alert punctuates the arrow. The helmet occupies that slot during WAIT.
    this.lateShot = this.live && target?.kind === 'shot' && target.at < s.time;
  }

  private arrival(s: FuryState, e: Enemy, span: number, cast: CastView) {
    if (e.kind === 'vip') return;
    if (cast.outside(e.uid, span + 20))
      this.warn(e.kind === 'runner' || e.kind === 'boss');
    const at = strikeBeat(s, e);
    if (at === null) return;
    const due = at - s.time;
    if (due > STRIKE_CUE || due < -0.12) return;
    this.times.push(due);
    return due;
  }

  private warn(urgent: boolean) {
    if (urgent) this.beyond = 'urgent';
    else if (this.beyond === 'clear') this.beyond = 'ordinary';
  }
}

function floorInk(context = new GraphicsContext()) {
  context.batchMode = 'batch';
  return { context, reach: 0 };
}

/** Each ring can cross the centre. Preserve paint order in a single batch. */
class StrikeSpot {
  private readonly plate = new Graphics();
  private readonly variants = [floorInk(this.plate.context)];
  private readonly ring: LandingRing;
  private readonly side: Side;

  constructor(floor: Container<Graphics | LandingRing>, side: Side) {
    this.side = side;
    this.ring = new LandingRing(side);
    floor.addChild(this.plate, this.ring);
    this.plate.once('destroyed', () => {
      this.variants.forEach(({ context }) => {
        if (!context.destroyed) context.destroy();
      });
    });
  }

  update(lane: Incoming, reach: number) {
    this.ring.closeIn(lane.times[0]);
    // One plate per combination, redrawn in place after a turn or reach change.
    const key = Number(lane.live) + 2 * Number(lane.loaded);
    const ink = (this.variants[key] ??= floorInk());
    if (ink.context !== this.plate.context) {
      this.plate.context = ink.context;
      this.ring.tint = lane.live ? HOT : 0xffffff;
    }
    if (ink.reach === reach) return;
    ink.reach = reach;
    this.paint(lane, reach);
  }

  private paint({ live, loaded }: Incoming, reach: number) {
    const side = this.side;
    const { radius, height, y } = STRIKE_MARK;
    const color = side === -1 ? HOOF : YEET;
    const hot = loaded ? GOLD : live ? HOT : color;
    this.plate
      .clear()
      .ellipse(side * (reach + 60) * 0.5, y, (reach - 60) * 0.5, 12)
      .fill({ color, alpha: live ? 0.22 : 0.1 })
      .ellipse(side * STRIKE, y, radius, height)
      .fill({ color: hot, alpha: live ? 0.7 : 0.32 })
      .ellipse(side * STRIKE, y, radius, height)
      .stroke({ color: 0xffffff, width: 3, alpha: live ? 0.86 : 0.4 });
    if (loaded) {
      const x = side * STRIKE;
      this.plate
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
  }
}

class LegPad {
  readonly cap: Keycap;
  readonly stains: PadStains;
  private readonly rings = new StrikeRings();
  private readonly arrow = new Graphics();
  private readonly alarm = new Graphics({ label: 'late shot' })
    .poly([-1.03, -1.22, -0.56, -0.7, -0.63, -1.39])
    .poly([-1.03, 1.22, -0.56, 0.73, -0.63, 1.39])
    .fill(HOT)
    .stroke({ color: INK, width: 0.12, join: 'round' })
    .poly([-0.25, -0.55, 0.08, -0.55, 0.02, 0.12, -0.21, 0.12])
    .circle(-0.1, 0.38, 0.15)
    .fill(INK);
  private readonly word = inkLabel('', 64);
  private readonly wait = ringLettering(64);
  private readonly twice = ringLettering(64);
  private readonly thrice = ringLettering(64);
  private shown?: Incoming['tin'];
  private readonly hat: Sprite;
  private readonly side: Side;

  constructor(side: Side, art: FuryArt, roll: () => number) {
    this.side = side;
    this.cap = new Keycap(side);
    this.stains = new PadStains(art.common('carnage/splat'), roll);
    this.hat = new Sprite(art.get(TIN_HAT));
    this.hat.label = 'tin warning';
    this.hat.anchor.set(0.5);
    this.wait.text = 'WAIT';
    this.wait.tint = 0xbfeaff;
    this.twice.text = '×2';
    this.thrice.text = '×3';
    this.twice.tint = this.thrice.tint = HOT;
    this.word.text = side === -1 ? 'HOOF' : 'YEET';
    const top = this.cap.top;
    top.addChild(this.stains.view, this.rings, this.arrow, this.alarm);
    top.addChild(this.hat, this.wait, this.twice, this.thrice, this.word);
  }

  private resize(box: PadBox, density: number) {
    const { w } = box;
    const h = this.cap.faceHeight;
    const x = w * (0.5 - this.side * 0.077);
    fitWord(this.word, x, h * 0.485, w * 0.635, h * 0.73, density);
    this.word.rotation = this.side * 0.042;
    // A passing drive can cancel WAIT in one tick. Only the arrow slot changes.
    const edge = w * (0.5 + this.side * 0.36);
    const cap = Math.min(w * 0.18, Math.max(15, h * 0.4));
    const size = cap / Math.max(this.hat.texture.height, 1);
    this.hat.scale.set(this.side * size, size);
    const strip = w * 0.196;
    fitWord(this.wait, edge, h * 0.73, Math.max(24, strip), h * 0.3, density);
    this.wait.scale.x *= Math.min(1, strip / this.wait.width);
    this.hat.position.set(edge, h * 0.69 - (this.wait.height + cap) * 0.5);
    // Lift the helmet by a fifth for a count, then fill the pocket below the brim.
    const top = this.hat.y + cap * (0.5 - COUNT_LIFT) + h * 0.02;
    const bottom = h * 0.89;
    const mid = (top + bottom) / 2;
    fitWord(this.twice, edge, mid, strip, bottom - top, density);
    fitWord(this.thrice, edge, mid, strip, bottom - top, density);
    this.rings.fit(this.side, w, h, Math.min(box.ui, h / 62), HOT);
    const radius = Math.min(h * 0.254, w * 0.088);
    this.arrow
      .clear()
      .poly([
        -0.99, -0.45, -0.29, -0.45, -0.27, -1, 1, 0.04, -0.27, 1, -0.28, 0.51,
        -1, 0.47, -0.79, 0.04,
      ])
      .fill(0xfffbe0)
      .stroke({ color: INK, width: 0.235, join: 'round' })
      .poly([
        -0.61, 0.11, 0.05, 0.13, 0.65, -0.04, -0.12, 0.65, -0.12, 0.36, -0.72,
        0.32,
      ])
      .fill(0xffb63f);
    this.arrow.y = h * 0.49;
    this.arrow.scale.set(this.side * radius, radius);
    this.alarm.y = this.arrow.y;
    this.alarm.scale.copyFrom(this.arrow.scale);
  }

  update(s: FuryState, layout: Layout, lane: Incoming, dt: number) {
    const side = this.side;
    const box = layout.pads[side === -1 ? 'L' : 'R'];
    if (s.pony.queued[side]) this.cap.press();
    if (this.cap.lay(box, side === -1 ? HOOF : YEET, dt))
      this.resize(box, layout.board.density);
    this.stains.lay(box, this.cap.faceHeight, side, dt);
    const armed = s.meter.armed && oppositionLeft(s) && autoInSight(s, side);
    this.word.tint = armed ? HOT : 0xffffff;
    this.guide(s, lane, box.w);
    const unit = Math.min(box.ui, this.cap.faceHeight / 62);
    this.rings.cue(lane.times, lane.live, STRIKE_CUE, unit);
  }

  private guide(s: FuryState, lane: Incoming, width: number) {
    const side = this.side;
    const last = s.pony.lastKick;
    const locked =
      s.time < s.pony.locks[side] &&
      last.side === side &&
      last.grade === 'whiff';
    this.arrow.x = width * (0.5 + side * 0.346) + side * this.cap.top.y * 0.64;
    this.arrow.tint = lane.loaded ? GOLD : locked ? 0x9b778f : 0xffffff;
    this.alarm.x = this.arrow.x;
    this.alarm.visible = lane.lateShot && !lane.tin;
    if (this.shown === lane.tin) return;
    this.shown = lane.tin;
    this.arrow.visible = !lane.tin;
    this.hat.visible = !!lane.tin;
    this.hat.pivot.y = lane.wait ? 0 : this.hat.texture.height * COUNT_LIFT;
    this.wait.visible = lane.wait;
    this.twice.visible = lane.tin === '×2';
    this.thrice.visible = lane.tin === '×3';
  }
}

/** The arcade keys and the two lanes that cue each kick. */
export class Pads {
  readonly view = new Container();
  readonly marks = new Container<Graphics | LandingRing>();
  private readonly spots = {
    [-1]: new StrikeSpot(this.marks, -1),
    1: new StrikeSpot(this.marks, 1),
  };
  private readonly arrows = new Container({ label: 'approach warnings' });
  private readonly flags = {
    [-1]: roadside(this.arrows),
    1: roadside(this.arrows),
  };
  private readonly legs: Record<Side, LegPad>;
  private power?: PowerPad;
  private readonly special: SpecialPad;
  private readonly lane = new Incoming();
  private stop = -1;

  constructor(art: FuryArt, roll: () => number) {
    this.legs = {
      [-1]: new LegPad(-1, art, roll),
      1: new LegPad(1, art, roll),
    };
    this.special = new SpecialPad(art);
    this.view.addChild(
      this.legs[-1].cap.view,
      this.legs[1].cap.view,
      this.special.view,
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

  /** Flank the trick stamps in portrait. On a short stage clear the helmet at the outer rim. */
  private warn(side: Side, layout: Layout, time: number) {
    const { view, ordinary, urgent } = this.flags[side];
    view.visible = this.lane.beyond !== 'clear';
    if (!view.visible) return;
    urgent.visible = this.lane.beyond === 'urgent';
    ordinary.visible = !urgent.visible;
    const { ui, safe, ground, pads, portrait } = layout;
    const pad = side === -1 ? pads.L : pads.R;
    const gap = pad.y - ground;
    const w = portrait ? ui : Math.min(ui * 0.75, pad.w / 206, pad.h / 75);
    const h = portrait ? Math.min(ui, gap / 104) : Math.min(w, pad.h / 110);
    const sway = Math.sin(time * 9);
    const edge = (portrait ? 23 - 4 * sway : 20.5 - sway) * w;
    view.scale.set(side * w, h);
    view.x = side === -1 ? safe.left + edge : layout.width - safe.right - edge;
    view.y = portrait ? ground + gap * 0.34 : pad.y - 4 * h;
  }

  /** Settle the springs, update the special bank and read both approaches. */
  update(
    s: FuryState,
    layout: Layout,
    cast: CastView,
    dt: number,
    taps?: readonly Json[],
  ) {
    this.view.visible = s.phase !== 'dead' && !awardWindow(s);
    this.marks.visible = this.view.visible;
    if (!this.view.visible) return;
    const reach = REACH * s.mods.reach * (rampage(s) ? 1.5 : 1);
    const outer = reach - laneDepth(layout.span, reach);
    for (const side of LEGS) {
      const leg = this.legs[side];
      if (this.stop !== s.stop) leg.stains.wash();
      this.lane.read(s, side, layout.span, cast);
      this.spots[side].update(this.lane, outer);
      this.warn(side, layout, s.time);
      leg.update(s, layout, this.lane, dt);
    }
    this.stop = s.stop;
    const pendingSpecial = !!s.meter.solo || previewingPad(taps, 'S');
    if (layout.pads.P.w) this.power ??= new PowerPad(this.view, this.arrows);
    this.power?.update(s, layout, dt, previewingPad(taps, 'P'));
    this.special.update(s, layout, dt, pendingSpecial);
  }
}
