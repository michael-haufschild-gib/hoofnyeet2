import type { RealmId } from '../../sim/content/realms';

/** Frame the ridge and keep horizontal spill beyond the maximum 11 zoom px of shake. */
export function composePicture(
  scene: RealmId | null,
  width: number,
  ground: number,
  lane: number,
) {
  if (scene === 'farm') {
    // Leave the entire sail sweep in the sky on shallow screens. Reserve the
    // bottom third of the field for the 170-unit lane plus the shaking verge.
    const ridge = 0.68;
    const height = Math.max(
      (width * 1.04) / 1.5,
      (lane + 4) / ridge,
      ((ground - lane) * 1.1) / (1 - ridge),
    );
    return { span: height * 1.5, top: lane - ridge * height, pan: 0 };
  }
  const span = Math.max(width, (ground * 1.5) / 0.87) * 1.04;
  const height = span / 1.5;
  const top = ground - 0.87 * height;
  if (scene === 'clock') {
    // On phones the dial would be off the left edge. On wider screens the HUD
    // would be covering the minute hand. Keep its full sweep above the crowd.
    const pan = Math.min(
      (span - 1.04 * width) * 0.5,
      0.26 * span - 0.12 * width,
    );
    const clockTop = Math.min(-4, lane - 0.507 * height);
    return { span, top: Math.max(top, clockTop), pan };
  }
  return { span, top, pan: 0 };
}
