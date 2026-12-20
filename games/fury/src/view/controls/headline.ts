import type { BitmapText, Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Enemy, FuryState } from '../../sim/types/types';
import type { Layout } from '../stage';
import { fitWord } from './keycap';
import { splitCallout } from '../popups';

/** One announcement: a headline, an optional line under it, and its colour. */
export interface Card {
  title: string;
  sub?: string;
  color?: number;
  /** Seconds on screen. */
  span?: number;
  /** Smaller cards yield to the bill. Streaks also yield to the performance after the title fades. */
  minor?: boolean | 'streak';
  /** Announces a move that also has its own cast or choreography. */
  move?: 'special' | 'orbital' | 'auto' | 'trick' | 'rampage';
  /** Short instruction under a move that interrupts the lesson. */
  lesson?: string;
  /** Short instruction in the narrow lane between two boss plates. */
  ready?: string;
  /** Full-strength actors sharing the opening volley. */
  billing?: 1 | 2;
  /** Illustrated first and last words of a bout. */
  ink?: Texture;
}

function headlineCopy(card: Card, width: number, height: number) {
  if (card.ready && height < 60 && width < 230) return card.ready;
  return card.sub ?? '';
}

/** Fit between two boss plates when the first full bank arrives during a fight. */
export function wrapHeadline(
  title: BitmapText,
  subtitle: BitmapText,
  card: Card,
  width: number,
  height: number,
  wing: boolean,
) {
  const low = height < 60 && card.billing === undefined;
  const sub = headlineCopy(card, width, height);
  // A long joke reads larger if the title gives it the second line of the low rail.
  const compact =
    low && card.move === 'special' && sub.length * height > 10 * width;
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
