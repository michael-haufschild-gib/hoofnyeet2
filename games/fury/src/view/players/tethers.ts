import { Container, Sprite } from 'pixi.js';
import type { Enemy } from '../../sim/types/types';
import type { FuryArt } from '../art';

type Waist = { x: number; y: number };

class Line {
  readonly view = new Container();
  private readonly braid: Sprite[] = [];
  private readonly clasp: Sprite;

  constructor(art: FuryArt) {
    this.view.label = 'tandem';
    // Keep both faces clear when the cord is nearly vertical.
    this.view.zIndex = -1;
    for (let i = 0; i < 7; i++) {
      const strand = new Sprite(art.cutout('workshop', 10));
      strand.anchor.set(0.5);
      this.view.addChild(strand);
      this.braid.push(strand);
    }
    this.clasp = new Sprite(art.cutout('workshop', 11));
    this.clasp.anchor.set(0.5);
    this.clasp.scale.set(0.23);
    this.view.addChild(this.clasp);
  }

  /** The cord skips above their heads where the feet and coins cannot hide it. @hot */
  stretch(a: Waist, b: Waist, time: number) {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const slack = Math.max(0, 1 - Math.abs(dx) * 0.005);
    // On the bank, let the slack swing towards the horse and clear both heads.
    const turn =
      Math.min(1, Math.abs(dy) / 48) * Math.max(0, 1 - Math.abs(dx) / 90);
    const bow = -40 - slack * (50 + 11 * Math.sin(time * 9)) + 31 * turn;
    const bend = -Math.sign(a.x) * 82 * turn;
    const count = this.braid.length;
    this.view.position.set(a.x, a.y);
    for (let i = 0; i < count; i++) {
      const strand = this.braid[i];
      if (!strand) continue;
      const t = (i + 0.5) / count;
      const rise = dy + 4 * bow * (1 - 2 * t);
      const across = dx + 4 * bend * (1 - 2 * t);
      const profile = 4 * t * (1 - t);
      strand.position.set(t * dx + profile * bend, t * dy + profile * bow);
      strand.rotation = Math.atan2(rise, across);
      const length = Math.sqrt(across * across + rise * rise) / count;
      strand.scale.set((length + 3) / 136, 0.34);
    }
    this.clasp.position.set(dx * 0.5 + bend, dy * 0.5 + bow);
    this.clasp.rotation = 0.3 * Math.sin(time * 9);
  }
}

/** Same-lane pairs alone get a rope. Unpaired bodies keep their own lane and timing. */
export class Tethers {
  private readonly lines = new Map<number, Line>();
  private readonly used = new Set<number>();

  private tether(art: FuryArt, layer: Container, key: number) {
    let line = this.lines.get(key);
    if (!line) {
      line = new Line(art);
      this.lines.set(key, line);
      layer.addChild(line.view);
    }
    return line;
  }

  /** Both ends must be on this screen before giving away the second arrival. */
  update(
    art: FuryArt,
    layer: Container,
    members: ReadonlyMap<number, Waist>,
    enemies: readonly Enemy[],
    span: number,
    time: number,
  ) {
    this.used.clear();
    for (const e of enemies) {
      if (e.link === undefined) continue;
      const partner = mate(enemies, e);
      if (!partner) continue;
      const a = members.get(e.uid);
      const b = members.get(partner.uid);
      if (!a || !b || Math.abs(a.x) > span || Math.abs(b.x) > span) continue;
      this.used.add(e.link);
      this.tether(art, layer, e.link).stretch(a, b, time);
    }
    this.unhook();
  }

  private unhook() {
    for (const [key, line] of this.lines) {
      if (this.used.has(key)) continue;
      line.view.destroy({ children: true });
      this.lines.delete(key);
    }
  }

  /** A stage reset can interrupt a pair mid-stride. */
  clear() {
    for (const line of this.lines.values())
      line.view.destroy({ children: true });
    this.lines.clear();
  }
}

function mate(enemies: readonly Enemy[], e: Enemy) {
  for (const other of enemies) {
    if (other.link !== e.link || e.uid >= other.uid) continue;
    if (other.side === e.side) return other;
  }
  return null;
}
