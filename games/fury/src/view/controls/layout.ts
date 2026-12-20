import type { FuryPadLayout } from '../../controls';
import type { fitScoreboard, fitSky } from './scoreboard';

/** How the world maps onto the canvas, recomputed on every resize. */
export interface Layout extends FuryPadLayout {
  board: ReturnType<typeof fitScoreboard>;
  sky: ReturnType<typeof fitSky>;
  width: number;
  height: number;
  /** Pixels per world unit. */
  zoom: number;
  /** Screen position of the pony's hooves. */
  cx: number;
  ground: number;
  /** Reflected contact line in pixels, zero while the belt is upright. */
  roof: number;
  /** The shells lag behind the belt even after its track has stopped. */
  beltAge: number | undefined;
  /** World units visible either side of the pony. */
  span: number;
  /**
   * Screen height of the top of the strip the fight happens in. Nothing that
   * only decorates is allowed to sit below it for long.
   */
  lane: number;
}

/** Converts a world position into 0..1 across the screen, for the shaders. */
export function toUnit(layout: Layout, x: number, y: number) {
  const at = toScreen(layout, x, y);
  return { x: at.x / layout.width, y: at.y / layout.height };
}

/** Converts a world position into screen pixels. */
export function toScreen(layout: Layout, x: number, y: number) {
  const { cx, roof, ground, zoom } = layout;
  return { x: cx + x * zoom, y: roof ? roof - y * zoom : ground + y * zoom };
}

// The pony's face owns the centre. Leave the death count legible at the left.
function waveLabels(layout: Layout, x: number, speaking: boolean) {
  const { board, sky, ground, zoom, cx, ui } = layout;
  const west = x < cx;
  const right = west ? cx - sky.gap : board.right;
  let left = west ? board.left : cx + sky.gap;
  let top =
    (speaking ? Math.max(sky.bottom, board.bottom) : board.bottom) + 3 * ui;
  let bottom = ground - 108 * zoom;
  if (west && !sky.stack) left += 180 * sky.signScale;
  if (west && sky.stack) {
    const above = sky.signTop - 5 * sky.signScale;
    const below = sky.signTop + 108 * sky.signScale + 3 * ui;
    bottom = ground - 96 * zoom;
    if (above - top > bottom - below) bottom = above;
    else top = Math.max(top, below);
  }
  return { left, right, top, bottom };
}

/** Region left to impact lettering by the live bill and the fighters. */
export type HitLabelRoom =
  | 'wave'
  | 'below'
  | 'boss'
  | 'wings'
  | 'hidden'
  | 'orbital';

function boutLabels(layout: Layout, west: boolean, speaking: boolean) {
  const { board, ui, sky, cx } = layout;
  const { ring, bout } = sky;
  const { top, bottom } = ring;
  // On a short screen the biggest heads cross the inner ends of their
  // armour. Use the vacant card for the grades whenever it falls quiet.
  if (board.split && !speaking) {
    const left = west ? bout.left : cx + 2 * ui;
    const right = west ? cx - 2 * ui : bout.right;
    return { left, right, top, bottom };
  }
  const left = west ? ring.outerLeft : ring.right + 4 * ui;
  const right = west ? ring.left - 4 * ui : ring.outerRight;
  return { left, right, top, bottom };
}

// The satellite takes the roof. Leave its operator, the switch and the egg clear.
function broadcastLabels(layout: Layout, west: boolean) {
  const { ground, zoom, board, sky, cx, ui } = layout;
  const gap = 140 * zoom;
  const left = west ? board.left : cx + gap;
  const right = west ? cx - gap : board.right;
  const bottom = ground - 18 * zoom;
  const desk = Math.max(board.bottom, sky.bottom) + 132 * zoom;
  const top = Math.min(bottom - 40 * ui, Math.max(ground - 132 * zoom, desk));
  const payHeight = Math.min(23 * ui, (bottom - top) * 0.35);
  return { left, right, top, bottom, boss: false, payTop: top, payHeight };
}

/** Grade and takings share one wing. Neither may stray into the return flight. */
export function hitLabelArea(layout: Layout, x: number, room: HitLabelRoom) {
  const { ui, cx, sky, board } = layout;
  const west = x < cx;
  if (room === 'orbital') return broadcastLabels(layout, west);
  const boss = room === 'boss' || room === 'wings';
  const box = boss
    ? boutLabels(layout, west, room === 'wings')
    : waveLabels(layout, x, room === 'below');
  let payTop = box.top;
  let payHeight = Math.min(30 * ui, (box.bottom - box.top) * 0.45);
  // In waves the price still fits above the sign when the cry goes below.
  if (!boss && west && sky.stack) {
    const high =
      (room === 'below' ? Math.max(board.bottom, sky.bottom) : board.bottom) +
      3 * ui;
    const air = sky.signTop - 5 * sky.signScale - high;
    if (air >= 22 * ui) {
      payTop = high;
      payHeight = Math.min(air, 30 * ui);
    }
  }
  return { ...box, boss, payTop, payHeight };
}
