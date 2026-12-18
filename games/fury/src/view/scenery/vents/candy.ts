import type { Container } from 'pixi.js';
import { paintCycle, type PaintSource } from '../paint-grid';
import { cutPanels, ventImpulse } from './marks';
import { Peppermint, MINT_POP } from './mint';
import { CandyOvens, FINAL_CRUNCH } from './ovens';
import { VentSteam } from './steam';

const CYCLE = 7.93;

const STACKS = [
  [590, 255, 650, 373],
  [354, 268, 425, 414],
  [836, 109, 903, 243],
  [1027, 195, 1095, 382],
] as const;
const COLS = 6;
const ROWS = 8;

/** Pressure swells the red stripes in order, then sends the cap into recoil.
 * @hot
 */
function stack(
  points: Float32Array,
  at: number,
  box: (typeof STACKS)[number],
  time: number,
  release: number,
) {
  const [left, top, right, bottom] = box;
  const load = ventImpulse(release, -0.4, -0.07, 0.02);
  const settle = ventImpulse(release, 0, 0.095, 0.34);
  for (let row = 0; row <= ROWS; row++) {
    const v = row / ROWS;
    const y = top + v * (bottom - top);
    const pin = Math.min(1, 4 * v) * (1 - v);
    const air = ventImpulse(release + 0.38 * (v - 0.2), -0.26, -0.035, 0.16);
    const swing = Math.sin(2.3 * time - v * 4 + left) * 1.6;
    for (let col = 0; col <= COLS; col++) {
      const u = (col * 2) / COLS - 1;
      const weight = pin * Math.min(1, 1.64 * (1 - u * u));
      const x = left + ((right - left) * col) / COLS;
      points[at++] = x + weight * (swing + 12.7 * air * u + settle * 2);
      points[at++] = y + weight * (10 * settle - 5 * load);
    }
  }
  return at;
}

/** The stack coughs a sweet into a game of keep-away. Crunching it builds up
 * the next head of steam in the other chimneys.
 */
export class CandyFactory {
  private readonly ovens;
  private readonly steam;
  private readonly mint;
  private readonly stacks;

  constructor(view: Container, art: PaintSource) {
    this.ovens = new CandyOvens(art);
    this.steam = new VentSteam(art, 'candy');
    this.mint = new Peppermint(art);
    this.stacks = cutPanels(art, 'chimneys', COLS, ROWS, STACKS);
    view.addChild(
      this.steam.mesh,
      this.stacks,
      this.ovens.mesh,
      this.mint.shadow,
      this.mint.sweet,
      this.mint.crumbs,
    );
  }

  /** @hot */
  frame(time: number, lane: number) {
    const t = CYCLE * paintCycle(time / CYCLE);
    const steam =
      t > FINAL_CRUNCH - 0.7 ? t - FINAL_CRUNCH - 0.25 : t - MINT_POP;
    this.steam.frame(time, steam);
    this.ovens.frame(time, t, lane);
    this.mint.frame(t, lane);
    let i = 0;
    let delay = 0;
    for (const box of STACKS) {
      i = stack(this.stacks.geometry.positions, i, box, time, steam - delay);
      delay += 0.16;
    }
  }
}
