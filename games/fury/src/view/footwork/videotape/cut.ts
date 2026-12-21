import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { filmProp, type TapeFrame } from './projection';

function print() {
  const ink = new Graphics({ label: 'handprint' });
  ink
    .ellipse(0, 0, 23, 23)
    .fill(0x8d0c35)
    .ellipse(-1, 1, 21, 19)
    .fill(0xf02343)
    .rect(8, 12, 6, 26)
    .circle(11, 38, 3)
    .fill(0xe3163a);
  for (let i = 0; i < 5; i++) {
    ink
      .ellipse(
        i * 12 - 23,
        i === 4 ? -11 : -29,
        5,
        i === 4 ? 11 : 15 - (i % 2) * 3,
      )
      .fill(0xf63c43);
  }
  return ink;
}

function strip() {
  const film = new Graphics({ label: 'film strip' });
  film
    .rect(0, -12, 120, 24)
    .fill(0xb64c44)
    .rect(0, -10, 120, 20)
    .fill(0x190f22);
  for (let q = 0; q < 12; q++) {
    film
      .rect(q * 10 + 2, -8, 5, 3)
      .rect(q * 10 + 2, 5, 5, 3)
      .fill(0xffe396);
  }
  return film;
}

/** A hinged pair of jaws. The bolt at the left end stays put through all three bites. */
export class DirectorsCut {
  readonly view = new Container({ label: 'Directors Cut', visible: false });
  private readonly frame = new Container();
  private readonly hinge = new Container();
  private readonly leader = strip();
  private readonly reel;
  private readonly jaw;
  private readonly prints;

  constructor(art: FuryArt) {
    this.view.addChild(this.frame);
    this.frame.addChild(this.leader);
    this.reel = filmProp(art, this.frame, 8, 'film reel', 115, 115);
    this.frame.addChild(this.hinge);
    this.hinge.position.set(-124, -28);
    this.hinge.addChild(
      new Graphics({ label: 'hinge plate' })
        .roundRect(-22, -15, 44, 89, 12)
        .fill(0x180f21)
        .roundRect(-15, 0, 30, 61, 8)
        .fill(0x645866)
        .rect(-11, 0, 5, 49)
        .fill(0xeeb65c),
    );
    const slate = filmProp(art, this.hinge, 6, 'slate', 26, 267);
    slate.scale.y = -1;
    this.jaw = filmProp(art, this.hinge, 7, 'clap stick', 30, 144);
    this.prints = Array.from({ length: 3 }, (_, i) => {
      const stamp = this.hinge.addChild(print());
      stamp.position.set(52 + i * 81, 145 + (i % 2) * 12);
      stamp.rotation = -0.41 + i * 0.32;
      return stamp;
    });
  }

  private clap(p: TapeFrame) {
    const { tick: t, a, b, c } = p;
    const shut = 1 - ease.smoothstep((t - a.tick + 17) / 17);
    const lift =
      ease.outCubic((t - a.tick - 4) / 17) -
      ease.smoothstep((t - b.tick + 16) / 16);
    // Make the last cut from underneath. Cock the jaw halfway while
    // the board turns over, leaving room to close just above the pads.
    const jaw =
      (ease.outCubic((t - b.tick - 4) / 26) -
        ease.smoothstep((t - c.tick + 21) / 21)) *
      (1 - 0.525 * ease.smoothstep((t - b.tick - 28) / 50));
    const flop = ease.outQuad((t - c.tick - 7) / 14);
    const rise = shut + lift + jaw + flop * 0.3;
    this.jaw.rotation = rise === 0 ? 0 : -rise * 1.13;
    for (let i = 0; i < this.prints.length; i++) {
      const ink = this.prints[i];
      const cue = p.takes[i];
      if (ink && cue) ink.visible = cue.held;
    }
  }

  private spool(p: TapeFrame) {
    const wind = ease.smoothstep((p.tick - p.b.tick - 7) / 73);
    const throwOff = ease.outCubic((p.tick - p.c.tick) / 46);
    const x = -119 - 94 * wind - 98 * throwOff;
    const y = -117 - 37 * Math.sin(p.tick * 0.082) - 45 * throwOff + 255 * wind;
    this.reel.scale.set(0.54 + 0.08 * wind);
    this.reel.position.set(x, y);
    this.reel.rotation = 0.18 * p.tick + wind * 3;
    this.leader.position.copyFrom(this.hinge.position);
    const dx = x - this.hinge.x,
      dy = y - this.hinge.y;
    this.leader.scale.x = Math.hypot(dx, dy) / 120;
    this.leader.rotation = Math.atan2(dy, dx);
  }

  /** The jaw closes on the live target before the exposed prints spring out to the wing. */
  draw(p: TapeFrame) {
    const { tick: t, u, side, a, b, c } = p;
    const arrive = 1 - ease.outCubic(t / 31);
    const scoot = ease.smoothstep((t - a.tick - 5) / 28);
    const vault = ease.smoothstep((t - b.tick - 6) / 91);
    const recoil = ease.smoothstep((t - c.tick - 2) / 18);
    const leave = ease.inQuad((t - c.tick - 29) / 30);
    const mid = 4 * vault * (1 - vault);
    const x = a.x + (b.x - a.x) * scoot + (c.x - b.x) * vault;
    const y = a.y + (b.y - a.y) * scoot + (c.y - b.y) * vault;
    const room = Math.max(0, c.y - p.ground + 159 * u);
    const dive = vault * vault * (1 - ease.smoothstep((t - c.tick + 21) / 21));
    const lift = (165 + 39 * p.headroom) * mid + 107 * scoot * (1 - scoot);
    const wing = p.cx - side * p.w * 0.26;
    const bill = p.ground - (109 + 106 * p.headroom) * u;
    const scale =
      u *
      (0.635 + 0.158 * scoot + (0.161 - 0.25 * p.narrow) * vault - 0.222 * mid);
    this.frame.position.set(
      x + (wing - x) * recoil + side * p.w * (0.53 * arrive - 0.59 * leave),
      y +
        (bill - y) * recoil -
        u * lift -
        room * dive -
        p.h * (arrive * 0.43 + leave),
    );
    this.frame.scale.set(side * scale, scale);
    this.frame.rotation =
      side * (arrive * 0.59 + vault * Math.PI + 0.12 * recoil + leave * 3.3);
    this.clap(p);
    this.spool(p);
  }
}
