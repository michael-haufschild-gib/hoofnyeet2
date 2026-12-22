import type { BitmapText, Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { isBank } from '../../sim/content/roster';
import { venueAt } from '../../sim/content/venues';
import type { Enemy, FuryState } from '../../sim/types/types';
import type { HitLabelRoom, Layout } from '../stage';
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

// The crossing and the side swap share one flight. An entrance lands on its own side.
function headlinerVault(s: FuryState) {
  if (s.phase !== 'boss') return;
  for (const { kind, path } of s.enemies) {
    if (kind === 'boss' && path.type === 'arc' && path.from * path.to < 0)
      return path;
  }
  return undefined;
}

/** Keep the points in the wings when the boss takes the place of a cheer. */
export function hitLabelRoom(
  s: FuryState,
  speaking: boolean,
  card: Card | null,
  quiet: HitLabelRoom,
): HitLabelRoom {
  if (s.phase === 'boss')
    return speaking || headlinerVault(s) ? 'wings' : 'boss';
  return speaking && card?.inset !== 'inner' ? 'below' : quiet;
}

/** Fade the last cheer during takeoff. Kills in flight still get their points and gore. */
export function streakAge(s: FuryState, age: number, span: number, dt: number) {
  if (age >= span) return age;
  if ((s.meter.special ?? s.meter.guard)?.footwork) return span;
  const arc = headlinerVault(s);
  if (!arc) return age;
  if (age <= dt) return span;
  const fade = ease.smoothstep(
    (s.time - arc.at) / Math.min(0.09, arc.span * 0.18),
  );
  return Math.max(age, span * (0.8 + 0.2 * fade));
}

// The punctured helmet crosses the entire middle of the sky, including the narrow phone rail.
function besideOrbit(title: BitmapText, { board, sky, ui }: Layout) {
  const share = board.split ? 0.46 : 0.23;
  const width = Math.min(110 * ui, (sky.right - sky.left) * share);
  const scale = Math.min(1, width / title.width, (24 * ui) / title.height);
  title.scale.set(title.scale.x * scale, title.scale.y * scale);
  title.x = sky.left + width / 2;
  title.y = (board.split ? board.top : board.bottom) + 16 * ui;
}

/** Keep the trick immediate. Its punchline yields the face until the boss comes down. */
export function clearCast(
  s: FuryState,
  layout: Layout,
  card: Card | null,
  title: BitmapText,
  sub: BitmapText,
) {
  if (!card?.minor || !title.visible) return;
  if (s.phase === 'wave' && card.minor === 'streak' && !card.sub) {
    if (venueAt(s.route, s.stop).level === 5) besideOrbit(title, layout);
    return;
  }
  if (card.move !== 'trick') return;
  const arc = headlinerVault(s);
  if (!arc) return;
  const t = (s.time - arc.at) / arc.span;
  const lift = ease.smoothstep(Math.min(t, 1 - t) / 0.2);
  const ring = layout.sky.ring;
  const cap = Math.min(ring.bottom - ring.top, 28 * layout.ui);
  const scale = Math.min(
    (ring.right - ring.left) / Math.max(1, title.bounds.width),
    cap / Math.max(1, title.bounds.height),
  );
  title.rotation *= 1 - lift;
  title.scale.x += (scale - title.scale.x) * lift;
  title.scale.y += (scale - title.scale.y) * lift;
  title.y += (ring.top + cap / 2 - title.y) * lift;
  sub.alpha *= 1 - lift;
}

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

// Leave a whole sentence on one row. Below 8.4px per em even a condensed
// face would fall below 12px, so give the judges' coins a row of their own.
function wrapReceipt(
  subtitle: BitmapText,
  card: Card,
  area: Layout['sky']['bout'],
  layout: Layout,
) {
  if (area !== layout.sky.verdict || !layout.board.split || card.ink) return;
  const pixels = area.right - area.left;
  if (subtitle.bounds.width * 8.4 > pixels * subtitle.style.fontSize)
    subtitle.text = subtitle.text.replace(' • ', '\n• ');
}

/** Fit between two boss plates when the first full bank arrives during a fight. */
export function wrapHeadline(
  title: BitmapText,
  subtitle: BitmapText,
  card: Card,
  area: Layout['sky']['bout'],
  layout: Layout,
  wing: boolean,
) {
  const { ui } = layout;
  const pixels = area.right - area.left;
  const width = pixels / ui;
  const height = (area.bottom - area.top) / ui;
  const low = height < 60 && card.billing === undefined;
  const sub = headlineCopy(card, width, height);
  if (area.singleLine) {
    title.text = card.title;
    subtitle.text = sub;
    wrapReceipt(subtitle, card, area, layout);
    return;
  }
  const compact =
    low && longPunchline(card, sub.length, pixels, area.bottom - area.top);
  const single = card.billing || compact || (low && card.ready);
  title.text = single ? card.title : splitCallout(card.title, width / 10);
  const columns = width / (wing ? 9 : 7);
  subtitle.text = low && !compact ? sub : splitCallout(sub, columns);
}

/** Keep the printed caption within the two wings, with room to condense a long double bill. */
export function fitCaption(
  label: BitmapText,
  layout: Layout,
  area: Layout['sky']['bout'],
  y: number,
  height: number,
  deed = false,
) {
  let x = (area.left + area.right) / 2;
  const { board, sky } = layout;
  const closing = area === sky.verdict;
  let width = area.right - area.left;
  if (closing && !board.split && (deed || sky.verdict.inline)) {
    // The letter unfolds in the centre, with its hammer swinging to the right.
    const room = sky.bottom - sky.top;
    const left = deed
      ? (sky.left + sky.right) / 2 + Math.max(72 * layout.ui, 1.9 * room)
      : area.right + 6 * layout.ui;
    width = sky.right - left;
    x = (left + sky.right) / 2;
    y = (sky.top + sky.bottom) / 2;
    height = room;
  } else if (closing && board.shallow)
    width = 2 * Math.min(x - sky.left, sky.right - x);
  fitWord(label, x, y, width, height, board.density);
  if (closing)
    label.scale.y *= Math.min(1.4, height / Math.max(1, label.height));
}

/** A judges' receipt under a score needs one full line or two matched rows. */
export function receiptShare(label: BitmapText, room: number, layout: Layout) {
  if (layout.sky.verdict.inline) return 0;
  return label.text.includes('\n') ? 0.49 : Math.max(0.32, 19 / room);
}

/** A closing stamp on a short phone still needs a full row of lettering. */
export function stampCaption(layout: Layout, area: Layout['sky']['bout']) {
  const room = area.bottom - area.top;
  const base = Math.min(42 * layout.ui, room * 0.29);
  if (area !== layout.sky.verdict) return base;
  return layout.sky.verdict.inline ? 0 : Math.max(17, base);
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
  if (boss.bout && !boss.count) return true;
  if (boss.bout && boss.count === 1 && boss.path.type === 'lunge') return true;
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

function waveArea(s: FuryState, layout: Layout, card: Card | null) {
  const { sky, board } = layout;
  if (besideCrown(s, card)) return sky.dome;
  if (
    s.phase === 'clear' &&
    (board.short || sky.verdict.inline) &&
    card?.sub &&
    !card.move &&
    !card.minor
  )
    return sky.verdict;
  const slot = card?.inset;
  if (slot && (!board.split || slot === 'inner')) return sky[slot];
  return sky;
}

function besideCrown(s: FuryState, card: Card | null) {
  if (s.stop !== 199 || !card || card.inset || card.lesson) return false;
  if (specialBilling(card) || venueAt(s.route, s.stop).level !== 32)
    return false;
  if (card.billing) return s.phase === 'boss' && !s.meter.special;
  if (s.phase !== 'wave' && s.phase !== 'lull' && s.phase !== 'boss')
    return false;
  return (
    !!card.minor ||
    card.move === 'trick' ||
    card.move === 'auto' ||
    card.move === 'rampage'
  );
}

/** Find the free lane beside the boss billing or above the field. */
export function headlineArea(
  s: FuryState,
  layout: Layout,
  introducing: boolean,
  wing: keyof Layout['sky']['wings'] | null,
  card: Card | null,
) {
  if (s.phase !== 'boss') return waveArea(s, layout, card);
  if (introducing && wing) return layout.sky.wings[wing];
  if (besideCrown(s, card))
    return introducing ? layout.sky.challenge : layout.sky.court;
  if (introducing && !s.meter.special && !layout.portrait)
    return layout.sky.opening;
  return introducing ? layout.sky.bout : layout.sky.ring;
}
