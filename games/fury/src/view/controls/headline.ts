import type { BitmapText, Texture } from 'pixi.js';
import { splitCallout } from '../popups';

/** One announcement: a headline, an optional line under it, and its colour. */
export interface Card {
  title: string;
  sub?: string;
  color?: number;
  /** Seconds on screen. */
  span?: number;
  /** Smaller cards do not interrupt a bigger one. */
  minor?: boolean;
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
