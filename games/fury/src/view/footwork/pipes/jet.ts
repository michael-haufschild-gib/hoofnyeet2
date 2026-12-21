import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { TheatreStrip } from '../end/seam';

const SEGMENTS = 26;
const BLUE = [0x142745, 0x36c7ed, 0xe4fffd] as const;
const BROWN = [0x481935, 0xb7602d, 0xffb855] as const;

function drop(palette: typeof BLUE | typeof BROWN) {
  const dot = new Graphics({ label: 'pressure droplet' });
  dot.context.batchMode = 'batch';
  dot
    .moveTo(0, -16)
    .bezierCurveTo(6, -6, 13, 10, 0, 11)
    .bezierCurveTo(-13, 10, -6, -6, 0, -16)
    .fill(palette[1])
    .stroke({ color: palette[0], width: 3.2, join: 'round' });
  dot.ellipse(-2, -0.75, 2.4, 4.7).fill(palette[2]);
  return dot;
}

/** Ribbons share one physical arc. Only reusable strip vertices move under pressure. */
export class PorcelainJet {
  private readonly flow;
  private readonly tip;
  private readonly outline;
  private readonly stream;
  private readonly gloss;
  private readonly spray;
  private readonly length;
  private readonly force;

  constructor(parent: Container, label: string, kind: 'water' | 'muck') {
    const water = kind === 'water';
    const colours = water ? BLUE : BROWN;
    this.length = water ? 0.239 : 0.131;
    this.force = water ? 16 : 22;
    this.flow = parent.addChild(new Container());
    this.tip = this.flow.addChild(new Graphics({ label: 'pressure head' }));
    this.tip.context.batchMode = 'batch';
    this.tip.circle(0, 0, 19).fill(colours[0]);
    this.tip.circle(0, 0, 16).fill(colours[1]);
    this.tip.ellipse(-6, -6, 4, 6).fill(colours[2]);
    this.outline = new TheatreStrip(this.flow, label, SEGMENTS, colours[0]);
    this.stream = new TheatreStrip(this.flow, 'current', SEGMENTS, colours[1]);
    this.gloss = new TheatreStrip(this.flow, 'wet glint', SEGMENTS, colours[2]);
    this.spray = Array.from({ length: water ? 9 : 6 }, (_, i) => {
      const part = parent.addChild(drop(colours));
      return {
        part,
        speed: 0.318 + 0.046 * (i % 4),
        spin: i * 2.35,
        size: 0.56 + 0.22 * (i % 4),
      };
    });
  }

  /** A normal to the trajectory keeps width independent of launch angle. @hot */
  private ribbon(
    i: number,
    x: number,
    y: number,
    dx: number,
    dy: number,
    r: number,
  ) {
    const n = 1 / Math.max(1, Math.hypot(dx, dy));
    const nx = -dy * n;
    const ny = dx * n;
    this.outline.edge(
      i,
      x - nx * (r + 3),
      y - ny * (r + 3),
      x + nx * (r + 3),
      y + ny * (r + 3),
    );
    this.stream.edge(i, x - nx * r, y - ny * r, x + nx * r, y + ny * r);
    this.gloss.edge(
      i,
      x + nx * r * 0.245,
      y + ny * r * 0.245,
      x + nx * r * 0.751,
      y + ny * r * 0.751,
    );
  }

  /** Pressure travels to the booked lane. The mouth never disconnects during a turn. @hot */
  run(
    t: number,
    x: number,
    y: number,
    endX: number,
    endY: number,
    arc: number,
    contact: boolean,
  ) {
    const lead = ease.outQuad((t + this.length) / this.length);
    const fall = ease.smoothstep((t - 0.11) / 0.096);
    const span = lead * (1 - fall);
    this.flow.visible = span > 0;
    this.splash(contact ? t : -1, endX, endY);
    if (!this.flow.visible) return;
    const across = endX - x;
    const rise = endY - y;
    const bend = Math.sign(across) * Math.min(89, 0.42 * Math.abs(across));
    const pressure = ease.outCubic(lead * 4) * (1 - fall);
    this.flow.alpha = pressure;
    for (let i = 0; i <= SEGMENTS; i++) {
      const u = (span * i) / SEGMENTS;
      const hop = u * (1 - u);
      const px = x + across * u * (2 - u) - bend * hop;
      const py = y + rise * u - 4 * arc * hop;
      const dx = 2 * across * (1 - u) - bend * (1 - 2 * u);
      const dy = rise - 4 * arc * (1 - 2 * u);
      const radius =
        pressure *
        this.force *
        (0.541 + 0.644 * u + 0.119 * Math.sin(23 * u - 27 * t));
      this.ribbon(i, px, py, dx, dy, radius);
      if (i === SEGMENTS) {
        this.tip.position.set(px, py);
        this.tip.rotation = Math.atan2(dy, dx);
        this.tip.scale.set(radius / 16);
      }
    }
    this.outline.finish();
    this.stream.finish();
    this.gloss.finish();
  }

  /** Larger drops keep rising after the main jet has broken. @hot */
  private splash(t: number, x: number, y: number) {
    for (let i = 0; i < this.spray.length; i++) {
      const s = this.spray[i];
      if (!s) continue;
      const { part, speed, spin, size } = s;
      const u = (t - 0.012 * (i % 4)) / speed;
      part.visible = u >= 0 && u < 1;
      if (!part.visible) continue;
      const x0 = Math.cos(spin) * (84 + 33 * size);
      const y0 = 69 + 63 * size;
      part.position.set(x + x0 * u, y - y0 * 4 * u * (1 - u) - 19 * u);
      part.rotation = Math.atan2(x0, y0 * 4 * (1 - 2 * u) + 19);
      part.scale.set(size * (1 - 0.58 * u));
      part.alpha = 1 - ease.smoothstep((u - 0.61) / 0.39);
    }
  }
}
