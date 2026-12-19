import type { Container } from 'pixi.js';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import { costumePath } from '../../players/program';
import { paintCycle, paintGrid } from '../paint-grid';

const LINKS = 20;

function loop(layer: Container, art: FuryArt) {
  const mesh = paintGrid(
    art.get(costumePath('lastbell')),
    'wheel',
    1,
    1,
    LINKS,
    1,
  );
  mesh.label = 'return chain';
  mesh.tint = 0xb27238;
  const uv = mesh.geometry.uvs;
  for (let i = 0; i < LINKS; i++) {
    const first = i * 8;
    for (let k = 0; k < 4; k++) {
      const at = first + k * 2;
      uv[at] = (k < 2 ? 339 : 381) / 576;
      uv[at + 1] = (k % 2 ? 282 : 148) / 432;
    }
  }
  return layer.addChild(mesh);
}

/** One narrow chain, shared path for the links and their passengers. Wrap at constant ground speed. */
export class TimeBelt {
  private readonly iron;
  private readonly axle;
  private run = 0;
  private radius = 0;
  private length = 0;
  x = 0;
  y = 0;
  angle = 0;

  constructor(layer: Container, art: FuryArt) {
    this.axle = pictureOf(art.actor('cog'), 64);
    this.axle.label = 'clock idler';
    this.axle.tint = 0xc99356;
    layer.addChild(this.axle);
    this.iron = loop(layer, art);
  }

  /** Rejoin the straight runs exactly at the tangent of each wheel. @hot */
  carriage(lap: number) {
    const k = paintCycle(lap);
    const lower = k >= 0.5;
    const travel = (lower ? 1 - k : k) * this.length;
    const line = Math.max(
      0,
      Math.min(this.run, travel - 0.5 * Math.PI * this.radius),
    );
    const turn = (travel - line) / this.radius;
    this.x = this.radius * (Math.cos(turn) - 1) - line;
    this.y = (lower ? 1 : -1) * this.radius * Math.sin(turn);
    this.angle = lower ? turn - 1.5 * Math.PI : Math.PI * 0.5 - turn;
  }

  /** A small overlap keeps the last link threaded around the tightest bend. @hot */
  frame(lap: number, width: number, height: number) {
    this.radius = height;
    this.run = width - 2 * height;
    this.length = 2 * (Math.PI * height + this.run);
    this.axle.x = height - width;
    this.axle.rotation = (-this.length * lap) / height;
    this.axle.scale.set((2.17 * height) / this.axle.texture.width);
    const ink = this.iron.geometry.positions;
    const h = this.length / (LINKS * 1.81);
    const thickness = Math.min(5.5, h * 0.38);
    for (let i = 0; i < LINKS; i++) {
      this.carriage(i / LINKS + lap);
      const c = Math.cos(this.angle);
      const s = Math.sin(this.angle);
      const dx = h * c;
      const dy = h * s;
      const key = i * 8;
      const cx = thickness * c;
      const cy = thickness * s;
      ink[key] = this.x + dx + cy;
      ink[key + 1] = this.y + dy - cx;
      ink[key + 2] = this.x - dx + cy;
      ink[key + 3] = this.y - dy - cx;
      ink[key + 4] = this.x + dx - cy;
      ink[key + 5] = this.y + dy + cx;
      ink[key + 6] = this.x - dx - cy;
      ink[key + 7] = this.y - dy + cx;
    }
  }
}
