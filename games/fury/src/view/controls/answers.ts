import type { Side } from '../../sim/types/types';
import type { BitmapText } from 'pixi.js';
import { hitLabelArea, type HitLabelRoom, type Layout } from './layout';

type Wing = ReturnType<typeof hitLabelArea>;

/** A pooled award line sharing a wing with combat grades. */
export class HitCredit {
  readonly side: Side;
  readonly coins: boolean;
  readonly text: BitmapText;
  /** Everything paid since the last print, including identical prizes. */
  pending = 0;
  total = 0;
  prints = 0;
  cool = 0;
  life = 0;
  peak = 0;
  tall = 0;
  bottom = 0;

  constructor(side: Side, coins: boolean, text: BitmapText) {
    this.side = side;
    this.coins = coins;
    this.text = text;
  }

  /** Keep coins and points on opposite sides of the join above the grade. */
  fit(layout: Layout, room: HitLabelRoom) {
    const { ui } = layout;
    const box = hitLabelArea(layout, layout.cx + this.side, room);
    const { payTop: top, payHeight: height } = box;
    const { text, coins } = this;
    text.scale.set(1);
    const width = box.right - box.left;
    const join = box.left + width * 0.59;
    const space = width * (coins ? 0.41 : 0.59) - 2 * ui;
    const max = Math.min(height / text.height, coins ? 0.48 : 0.59);
    this.peak = Math.min(max, space / text.width);
    this.tall = box.boss ? Math.min(max, this.peak * 1.3) : this.peak;
    const dx = ui + text.width * this.peak * 0.5;
    text.position.set(join + (coins ? dx : -dx), top + height * 0.5);
    this.bottom = top + height + ui;
  }
}

/** Ink already on a numbered line keeps that line until the reply ends. */
export interface HitReply {
  grade: boolean;
  row?: number | undefined;
  reserved?: boolean;
  life: number;
  span: number;
}

function freshHit(a: HitReply, b: HitReply) {
  return a.span - b.span || b.life - a.life;
}

function gradeFirst(a: HitReply, b: HitReply) {
  return Number(b.grade) - Number(a.grade) || freshHit(a, b);
}

function seated(p: HitReply) {
  return p.reserved === true;
}

function keep(lane: HitReply[], limit: number) {
  while (lane.length > limit) {
    const old = lane.pop();
    if (old) old.life = 0;
  }
}

function occupied(lane: HitReply[], rows: number) {
  let taken = 0;
  for (const p of lane)
    if (p.row !== undefined && p.row < rows) taken |= 1 << p.row;
  return taken;
}

// The shortest phone has room for one mark. A hoof takes precedence over a bee or a ticket.
function seat(lane: HitReply[], rows: number, active: boolean) {
  lane.sort(gradeFirst);
  keep(lane, rows);
  let taken = occupied(lane, rows);
  for (const p of lane) {
    if (p.row === undefined || p.row >= rows) p.row = firstFree(taken);
    if (active) p.reserved = true;
    taken |= 1 << p.row;
  }
}

// The shared label pool holds at most fourteen replies.
function firstFree(taken: number) {
  let row = 0;
  while (taken & (1 << row)) row++;
  return row;
}

// The rim sits 52 units above centre. The shortest phones may use the
// clear lip of the rim, but never cross the finger on the dome.
function switchTop(layout: Layout, top: number, unit: number) {
  const { play, roof, ground, ui } = layout;
  const y = play * 0.42;
  if (roof) return ground + roof - y - 160 * unit;
  return Math.max(y - 52 * unit, Math.min(top + 34 * ui, y - 26 * unit));
}

// Match office/puzzle's 600 × 475 stage. Reserve one rectangle for the entire
// press instead of following the movement of the spring with the text.
function apart(box: Wing, layout: Layout, side: Side) {
  const { width, play, cx, ui } = layout;
  const unit = Math.min(width / 600, play / 475);
  const top = Math.max(box.top, box.payTop + box.payHeight + ui);
  const ceiling = switchTop(layout, top, unit);
  if (box.bottom <= ceiling) return false;
  const edge = side > 0 ? box.right - cx : cx - box.left;
  const margin = Math.min(295 * unit, edge - 85 * ui);
  if (margin >= 247 * unit) {
    if (side > 0) box.left = Math.max(box.left, cx + margin);
    else box.right = Math.min(box.right, cx - margin);
  } else {
    if (ceiling - top < 18 * ui) return false;
    box.bottom = ceiling;
  }
  box.top = top;
  return box.bottom > top;
}

/** Return a fixed row height beside a button, or zero for the usual floating labels. */
export function fitReplies(
  lane: HitReply[],
  layout: Layout,
  box: Wing,
  side: Side,
  active: boolean,
) {
  const protectedSide = active || lane.some(seated);
  const bottom = box.bottom;
  if (protectedSide && apart(box, layout, side)) {
    const height = box.bottom - box.top;
    const rows = Math.max(1, Math.floor(height / (30 * layout.ui)));
    const pitch = height / rows;
    // When the button goes, reopen the lower rows without shifting the upper ones.
    const slots = active ? rows : Math.floor((bottom - box.top) / pitch);
    seat(lane, Math.max(rows, slots), active);
    return pitch;
  }
  for (const p of lane) p.row = undefined;
  if (!box.boss) return 0;
  // A ticket lasts longer than a grade. Keep the fresh hit at reading size.
  const limit = Math.max(
    1,
    Math.floor((box.bottom - box.top) / (18 * layout.ui)),
  );
  if (lane.length > limit) {
    lane.sort(freshHit);
    keep(lane, limit);
  }
  return 0;
}
