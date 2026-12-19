import type { FuryArt } from '../../art';
import type { Debris } from '../debris';

/** A narrow arterial jet fans out along the exiting weapon. The droplets coast past the larger pieces. */
export function midnightSpray(
  spray: Debris,
  art: FuryArt,
  at: number,
  angle: number,
  span: number,
) {
  for (let i = 0; i < 6; i++) {
    const arc = angle + 0.26 * (i - 2.5);
    const speed = span * (1.1 - 0.08 * (i % 3));
    spray.toss(
      art.common('carnage/droplet'),
      'arterial spray',
      at + i * 0.006,
      0.234 + i * 0.009,
      28 - i * 1.5,
      speed * Math.cos(arc),
      speed * Math.sin(arc),
      110 + i * 16,
      6 - i * 2,
    );
  }
}
