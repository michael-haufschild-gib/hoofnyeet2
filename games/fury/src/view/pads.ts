import { Container, Graphics, Text, type Texture } from 'pixi.js';
import { kickable } from '../sim/combat/kick';
import { rampage } from '../sim/combat/slay';
import { REACH, STRIKE } from '../sim/tuning';
import type { FuryState, Side } from '../sim/types/types';
import { PadStains } from './gear/stains';
import { uiScale } from './hud';
import { DISPLAY_FONT } from './popups';
import type { Layout } from './stage';

const HOOF = 0xe8364f;
const YEET = 0x2ab7a9;

function padLabel(word: string) {
  const text = new Text({
    text: word,
    style: {
      fontFamily: DISPLAY_FONT,
      fontSize: 64,
      fill: 0xffffff,
      stroke: { color: 0x1c0a14, width: 9, join: 'round' },
    },
  });
  text.anchor.set(0.5);
  return text;
}

/** Where one pad sits: half the bottom panel when tall, a corner when wide. */
function padBox(left: boolean, layout: Layout) {
  const ui = uiScale(layout);
  const gap = 10 * ui;
  const tall = layout.portrait;
  const w = tall ? layout.width / 2 - gap * 1.5 : 150 * ui;
  const h = tall ? layout.height - layout.play - gap * 2 : 84 * ui;
  const x = left ? gap : layout.width - gap - w;
  return { x, y: layout.height - gap - h, w, h, ui };
}

/** Seconds before an arrival's beat that its cue starts to show. */
const CUE = 0.9;

/** Most arrivals one pad shows a cue for at a time. */
const CUES = 6;

/**
 * Seconds until each attacker on `side` stands on its beat, soonest first:
 * everyone whose cue is showing, and no more than fit on a pad.
 */
function dues(s: FuryState, side: Side) {
  const list: number[] = [];
  for (const e of s.enemies) {
    const inbound = e.path.type !== 'hold' && e.path.type !== 'arc';
    if (e.side !== side || !inbound || e.crossed || e.kind === 'vip') continue;
    const due = e.at - s.time;
    if (due <= CUE && due >= -0.12) list.push(due);
  }
  return list.sort((a, b) => a - b).slice(0, CUES);
}

/** True when this leg's last kick went at nothing, so its pad shows the lockout. */
function whiffed(s: FuryState, side: Side) {
  const last = s.pony.lastKick;
  return last.grade === 'whiff' && last.side === side;
}

function padTone(left: boolean, locked: boolean, armed: boolean) {
  if (locked) return 0x4a3a44;
  if (armed) return 0xffa51e;
  return left ? HOOF : YEET;
}

/**
 * The two buttons, the strike marks on the ground and the arrows that warn of
 * attackers still off screen. Buttons are drawn here; taps arrive elsewhere.
 */
export class Pads {
  readonly view = new Container();
  /** Ground marks, in world units; lives under the actors. */
  readonly marks = new Graphics();
  private readonly shapes = new Graphics();
  /** Timing cues and warnings, drawn over whatever the pads are wearing. */
  private readonly cues = new Graphics();
  private readonly hoof = padLabel('HOOF');
  private readonly yeet = padLabel('YEET');
  private readonly pressed = { left: 0, right: 0 };
  private readonly stains: { left: PadStains; right: PadStains };
  private stop = -1;

  constructor(blot: Texture, roll: () => number) {
    const left = new PadStains(blot, roll);
    const right = new PadStains(blot, roll);
    this.stains = { left, right };
    this.view.addChild(
      this.shapes,
      left.view,
      right.view,
      this.cues,
      this.hoof,
      this.yeet,
    );
  }

  /** Somebody has died on `side`, and some of them is now on the button. */
  splash(side: Side) {
    (side === -1 ? this.stains.left : this.stains.right).splash();
  }

  private launder(s: FuryState, layout: Layout, dt: number) {
    const { left, right } = this.stains;
    if (s.stop !== this.stop) {
      this.stop = s.stop;
      left.wash();
      right.wash();
    }
    left.lay(padBox(true, layout), dt);
    right.lay(padBox(false, layout), dt);
  }

  /** Lights a pad up for a moment after a tap. */
  press(side: Side) {
    if (side === -1) this.pressed.left = 1;
    else this.pressed.right = 1;
  }

  /** A kick that spare eyes are holding back keeps its pad held down. */
  private showHold(s: FuryState) {
    const hold = s.pony.queued;
    if (hold[-1]?.bided) this.pressed.left = 1;
    if (hold[1]?.bided) this.pressed.right = 1;
  }

  /** A ring that closes on the strike mark as the next arrival's beat nears. */
  private drawApproach(s: FuryState, side: Side, color: number) {
    const [next] = dues(s, side);
    if (next === undefined) return;
    const early = Math.max(0, next);
    const open = early * 150;
    this.marks
      .ellipse(side * STRIKE, 10, 30 + open, 9 + open * 0.3)
      .stroke({ color, width: 4, alpha: 0.9 - early * 0.7 });
  }

  private drawMark(s: FuryState, side: Side, time: number, reach: number) {
    const live = s.enemies.some((e) => kickable(s, e, side));
    const glow = live ? 0.7 + Math.sin(time * 18) * 0.2 : 0.4;
    const color = side === -1 ? HOOF : YEET;
    const hot = live ? 0xfff2a8 : color;
    this.marks
      .ellipse(side * (reach + 60) * 0.5, 10, (reach - 60) * 0.5, 12)
      .fill({ color, alpha: live ? 0.22 : 0.1 })
      .ellipse(side * STRIKE, 10, 30, 9)
      .fill({ color: hot, alpha: glow * 0.8 })
      .ellipse(side * STRIKE, 10, 30, 9)
      .stroke({ color: 0xffffff, width: 3, alpha: glow });
    this.drawApproach(s, side, live ? 0xfff2a8 : 0xffffff);
  }

  private drawMarks(s: FuryState, time: number) {
    this.marks.clear();
    const reach = REACH * s.mods.reach * (rampage(s) ? 1.5 : 1);
    this.drawMark(s, -1, time, reach);
    this.drawMark(s, 1, time, reach);
  }

  /**
   * The same cue on the button itself, where no blood, banner or bad trip can
   * cover it: a light that fills the pad as the next arrival's beat nears,
   * and a ring for everyone due after that, each reaching the rim on its beat.
   */
  private drawCue(s: FuryState, side: Side, layout: Layout) {
    const [next, ...later] = dues(s, side);
    if (next === undefined) return;
    const { x, y, w, h, ui } = padBox(side === -1, layout);
    const live = s.enemies.some((e) => kickable(s, e, side));
    const grown = (due: number) => {
      const full = 1 - Math.max(0, due) / CUE;
      return this.cues.roundRect(
        x + (w * (1 - full)) / 2,
        y + (h * (1 - full)) / 2,
        w * full,
        h * full,
        22 * ui * full,
      );
    };
    const full = 1 - Math.max(0, next) / CUE;
    grown(next).fill({
      color: live ? 0xfff2a8 : 0xffffff,
      alpha: 0.1 + full * 0.22,
    });
    for (const due of later)
      grown(due).stroke({
        color: 0xffffff,
        width: 3 * ui,
        alpha: 0.75 - (due / CUE) * 0.5,
      });
    if (!live) return;
    this.cues
      .roundRect(x + 3 * ui, y + 3 * ui, w - 6 * ui, h - 6 * ui, 20 * ui)
      .stroke({ color: 0xfff2a8, width: 5 * ui, alpha: 0.95 });
  }

  private drawPad(side: Side, layout: Layout, locked: boolean, armed: boolean) {
    const left = side === -1;
    const press = left ? this.pressed.left : this.pressed.right;
    const text = left ? this.hoof : this.yeet;
    const box = padBox(left, layout);
    const { x, w, h, ui } = box;
    const y = box.y + press * 5 * ui;
    const solid = layout.portrait ? 1 : 0.55 + press * 0.4;
    this.shapes
      .roundRect(x, box.y + 7 * ui, w, h, 22 * ui)
      .fill({ color: 0x0c060c, alpha: layout.portrait ? 1 : 0.5 })
      .roundRect(x, y, w, h, 22 * ui)
      .fill({ color: padTone(left, locked, armed), alpha: solid })
      .roundRect(x + 6 * ui, y + 6 * ui, w - 12 * ui, h * 0.42, 16 * ui)
      .fill({ color: 0xffffff, alpha: 0.12 + press * 0.3 });
    text.position.set(x + w / 2, y + h / 2);
    text.scale.set(Math.min(w / 190, h / 90) * (1 + press * 0.12));
    text.alpha = locked ? 0.5 : 1;
  }

  private drawArrows(s: FuryState, layout: Layout, time: number) {
    const ui = uiScale(layout);
    for (const side of [-1, 1] as const) {
      const hidden = s.enemies.filter(
        (e) => e.side === side && e.d > layout.span + 20 && e.kind !== 'vip',
      );
      if (hidden.length === 0) continue;
      const urgent = hidden.some(
        (e) => e.kind === 'runner' || e.kind === 'boss',
      );
      const bob = Math.sin(time * 9) * 5 * ui;
      const x = side === -1 ? 22 * ui - bob : layout.width - 22 * ui + bob;
      const y = layout.ground - 70 * layout.zoom;
      const size = 16 * ui;
      this.cues
        .poly([
          x - side * size,
          y - size,
          x + side * size,
          y,
          x - side * size,
          y + size,
        ])
        .fill({ color: urgent ? 0xff4a3a : 0xffe066, alpha: 0.9 })
        .stroke({ color: 0x1c0a14, width: 3 });
    }
  }

  /** Redraws pads, marks and warnings for this frame. */
  update(s: FuryState, layout: Layout, time: number, dt: number) {
    this.pressed.left = Math.max(0, this.pressed.left - dt * 7);
    this.pressed.right = Math.max(0, this.pressed.right - dt * 7);
    this.showHold(s);
    this.shapes.clear();
    this.cues.clear();
    this.launder(s, layout, dt);
    this.drawMarks(s, time);
    const armed = s.meter.armed && Math.floor(time * 8) % 2 === 0;
    for (const side of [-1, 1] as const) {
      const locked = time < s.pony.locks[side] && whiffed(s, side);
      this.drawPad(side, layout, locked, armed);
      if (!locked) this.drawCue(s, side, layout);
    }
    this.drawArrows(s, layout, time);
  }
}
