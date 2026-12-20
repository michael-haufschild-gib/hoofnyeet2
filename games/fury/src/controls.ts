import type { Insets, ViewportInfo } from '../../../packages/core/src/index';
import type { FootPad } from './sim/types/footwork';

/** The four live inputs. The reroll and shop choices belong to the perk screen. */
export type FuryButton = FootPad;

/** A visible button and its hit rectangle, in CSS pixels. */
export interface PadBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly ui: number;
}

/** The playable part of the canvas and the four controls around it. */
export interface FuryPadLayout {
  readonly safe: Insets;
  readonly portrait: boolean;
  readonly play: number;
  readonly ui: number;
  readonly pads: Readonly<Record<FuryButton, PadBox>>;
}

/** Each thumb moves straight down to its partner without giving up any of the arena. */
function stacked(v: ViewportInfo, ui: number, play: number) {
  const panel = v.height - play - v.safe.bottom;
  const gap = Math.max(
    2,
    Math.min(Math.round(9 * ui), Math.floor((panel - 88) / 3)),
  );
  const left = v.safe.left + gap;
  const w = Math.max(2, v.width - left - v.safe.right - gap);
  const half = (w - gap) / 2;
  const available = Math.max(2, panel - 3 * gap);
  const special = Math.min(
    available / 2,
    Math.max(44, Math.round(available * 0.44)),
  );
  const h = available - special;
  const y = play + gap;
  return {
    L: { x: left, y, w: half, h, ui },
    R: { x: left + half + gap, y, w: half, h, ui },
    P: { x: left, y: y + h + gap, w: half, h: special, ui },
    S: { x: left + half + gap, y: y + h + gap, w: half, h: special, ui },
  };
}

/** Keep each pair within a thumb's reach. Spare width belongs between the pairs. */
function row(v: ViewportInfo, ui: number) {
  const { width, height, safe } = v;
  const gap = Math.round(9 * ui);
  const left = safe.left + gap;
  const right = width - safe.right - gap;
  const span = right - left;
  const w = Math.max(
    1,
    Math.min(Math.round(160 * ui), Math.floor((span - gap * 3) / 4)),
  );
  const room = height - Math.round(height * 0.76) - safe.bottom - gap;
  const h = Math.round(Math.max(44, Math.min(86 * ui, room - 19 * ui)));
  const y = height - h - safe.bottom - gap;
  return {
    L: { x: left, y, w, h, ui },
    R: { x: right - w, y, w, h, ui },
    P: { x: left + w + gap, y, w, h, ui },
    S: { x: right - w * 2 - gap, y, w, h, ui },
  };
}

/** Both the input map and the renderer lay out controls with the same viewport and safe area. */
export function furyControls(view: ViewportInfo): FuryPadLayout {
  const { width, height, safe } = view;
  // Keep exact 20:23 ties in one row, as in the touch guide.
  const portrait = height * 20 > width * 23;
  const play = portrait ? Math.round(height * 0.7) : height;
  const ui = Math.min(1.7, Math.max(0.8, Math.min(width, play) / 420));
  const pads = portrait ? stacked(view, ui, play) : row(view, ui);
  return { safe, portrait, play, ui, pads };
}

/** Merge each pair under its own thumb, leaving both the safe area and field unchanged. */
export function demolitionPads({ pads }: FuryPadLayout) {
  const { L, P, S, R } = pads;
  return {
    L: { ...L, w: P.x + P.w - L.x, h: P.y + P.h - L.y },
    R: { ...R, x: S.x, w: R.x + R.w - S.x, h: S.y + S.h - R.y },
  };
}
