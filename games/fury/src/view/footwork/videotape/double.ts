import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { filmProp, type TapeFrame } from './projection';

function writ() {
  return new Graphics({ label: 'writ' })
    .poly([-31, -41, 19, -41, 31, -29, 31, 42, -31, 42])
    .fill(0x37122e)
    .poly([-28, -38, 17, -38, 28, -27, 28, 39, -28, 39])
    .fill(0xfff6c4)
    .poly([16, -38, 28, -27, 16, -27])
    .fill(0xf9ae58)
    .rect(-18, -25, 27, 5)
    .fill(0x6a2644)
    .rect(-18, -14, 36, 3)
    .rect(-18, -7, 31, 3)
    .rect(-18, 0, 17, 3)
    .fill(0x95604d)
    .poly([2, 22, 1, 52, 11, 41, 21, 52, 20, 21])
    .fill(0xc1173d)
    .circle(11, 19, 13)
    .fill(0x6c1432)
    .circle(11, 18, 11)
    .fill(0xf52e3e)
    .circle(10, 16, 6)
    .fill(0xffab3d);
}

function necktie() {
  return new Graphics({ label: 'necktie' })
    .poly([0, -7, 1, -7, 1, 7, 0, 7])
    .fill(0x3b1229)
    .poly([0, -5, 1, -5, 1, 5, 0, 5])
    .fill(0xda1036)
    .poly([0, -4, 1, -4, 1, -2, 0, -2])
    .fill(0xff664b);
}

/** The dummy serves the writ. Buttercup hires the lawyer as a replacement flail. */
export class StuntDouble {
  readonly view = new Container({ label: 'Stunt Double', visible: false });
  private readonly dummy;
  private readonly brief;
  private readonly lawyer;
  private readonly stamp = writ();
  private readonly strap = Array.from({ length: 7 }, necktie);
  private readonly knot = new Graphics({ label: 'tie knot' })
    .poly([-12, -10, 12, -10, 7, 10, -6, 10])
    .fill(0x4e1032)
    .poly([-9, -7, 8, -7, 4, 8, -4, 7])
    .fill(0xfb1f40);
  private readonly papers;

  constructor(art: FuryArt) {
    this.dummy = filmProp(art, this.view, 0, 'stunt dummy');
    this.lawyer = filmProp(art, this.view, 1, 'lawyer', 157, 153);
    this.brief = filmProp(art, this.view, 2, 'case file');
    this.view.addChild(...this.strap, this.knot, this.stamp);
    this.papers = Array.from({ length: 9 }, () => {
      const page = this.view.addChild(writ());
      page.label = 'summons';
      return page;
    });
  }

  private serve(p: TapeFrame) {
    const { side, u, tick: t, w } = p;
    const land = ease.outCubic(t / 27);
    const fling = ease.smoothstep((t - 28) / 17);
    const flee = ease.inQuad((t - 51) / 34);
    const offer = ease.outBack((t - 10) / 14);
    const dummy = this.dummy;
    dummy.position.set(
      p.cx + side * w * (0.265 + 0.45 * (1 - land) + 0.25 * flee),
      p.ground - u * (164 + 33 * offer) - p.h * flee,
    );
    dummy.visible = flee < 1;
    dummy.scale.set(-side * 0.74 * u, 0.74 * u);
    dummy.rotation = side * (0.8 - 1.08 * land + flee * 4 + 0.38 * fling);
    const x = dummy.x - side * 68 * u,
      y = dummy.y - 37 * u;
    this.stamp.visible = t >= 10 && t < 58;
    this.stamp.position.set(
      x + (this.lawyer.x - x) * fling,
      y + (this.lawyer.y - 46 * u - y) * fling - u * 273 * fling * (1 - fling),
    );
    this.stamp.scale.set(u * (0.25 + offer));
    this.stamp.rotation = side * (fling * 6.4 - 0.12);
    this.stamp.alpha = 1 - ease.smoothstep((t - 48) / 10);
  }

  private swing(p: TapeFrame) {
    const { a, b, side, u, w, tick: t } = p;
    const entry = ease.outCubic(t / 26);
    const first = ease.smoothstep((t - 46) / (a.tick - 46));
    const back = ease.smoothstep((t - a.tick - 8) / (b.tick - a.tick - 8));
    const fly = ease.inQuad((t - b.tick - 5) / 53);
    const arrest = ease.outQuad((t - 40) / 6);
    const approach =
      p.cx -
      side *
        w *
        (0.25 +
          0.55 * (1 - entry) -
          0.074 * arrest +
          p.narrow * (0.064 + 0.048 * arrest));
    const rest = p.ground - u * (116 + 24 * arrest);
    const arc = 4 * (first * (1 - first) + back * (1 - back));
    const x = approach + (a.x - approach) * first + (b.x - a.x) * back;
    const y = rest + (a.y - rest) * first + (b.y - a.y) * back;
    const scale = u * (0.86 - 0.095 * arc - 0.13 * p.narrow);
    const overhead = Math.min(
      u * (201 + 116 * p.headroom),
      Math.max(0, y - 151 * scale),
    );
    this.lawyer.position.set(
      x - side * w * 0.66 * fly,
      y - overhead * arc - p.h * fly,
    );
    const recoil =
      ease.outQuad((t - a.tick) / 8) + ease.outQuad((t - b.tick) / 8);
    this.lawyer.rotation =
      side *
      (0.31 * (1 - entry) +
        1.55 * first -
        3.13 * back -
        0.27 * arrest +
        0.21 * recoil -
        7 * fly);

    const thump = Math.max(
      0,
      1 - Math.min(Math.abs(t - a.tick - 3), Math.abs(t - b.tick - 3)) / 4,
    );
    this.lawyer.scale.set(
      side * scale * (1 - 0.22 * thump),
      scale * (1 + 0.17 * thump),
    );
  }

  private snag(p: TapeFrame) {
    const { u, tick: t } = p;
    const lawyer = this.lawyer;
    const pull =
      ease.smoothstep((t - 31) / 10) *
      (1 - ease.smoothstep((t - p.b.tick - 3) / 8));
    this.knot.visible = pull > 0;
    this.knot.position.copyFrom(lawyer.position);
    this.knot.rotation = lawyer.rotation;
    this.knot.scale.set(u);
    // The loose silk bows away from the face, then snaps straight at impact.
    const dx = (p.hoofX - lawyer.x) * pull;
    const dy = (p.hoofY - lawyer.y) * pull;
    const wind = -p.side * u * 57 * ease.smoothstep(dy / (141 * u));
    let x = lawyer.x;
    let y = lawyer.y;
    for (let i = 0; i < this.strap.length; i++) {
      const link = this.strap[i];
      if (!link) continue;
      link.visible = pull > 0;
      const f = (i + 1) / this.strap.length;
      const nx = lawyer.x + dx * f + wind * (4 * f * (1 - f));
      const ny = lawyer.y + dy * f;
      link.position.set(x, y);
      link.rotation = Math.atan2(ny - y, nx - x);
      link.scale.set(Math.hypot(nx - x, ny - y) + u, u);
      x = nx;
      y = ny;
    }
  }

  private litter(p: TapeFrame) {
    const { tick: t, side, u } = p;
    const fling = ease.linear((t - 39) / 56);
    const entry = ease.outCubic(t / 27);
    const origin =
      p.cx -
      side * (p.w * (0.25 + 0.6 * (1 - entry)) - u * (49 - 72 * p.narrow));
    this.brief.position.set(
      origin - side * p.w * 0.38 * fling,
      p.ground - u * (51 + 691 * fling * (1 - fling) - 169 * fling * fling),
    );
    this.brief.rotation = side * (0.13 + fling * 8);
    this.brief.scale.set(0.39 * u);
    this.brief.visible = fling < 1;
    for (let i = 0; i < this.papers.length; i++) {
      const paper = this.papers[i];
      if (!paper) continue;
      const landing = i % 2 === 0 ? p.a : p.b;
      const k = ease.linear((t - landing.tick - (i % 3)) / 54);
      paper.visible = landing.struck && k > 0 && k < 1;
      if (!paper.visible) continue;
      paper.position.set(
        landing.x + u * (i - 4) * 55 * k,
        landing.y + u * (155 * k * k - (700 + i * 55) * k * (1 - k)),
      );
      paper.rotation = side * (((i % 3) - 1) * 7 * k + i);
      paper.scale.set(u * (0.54 + (i % 3) * 0.1));
      paper.alpha = 1 - ease.smoothstep((k - 0.72) / 0.28);
    }
  }

  /** The anchor stays on the forehoof until the second impact releases the knot. */
  draw(p: TapeFrame) {
    this.swing(p);
    this.serve(p);
    this.snag(p);
    this.litter(p);
  }
}
