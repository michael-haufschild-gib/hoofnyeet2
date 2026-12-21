import type { RealmId } from '../../sim/content/realms';
import { MIDWAY_FIT, isMidwayLevel } from './midway/pages';
import { frameReturnVenue } from './venues/framing';

/** Keep the main stunt in the portrait crop. The ridge is the first row of the fighting lane. */
export const DINNER_FIT = {
  moon: { x: 850, ridge: 0.6, ground: 603, height: 445 },
  feast: { x: 484, ridge: 0.65, ground: 638, height: 335 },
} as const;

// Keep each mechanism's lowest moving part clear of the lane on shallow screens.
function anchored(
  width: number,
  ground: number,
  lane: number,
  ridge: number,
  offset: number,
) {
  const height = Math.max(
    (width * 1.04) / 1.5,
    (lane + 4) / ridge,
    ((ground - lane) * 1.1) / (1 - ridge),
  );
  const span = height * 1.5;
  const room = Math.max(0, (span - 1.04 * width) * 0.5);
  const pan =
    -Math.sign(offset) * Math.min(room, (Math.abs(offset) * span) / 1536);
  const top = lane - ridge * height;
  return { span, top, pan };
}

/** Frame the ridge and keep horizontal spill beyond the maximum 11 zoom px of shake. */
export function composePicture(
  scene: RealmId | null,
  width: number,
  ground: number,
  lane: number,
  level = 0,
) {
  if (isMidwayLevel(level)) {
    const { x, ridge } = MIDWAY_FIT[level];
    // Short ultrawide screens borrow the next print's left mountainside.
    // Leave its arch offstage even at the far end of the slide.
    if (level === 24 && 1.04 * width > 5.78 * lane) {
      const span = Math.max(0.7 * width, 5.78 * lane);
      const room = (1.04 * width - span) * 0.5;
      const pan = room + Math.min(room, span * 0.008);
      return { span, top: lane - (ridge * span) / 1.5, pan };
    }
    return anchored(width, ground, lane, ridge, x - 768);
  }
  const returning = frameReturnVenue(level, width, ground, lane);
  if (returning) return returning;
  if (scene === 'moon' || scene === 'feast') {
    const { x, ridge } = DINNER_FIT[scene];
    return anchored(width, ground, lane, ridge, x - 768);
  }
  return firstPicture(scene, width, ground, lane);
}

function firstPicture(
  scene: RealmId | null,
  width: number,
  ground: number,
  lane: number,
) {
  if (scene === 'farm') return anchored(width, ground, lane, 0.68, 0);
  if (scene === 'office') return anchored(width, ground, lane, 0.68, 148);
  if (scene === 'carnival') {
    const frame = anchored(width, ground, lane, 0.6, 107);
    const high = frame.span / 1.5;
    frame.top = Math.min(
      frame.top,
      Math.max(ground - 0.87 * high, lane - 0.675 * high),
    );
    return frame;
  }
  const span = Math.max(width, (ground * 1.5) / 0.87) * 1.04;
  const height = span / 1.5;
  const top = ground - 0.87 * height;
  const room = (span - 1.04 * width) * 0.5;
  if (scene === 'candy') {
    const cap = Math.max(
      ground - 0.97 * height,
      Math.min(-4, lane - 0.634 * height),
    );
    return { span, top: cap, pan: 0 };
  }
  if (scene === 'jurassic') {
    const pan = -Math.min(room, Math.max(0, 0.16 * span - 0.12 * width));
    const lip = Math.min(0.54, 0.39 + (0.72 * lane) / height);
    return { span, top: Math.max(top, Math.min(-4, lane - lip * height)), pan };
  }
  if (scene === 'opera') {
    const pan = Math.min(room, 0.224 * span);
    return { span, top: Math.max(top, Math.min(-4, lane - 0.5 * height)), pan };
  }
  if (scene === 'clock') {
    // On phones the dial would be off the left edge. On wider screens the HUD
    // would be covering the minute hand. Keep its full sweep above the crowd.
    const pan = Math.min(room, 0.26 * span - 0.12 * width);
    const clockTop = Math.min(-4, lane - 0.507 * height);
    return { span, top: Math.max(top, clockTop), pan };
  }
  return { span, top, pan: 0 };
}
