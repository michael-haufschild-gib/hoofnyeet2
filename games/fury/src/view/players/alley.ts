import { SWEET } from '../../sim/tuning';

/** Where even a max-range Rampage roll will have met the third pin. */
const LAST_PIN = 454;

/**
 * The chicken lane turns away from the camera beyond the perfect spot. Whole
 * pins stay on screen for the payoff on a phone. The offstage walk-in still
 * starts outside the frame and distances at the hoof remain one to one. @hot
 */
export function alleyDepth(span: number, d: number) {
  const turn = Math.max(0, LAST_PIN + 44 - span);
  const along = Math.min(LAST_PIN, Math.max(SWEET, d)) - SWEET;
  return (turn * along) / (LAST_PIN - SWEET);
}

/** Shrink the distant end just enough to leave daylight between the pins. @hot */
export function alleyScale(depth: number) {
  return 1 - depth / 580;
}

/** How far upstage the recessed end sits. @hot */
export function alleyRise(depth: number) {
  return depth * 0.81;
}
