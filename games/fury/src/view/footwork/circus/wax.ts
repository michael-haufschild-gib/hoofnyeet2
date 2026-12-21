import { Container, Graphics, Point } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import type { TapeFrame } from '../videotape/projection';
import { circusPiece, rigLine } from './pieces';

function handline() {
  return new Graphics({ label: 'guy rope' })
    .rect(0, -4, 1, 8)
    .fill(0x5b1934)
    .rect(0, -2, 1, 4)
    .fill(0xffca4b);
}

function strand() {
  return new Graphics({ label: 'wax string' })
    .poly([0, -7, 0.25, -2, 0.81, -2, 1, -9, 1, 9, 0.82, 3, 0.18, 4, 0, 8])
    .fill(0xff9438)
    .poly([0, -4, 0.33, -1, 0.82, -1, 1, -4, 1, 0, 0, 0])
    .fill(0xffeb96);
}

function fluff() {
  const tuft = new Graphics({ label: 'wool tuft' });
  for (let i = 0; i < 7; i++) {
    const x = Math.cos(i * 2.29) * 13;
    const y = Math.sin(i * 2.29) * 7;
    tuft
      .circle(x, y, 13)
      .fill(0x753244)
      .circle(x, y - 1, 11)
      .fill(0xffca93)
      .circle(x, y - 4, 9)
      .fill(0xfff7d1);
  }
  return tuft.poly([-6, 7, -14, 24, 3, 9, 2, 31, 12, 8]).fill(0xd51a43);
}

/** Buttercup takes a guy rope and rips a roof-sized wax strip across both doors. */
export class BigTopless {
  readonly view = new Container({ label: 'Big Topless', visible: false });
  private readonly tent;
  private readonly rope = handline();
  private readonly strip = new Container({ label: 'wax strip' });
  private readonly folds;
  private readonly strings;
  private readonly tufts;
  private readonly apex = new Point(1, -217);
  private readonly pin = new Point();

  constructor(art: FuryArt) {
    this.tent = circusPiece(art, this.view, 5, 'big top', 144, 253);
    this.view.addChild(this.rope);
    this.strings = Array.from({ length: 7 }, () =>
      this.view.addChild(strand()),
    );
    this.view.addChild(this.strip);
    this.folds = Array.from({ length: 5 }, (_, i) => {
      const x = 32 + 56 * i;
      return circusPiece(art, this.strip, 6, 'wax fold', x, 144, [
        x - 38,
        12,
        x + 38,
        12,
        x + 38,
        272,
        x - 38,
        272,
      ]);
    });
    this.tufts = Array.from({ length: 14 }, () => this.view.addChild(fluff()));
  }

  private canopy(p: TapeFrame) {
    const { tick: t, a, b, side, u } = p;
    const fall = 1 - ease.smoothstep(t / a.tick);
    const yank = ease.smoothstep((t - b.tick + 23) / 23);
    const strip = ease.linear((t - b.tick) / 56);
    const thud =
      ease.outQuad((t - a.tick - 3) / 9) - ease.outQuad((t - a.tick - 12) / 12);
    this.tent.visible = strip < 1;
    this.tent.position.set(
      a.x + (b.x - a.x) * yank + side * p.w * 0.44 * strip,
      a.y + (b.y - a.y) * yank + u * 22 * thud - p.h * (fall + strip),
    );
    this.tent.rotation =
      side * (-0.2 * fall - 0.11 * thud + 0.17 * yank + 3.55 * strip);
    this.tent.scale.set(-side * 0.94 * u, 0.94 * u);
    this.view.toLocal(this.apex, this.tent, this.pin);
    this.rope.visible = strip < 0.26;
    if (this.rope.visible)
      rigLine(this.rope, p.hoofX, p.hoofY, this.pin.x, this.pin.y, u);
  }

  private peel(p: TapeFrame) {
    const { tick: t, a, b, c, u, side } = p;
    const stick = ease.outCubic((t - a.tick) / 18);
    const pull = ease.smoothstep((t - b.tick + 22) / 22);
    const rip = ease.linear((t - b.tick - 3) / (c.tick - b.tick - 3));
    const away = ease.inQuad((t - c.tick - 6) / 46);
    const cross = ease.smoothstep(rip);
    const jump = 4 * cross * (1 - cross);
    const x = a.x + (b.x - a.x) * pull + (c.x - b.x) * cross;
    const y = a.y + (b.y - a.y) * pull + (c.y - b.y) * cross;
    const clear = Math.min(202 * u, Math.max(64 * u, y - 151 * u));
    this.strip.visible = stick > 0;
    this.strip.position.set(
      x - side * away * p.w * 0.73,
      y - clear * jump + u * 22 * (1 - pull) - p.h * 0.38 * away,
    );
    this.strip.rotation = side * (0.06 * pull + 6.28 * cross + 3.24 * away);
    this.strip.scale.set(
      u * stick * (0.83 + 0.12 * cross),
      u * stick * (0.32 + 0.43 * pull),
    );
    const wave = 0.35 * Math.sin(t * 0.093) + 0.46 * jump - 0.23;
    for (let i = 0; i < this.folds.length; i++) {
      const fold = this.folds[i];
      if (!fold) continue;
      const k = (i - 2) * 0.25;
      fold.position.set(207 * k, -216 * wave * k * k);
      fold.rotation = Math.atan2(-432 * wave * k, 207);
    }
  }

  private tear(p: TapeFrame) {
    const { tick: t, u, b } = p;
    for (let i = 0; i < this.strings.length; i++) {
      const s = this.strings[i];
      if (!s) continue;
      const tack = ease.linear((t - b.tick) / ((i % 4) * 3 + 11));
      const x = (i - 3) * 26 * u;
      s.visible = tack > 0 && tack < 1;
      if (s.visible)
        rigLine(
          s,
          this.tent.x + x,
          this.tent.y - 48 * u,
          this.strip.x + x,
          this.strip.y,
          u * (1 - tack),
        );
    }
  }

  private scatter(p: TapeFrame) {
    const { tick: t, u, b, c } = p;
    for (let i = 0; i < this.tufts.length; i++) {
      const tuft = this.tufts[i];
      if (!tuft) continue;
      const impact = i % 2 === 0 ? b : c;
      const f = ease.linear((t - impact.tick - (i % 3)) / 51);
      tuft.visible = impact.held && f > 0 && f < 1;
      if (!tuft.visible) continue;
      const x = ((i % 7) - 3) * (31 + 62 * f);
      const y = f * (1 - f) * (610 + (i % 4) * 148);
      tuft.position.set(impact.x + x * u, impact.y + u * (155 * f * f - y));
      tuft.scale.set(u * (0.44 + (i % 3) * 0.2));
      tuft.rotation = f * (i % 2 === 0 ? 5.11 : -6.48);
      tuft.alpha = 1 - ease.smoothstep((f - 0.67) / 0.33);
    }
  }

  /** The strands pull taut one after another before the final rip. */
  draw(p: TapeFrame) {
    p.b.carrier = p.c.carrier = this.strip;
    this.canopy(p);
    this.peel(p);
    this.tear(p);
    this.scatter(p);
  }
}
