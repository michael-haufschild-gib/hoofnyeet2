import type { BitmapText, Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { isBank } from '../../sim/content/roster';
import type { Enemy, FuryState } from '../../sim/types/types';
import type { Layout } from '../stage';
import { fitWord } from './keycap';
import { splitCallout } from '../popups';

/** One announcement: a headline, an optional line under it, and its colour. */
export interface Card {
  title: string;
  sub?: string;
  color?: number;
  /** Keep the spot taken on entry, even if the performer leaves before the ink fades. */
  inset?: 'inner' | 'west' | 'east';
  /** Seconds on screen. */
  span?: number;
  /** Smaller cards yield to the bill. Streaks also yield to the performance after the title fades. */
  minor?: boolean | 'streak' | 'armed';
  /** Announces a move that also has its own cast or choreography. */
  move?:
    | 'special'
    | 'command'
    | 'orbital'
    | 'auto'
    | 'trick'
    | 'rampage'
    | 'warning';
  /** Short instruction under a move that interrupts the lesson. */
  lesson?: string;
  /** Short instruction in the narrow lane between two boss plates. */
  ready?: string;
  /** Full-strength actors sharing the opening volley. */
  billing?: 1 | 2;
  /** Illustrated first and last words of a bout. */
  ink?: Texture;
}

/** Keep secondary calls off the performer. Warnings and verdicts still get the full stage. */
export function insetCall(card: Card, inset?: Card['inset']) {
  const auto = card.move === 'auto' || card.minor === 'armed';
  if (inset && (auto || (inset === 'inner' && card.minor === true)))
    return { ...card, inset };
  return card;
}

/** A named attack may interrupt the lesson while carrying its instruction. */
export function specialBilling(card: Card | null) {
  return card?.move === 'special' || card?.move === 'command';
}

/** Keep the first instruction visible until a player has time to try it. */
export const LESSON_TIME = 1.2;

/** The name lifts for 0.79 s. Keep a full frame of the punchline on a 24 Hz screen. */
export const WARNING_AT = 0.84;

/** Use the empty nameplate, or the gap under the far plate at a double bill. */
export function bankBill(
  s: FuryState,
  card: Card | null,
): keyof Layout['sky']['wings'] | null {
  if (!card?.billing && card?.move !== 'orbital') return null;
  if (!s.enemies.some((e) => isBank(e.actor))) return null;
  if (card.billing !== 1) return 'duet';
  const boss = s.enemies.find((e) => e.kind === 'boss');
  return boss?.side === 1 ? 'left' : 'right';
}

function holdsOpening(card: Card, prior: Card, age: number) {
  if (prior.lesson && card.move === 'rampage' && age < LESSON_TIME) return true;
  if (prior.lesson && age === 0)
    return !specialBilling(card) && card.move !== 'orbital';
  // A trick can rack up a triple before its name has painted even once.
  const hold =
    !!prior.ink || (prior.move === 'trick' && card.minor === 'streak');
  return prior.move === 'orbital' || (hold && age < 0.48);
}

/**
 * Let a live move keep its opening and the lifted joke. AUTO has its own
 * instrument, so it can yield to the two-sided charge or the falling steel.
 */
export function nextCall(
  card: Card,
  prior: Card | null,
  age: number,
  span: number,
) {
  if (card.ink || !prior || age >= span) return 'play';
  if (holdsOpening(card, prior, age)) return 'drop';
  if (card.move === 'warning' && specialBilling(prior) && age < WARNING_AT)
    return 'follow';
  if (prior.move === 'warning' && card.move === 'auto') return 'drop';
  return card.minor && !prior.minor ? 'drop' : 'play';
}

/** POWER keeps the move name. Leave the punchline in the top rail as the performer rises. */
export function liftPunchline(
  title: BitmapText,
  sub: BitmapText,
  age: number,
  layout: Layout,
  sky: Layout['sky']['bout'],
) {
  const lift = ease.smoothstep((age - 0.43) / 0.26);
  if (lift <= 0) return;
  const { board } = layout;
  const rail = board.split ? board.top : board.bottom;
  const top = sky === layout.sky ? rail : sky.top;
  title.alpha *= 1 - lift;
  title.y -=
    Math.min(
      title.height * 0.4,
      Math.max(0, title.y - top - title.height / 2),
    ) * lift;
  const finish = top + sub.height / 2 + 3 * layout.ui;
  sub.y += (finish - sub.y) * ease.smoothstep((age - 0.54) / 0.25);
}

function headlineCopy(card: Card, width: number, height: number) {
  if (card.ready && height < 60 && width < 230) return card.ready;
  return card.sub ?? '';
}

// A long joke reads larger if the title gives it the second line of the low rail.
// Five pixels per character keeps a trick's chant at roughly ten pixels tall.
function longPunchline(
  card: Card,
  length: number,
  width: number,
  height: number,
) {
  if (card.move === 'trick') return length * 5 > width;
  return specialBilling(card) && length * height > 10 * width;
}

/** Fit between two boss plates when the first full bank arrives during a fight. */
export function wrapHeadline(
  title: BitmapText,
  subtitle: BitmapText,
  card: Card,
  area: Layout['sky']['bout'],
  ui: number,
  wing: boolean,
) {
  const pixels = area.right - area.left;
  const width = pixels / ui;
  const height = (area.bottom - area.top) / ui;
  const low = height < 60 && card.billing === undefined;
  const sub = headlineCopy(card, width, height);
  if (area.singleLine) {
    title.text = card.title;
    subtitle.text = sub;
    return;
  }
  const compact =
    low && longPunchline(card, sub.length, pixels, area.bottom - area.top);
  const single = card.billing || compact || (low && card.ready);
  title.text = single ? card.title : splitCallout(card.title, width / 10);
  const columns = width / (wing ? 9 : 7);
  subtitle.text = low && !compact ? sub : splitCallout(sub, columns);
}

/** The count lands like a ringside placard, with a short slide and no pulse. */
export function callRetry(
  word: BitmapText,
  layout: Layout,
  count: number,
  age: number,
) {
  const { sky, ui, board } = layout;
  const width = sky.right - sky.left;
  const room = sky.bottom - sky.top;
  const x = (sky.left + sky.right) * 0.5;
  const y = sky.top + room * 0.5;
  const drop = 1 - ease.outCubic(age / 0.12);
  const size = Math.min(122 * ui, room * 0.83);
  word.visible = true;
  word.text = count === 0 ? 'GO!' : String(count);
  word.tint = count === 0 ? 0x91ffbb : 0xffdf63;
  word.rotation = -0.045 * drop;
  fitWord(word, x, y - drop * size * 0.05, width * 0.94, size, board.density);
}

// An interception can clear a volley without costing its owner a tooth.
function hasRound(s: FuryState, boss: Enemy) {
  if (boss.ammo > 0) return true;
  for (const e of s.enemies)
    if (e.kind === 'shot' && e.owner === boss.uid) return true;
  return false;
}

/** Hide the opening bill while a full-height boss gag crosses its lane. */
export function openingBeat(s: FuryState, expected: number, portrait: boolean) {
  let actors = 0;
  let loaded = false;
  let crowded = !!s.meter.special;
  for (const e of s.enemies) {
    if (e.kind !== 'boss') continue;
    if (e.hp < e.maxHp) return 'fight';
    actors++;
    loaded ||= hasRound(s, e);
    crowded ||= e.count === 0 && e.path.type === 'arc';
  }
  if (actors !== expected || !loaded) return 'fight';
  return !portrait && crowded ? 'stunt' : 'title';
}

/** Find the free lane beside the boss billing or above the field. */
export function headlineArea(
  s: FuryState,
  layout: Layout,
  introducing: boolean,
  wing: keyof Layout['sky']['wings'] | null,
  card: Card | null,
) {
  if (s.phase !== 'boss') {
    const slot = card?.inset;
    if (!slot || (layout.board.split && slot !== 'inner')) return layout.sky;
    return layout.sky[slot];
  }
  if (introducing && wing) return layout.sky.wings[wing];
  if (introducing && !s.meter.special && !layout.portrait)
    return layout.sky.opening;
  return introducing ? layout.sky.bout : layout.sky.ring;
}
