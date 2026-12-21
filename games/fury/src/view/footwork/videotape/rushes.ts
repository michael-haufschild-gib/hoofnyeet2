import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { TapeFrame } from './projection';
import type { FuryArt } from '../../art';
import { FootworkContact, type ContactGrid } from '../contact';

function pop() {
  return new Graphics({ label: 'film contact' })
    .poly([
      -64, -7, -23, -15, -40, -47, -9, -25, 10, -58, 21, -28, 67, -43, 39, -8,
      82, 7, 34, 18, 57, 41, 12, 24, -11, 62, -25, 23, -50, 30, -29, 7,
    ])
    .fill(0x4d0e2d)
    .poly([
      -51, -6, -17, -11, -27, -34, -7, -18, 8, -43, 18, -20, 53, -35, 27, -6,
      62, 5, 20, 17, 39, 30, 7, 17, -9, 46, -19, 16, -41, 25, -19, 4,
    ])
    .fill(0xe2133c)
    .poly([
      -31, -6, -8, -8, 8, -29, 12, -12, 41, -21, 20, -2, 39, 4, 5, 11, -7, 27,
      -10, 10, -32, 12, -10, 1,
    ])
    .fill(0xffb11f)
    .ellipse(2, 0, 17, 9)
    .fill(0xfff6cc);
}

function spit() {
  const g = new Graphics();
  for (let i = 0; i < 11; i++) {
    const t = i * 2.34;
    const x = (44 + i * 4) * Math.cos(t) + 22;
    const y = (34 + i * 3) * Math.sin(t);
    const r = 4 + (i % 6);
    g.circle(x, y, r)
      .fill(0x630628)
      .circle(x - 1, y - 1, r * 0.82)
      .fill(0xed1142)
      .circle(x - 2, y - 2, r * 0.26)
      .fill(0xff9496);
  }
  return g;
}

// The clapper separates the actual image along the cutting edge. Masks avoid owning new textures.
class Offcut {
  readonly node: Container;
  readonly face: Sprite;
  constructor(parent: Container, top: boolean) {
    this.node = parent.addChild(
      new Container({ label: top ? 'upper rushes' : 'lower rushes' }),
    );
    const clip = new Graphics().rect(-1, top ? -1 : 0, 2, 1).fill(0xffffff);
    this.face = new Sprite();
    this.face.anchor.set(0.5);
    this.node.addChild(this.face, clip);
    this.face.mask = clip;
    this.node.addChild(
      new Graphics()
        .ellipse(0, 0, 0.37, 0.063)
        .fill(0x691033)
        .ellipse(0, -0.008, 0.33, 0.045)
        .fill(0xe71541)
        .ellipse(0, -0.014, 0.092, 0.037)
        .fill(0xffdec8),
    );
  }

  split(
    texture: Texture,
    x: number,
    y: number,
    size: number,
    dir: number,
    turn: number,
    alpha: number,
  ) {
    this.face.texture = texture;
    this.face.scale.set(1 / Math.max(1, texture.height));
    this.node.visible = true;
    this.node.position.set(x, y);
    this.node.scale.set(-dir * size, size);
    this.node.rotation = turn;
    this.node.alpha = alpha;
  }

  clear() {
    this.node.visible = false;
    this.face.texture = Texture.EMPTY;
  }
}

/** Six indexed extras. Live lanes without an actual hit never grow a sheep. */
export class MovieExtra {
  private readonly face = new Sprite();
  private readonly burst = pop();
  private readonly drops = spit();
  private readonly slash = new Graphics({ label: 'follow through' })
    .poly([0, -5, 0.37, -13, 0.66, -4, 1, -2, 0.78, 6, 0.53, 2, 0.22, 8, 0, 1])
    .fill(0x96163e)
    .poly([0, -2, 0.37, -10, 0.62, -2, 1, -1, 0.51, 1, 0.24, 4, 0, 1])
    .fill(0xffc331)
    .poly([0, -1, 0.37, -7, 0.61, -1, 1, 0, 0.27, 2])
    .fill(0xffefd2);
  private readonly top?: Offcut;
  private readonly bottom?: Offcut;
  private readonly wool: Texture;
  private readonly point = new FootworkContact();
  private size = 0;
  private x = 0;
  private y = 0;
  private dir = 1;
  private texture = Texture.EMPTY;

  constructor(art: FuryArt, cast: Container, paint: Container, cuts: boolean) {
    this.wool = art.actor('sheep');
    this.face.label = 'film extra';
    this.face.anchor.set(0.5);
    cast.addChild(this.face);
    const streaks = cuts ? cast : paint;
    streaks.addChild(this.slash);
    if (cuts) {
      this.top = new Offcut(paint, true);
      this.bottom = new Offcut(paint, false);
    }
    paint.addChild(this.burst, this.drops);
    this.clear();
  }

  /** Stop-specific pictures must be unbound before the cast is released on travel. */
  clear() {
    this.face.visible = this.burst.visible = this.drops.visible = false;
    this.face.texture = this.texture = Texture.EMPTY;
    this.size = 0;
    this.slash.visible = false;
    this.top?.clear();
    this.bottom?.clear();
  }

  /** Strike coordinates are already projected by the stage. */
  hit(x: number, y: number, size: number, texture: Texture | undefined) {
    this.point.set(x, y, Math.max(1, size));
    this.texture = texture ?? Texture.EMPTY;
    return this.texture !== Texture.EMPTY;
  }

  /** Aim the prop at the same group of extras on either side of a turn. */
  project(width: number, height: number, grid?: ContactGrid) {
    this.point.project(width, height, grid);
    this.x = this.point.x;
    this.y = this.point.y;
    this.size = this.point.tall;
    return this.point;
  }

  private carry(prop: Container, age: number, rank: number, u: number) {
    const bind = ease.smoothstep((age - 2) / 11);
    const distance = 31 * u * (rank === 0 ? -1 : 1);
    const cos = Math.cos(prop.rotation);
    const sin = Math.sin(prop.rotation);
    const snug = 1 - (1 - Math.min(1, (55 * u) / this.size)) * bind;
    this.face.scale.x *= snug;
    this.face.scale.y *= snug;
    this.face.position.set(
      this.x + (prop.x + cos * distance - this.x) * bind,
      this.y + (prop.y + sin * distance - this.y) * bind,
    );
    this.face.rotation = bind * Math.atan2(sin, cos);
  }

  private extra(p: TapeFrame, age: number, rank: number) {
    const entry = ease.outCubic((age + 35 - 3 * rank) / 22);
    const split = p.cut && age >= 0;
    const throwTime = ease.linear((age - 3) / 39);
    const moving = 4 * throwTime * (1 - throwTime);
    const incoming = p.practice && entry > 0;
    this.face.visible =
      !split &&
      (incoming || age >= 0) &&
      age < 42 &&
      this.texture !== Texture.EMPTY;
    if (!this.face.visible) return;
    const advance = (1 - entry) * p.w * 0.47;
    const depth = this.size / Math.max(1, this.texture.height);
    this.face.texture = this.texture;
    const compress = ease.linear(age / 2) * (1 - ease.outQuad((age - 3) / 8));
    this.face.scale.set(
      -this.dir * depth * (1 + 0.24 * compress),
      depth * (1 - 0.31 * compress),
    );
    this.face.alpha = 1 - ease.smoothstep(throwTime * 3 - 2);
    this.face.position.set(
      this.x + this.dir * (advance + p.u * throwTime * (141 + 23 * rank)),
      this.y +
        p.u *
          (44 * throwTime -
            (135 + rank * 22) * moving -
            (p.cut ? 29 * ease.outQuad(-age / 13) : 0) -
            147 * entry * (1 - entry)),
    );
    this.face.rotation =
      this.dir * (throwTime * (6.4 + rank) - 0.42 * (1 - entry));
  }

  private tear(age: number, rank: number) {
    const { size, x, y, dir, texture } = this;
    const f = age / 48;
    const arc = 4 * f * (1 - f);
    const fade = 1 - ease.smoothstep(f * 4 - 3);
    this.top?.split(
      texture,
      x + dir * size * f * (1.7 + rank * 0.57),
      y + size * (0.45 * f - 2.08 * arc),
      size,
      dir,
      dir * 6 * f,
      fade,
    );
    this.bottom?.split(
      texture,
      x - dir * size * f * (1.24 + rank * 0.22),
      y + size * (f * f * 0.61 + 0.79 * arc),
      size,
      dir,
      -dir * 5.4 * f,
      fade,
    );
  }

  private contact(p: TapeFrame, age: number, rank: number) {
    if (age < 0 || age >= 48) return;
    const z = Math.max(0.64 * p.u, Math.min(1.45 * p.u, this.size / 88));
    if (p.cut && this.texture !== Texture.EMPTY) this.tear(age, rank);
    this.burst.visible = age < 12;
    this.burst.position.set(this.x, this.y);
    this.burst.rotation = this.dir * (0.24 * rank + 0.045 * age);
    this.burst.scale.set(this.dir * z, z);
    this.burst.alpha = 1 - ease.smoothstep((age - 3) / 9);
    const drift = ease.outCubic(age / 39);
    this.drops.visible = age < 39 && this.texture !== Texture.EMPTY;
    this.drops.position.set(
      this.x + this.dir * z * 26 * drift,
      this.y + z * age * (age * 0.107 - 2.9),
    );
    const radius = z * (0.4 + 1.32 * drift);
    this.drops.scale.set(this.dir * radius, radius);
    this.drops.alpha = 1 - ease.smoothstep((age - 19) / 20);
  }

  private smear(p: TapeFrame, shot: TapeFrame['a'], age: number) {
    if (age < 0 || age >= 11) return;
    const direct = shot.lane || p.saw;
    const source = direct ? undefined : shot.carrier;
    const origin = source?.x ?? shot.targets[0].x;
    const start =
      source?.y ?? (direct ? shot.targets[0].y : p.ground - shot.launch * p.u);
    const dx = this.x - origin,
      dy = this.y - start;
    if (direct && Math.abs(dx) < 92 * p.u && Math.abs(dy) < 36 * p.u) return;
    this.slash.visible = true;
    this.slash.position.set(origin, start);
    this.slash.scale.set(Math.hypot(dx, dy), p.u);
    this.slash.rotation = Math.atan2(dy, dx);
    this.slash.alpha = 1 - ease.smoothstep(age / 11);
  }

  /** A single strike may shear all three extras on precisely the same frame. */
  draw(p: TapeFrame, shot: TapeFrame['a'], rank: number) {
    this.burst.visible = this.drops.visible = this.face.visible = false;
    this.slash.visible = false;
    if (this.top && this.bottom)
      this.top.node.visible = this.bottom.node.visible = false;
    const mark = shot.targets[rank];
    if (p.practice && mark) {
      this.texture = this.wool;
      this.size = p.u * (shot.capacity === 3 ? 69 : 82);
      this.x = mark.x;
      this.y = mark.y;
    }
    if (!this.size) return;
    this.dir = shot.lane || Math.sign(this.x - p.cx) || p.side;
    const age = p.tick - shot.tick;
    this.extra(p, age, rank);
    if (shot.carrier && this.face.visible && age >= 0)
      this.carry(shot.carrier, age, rank, p.u);
    this.smear(p, shot, age);
    this.contact(p, age, rank);
  }
}
