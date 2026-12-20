import type {
  DeviceClass,
  Insets,
  ViewportInfo,
} from '../../../packages/core/src/index';
import type { FootPad } from './sim/types/footwork';

/** The live inputs once POWER is earned. The reroll and shop choices belong to the perk screen. */
export type FuryButton = FootPad;

/** A visible button and its hit rectangle, in CSS pixels. */
export interface PadBox {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly ui: number;
}

/** The playable part of the canvas and its controls. An unavailable POWER has no hit area. */
export interface FuryPadLayout {
  readonly safe: Insets;
  readonly portrait: boolean;
  readonly play: number;
  readonly ui: number;
  readonly pads: Readonly<Record<FuryButton, PadBox>>;
}

function scaled(length: number, scale: number) {
  return scale === 1 ? length : Math.round(length * scale);
}

const HIDDEN: PadBox = { x: 0, y: 0, w: 0, h: 0, ui: 0 };

/** Before POWER, both thumbs share the lower key. The arena always keeps its top 70%. */
function stacked(
  v: ViewportInfo,
  ui: number,
  play: number,
  scale: number,
  power: boolean,
) {
  const panel = v.height - play - v.safe.bottom;
  const gap = Math.max(
    2,
    Math.min(Math.round(9 * ui), Math.floor((panel - 88) / 3)),
  );
  const left = v.safe.left + gap;
  const w = Math.max(2, v.width - left - v.safe.right - gap);
  const half = scaled((w - gap) / 2, scale);
  const right = left + w - half;
  const available = Math.max(2, panel - 3 * gap);
  const lower = Math.min(
    available / 2,
    Math.max(44, Math.round(available * 0.44)),
  );
  const h = scaled(available - lower, scale);
  const special = scaled(lower, scale);
  const bank = power ? half : scaled(w, scale);
  const y = v.height - v.safe.bottom - 2 * gap - special - h;
  const size = ui * scale;
  return {
    L: { x: left, y, w: half, h, ui: size },
    R: { x: right, y, w: half, h, ui: size },
    P: power
      ? { x: left, y: y + h + gap, w: half, h: special, ui: size }
      : HIDDEN,
    S: {
      x: power ? right : left + (w - bank) / 2,
      y: y + h + gap,
      w: bank,
      h: special,
      ui: size,
    },
  };
}

/** SPECIAL starts in the middle. With POWER each pair stays within one thumb’s reach. */
function row(v: ViewportInfo, ui: number, scale: number, power: boolean) {
  const { width, height, safe } = v;
  const gap = Math.round(9 * ui);
  const left = safe.left + gap;
  const right = width - safe.right - gap;
  const span = right - left;
  const leg = Math.max(
    1,
    power
      ? Math.min(Math.round(160 * ui), Math.floor((span - gap * 3) / 4))
      : Math.min(206 * ui, Math.floor((span - gap * 2) * 0.3)),
  );
  const w = scaled(leg, scale);
  const bank = power
    ? w
    : scaled(Math.max(1, Math.min(span - leg * 2 - gap * 2, 244 * ui)), scale);
  const room = height - Math.round(height * 0.76) - safe.bottom - gap;
  const h = scaled(
    Math.round(Math.max(44, Math.min(86 * ui, room - 19 * ui))),
    scale,
  );
  const size = ui * scale;
  const y = height - h - safe.bottom - gap;
  return {
    L: { x: left, y, w, h, ui: size },
    R: { x: right - w, y, w, h, ui: size },
    P: power ? { x: left + w + gap, y, w, h, ui: size } : HIDDEN,
    S: {
      x: power ? right - w * 2 - gap : left + (span - bank) / 2,
      y,
      w: bank,
      h,
      ui: size,
    },
  };
}

/** Both the input map and the renderer lay out controls with the same viewport and safe area. */
export function furyControls(
  view: ViewportInfo,
  device: DeviceClass = 'mobile',
  power = true,
): FuryPadLayout {
  const { width, height, safe } = view;
  // Keep exact 20:23 ties in one row, as in the touch guide.
  const portrait = height * 20 > width * 23;
  const play = portrait ? Math.round(height * 0.7) : height;
  const ui = Math.min(1.7, Math.max(0.8, Math.min(width, play) / 420));
  const scale = device === 'desktop' ? 0.9 : 1;
  const pads = portrait
    ? stacked(view, ui, play, scale, power)
    : row(view, ui, scale, power);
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
