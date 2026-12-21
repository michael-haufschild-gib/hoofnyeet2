import { Container, Texture, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import { ventImpulse } from '../../scenery/vents/marks';
import { EndAct, endMesh, type FinaleFrame, FinaleScatter } from '../end/stage';
import { TheatreStrip } from '../end/seam';
import { pipeBurst, pipeCatch, pipeCel } from './plumbing';

const ROWS = 13;

class Wool {
  readonly view = new Container({ label: 'elastic fleece' });
  private readonly yarn;
  private readonly line;
  constructor(art: FuryArt) {
    const uv = new Float32Array(4 * (ROWS + 1));
    const ix = new Uint32Array(6 * ROWS);
    for (let i = 0; i <= ROWS; i++) {
      const v = 0.714 - (0.149 * i) / ROWS;
      uv.set([0.183, v, 0.462, v], 4 * i);
      const a = i * 2;
      if (i < ROWS) ix.set([a, a + 1, a + 2, a + 2, a + 1, a + 3], 6 * i);
    }
    this.line = new TheatreStrip(this.view, 'wool edge', ROWS, 0x471e38);
    this.yarn = this.view.addChild(
      endMesh(art.actor('sheep'), 'wool strand', uv, ix),
    );
  }

  use(texture: Texture) {
    this.yarn.texture = texture;
  }

  /** Sample a strip of the actual coat under the cup. @hot */
  stretch(
    x: number,
    y: number,
    endX: number,
    endY: number,
    t: number,
    pull: number,
  ) {
    const dx = endX - x;
    const dy = endY - y;
    const span = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / span;
    const ny = dx / span;
    const p = this.yarn.geometry.positions;
    for (let i = 0; i <= ROWS; i++) {
      const u = i / ROWS;
      const curve = u * (1 - u) * 4;
      const tension = pull * curve;
      const px = x + dx * u + tension * 9 * Math.sin(u * 8 + t * 16);
      const py = y + dy * u + tension * 23;
      const size =
        29 + 9 * u - 19 * tension + 5 * Math.sin(u * 16 - t * 14) * curve;
      this.line.edge(
        i,
        px - nx * (size + 4),
        py - ny * (size + 4),
        px + nx * (size + 4),
        py + ny * (size + 4),
      );
      p[4 * i] = px - nx * size;
      p[4 * i + 1] = py - ny * size;
      p[4 * i + 2] = px + nx * size;
      p[4 * i + 3] = py + ny * size;
    }
    this.line.finish();
    this.yarn.geometry.getBuffer('aPosition').update();
  }
}

/** The first stroke makes a seal. The last one brings back rather more than a fleece. */
export class PlungerGames extends EndAct {
  private readonly sheep;
  private readonly fleece;
  private readonly wool;
  private readonly cup;
  private readonly second;
  private readonly reverse;
  private readonly grip;
  private readonly pop;
  private readonly gut;

  constructor(art: FuryArt) {
    super();
    this.fleece = art.actor('sheep');
    this.sheep = this.rear.addChild(pictureOf(Texture.EMPTY, 186));
    this.sheep.label = 'woolly volunteer';
    this.wool = new Wool(art);
    this.rear.addChild(this.wool.view);
    this.cup = pipeCel(art, this.front, 0, 214, 'rubber lip');
    this.cup.anchor.set(0.5, 264 / 288);
    this.second = pipeCel(art, this.rear, 0, 163, 'double suction');
    this.second.anchor.copyFrom(this.cup.anchor);
    this.reverse = pipeCel(art, this.front, 1, 218, 'inverted sheep');
    this.grip = new FinaleScatter(art, this.front, [
      'spark',
      'spark',
      'eye',
      'spark',
    ]);
    this.pop = new FinaleScatter(art, this.front, [
      'bone',
      'eye',
      'heart',
      'spark',
      'brain',
      'spark',
      'bone',
      'tooth',
    ]);
    this.gut = new FinaleScatter(art, this.rear, [
      'eye',
      'spark',
      'brain',
      'spark',
      'tooth',
      'spark',
    ]);
  }

  /** Keep the same coat through the long tug, including when a glancing hit came first. */
  borrow(texture: Texture) {
    if (texture.width <= 1 || this.sheep.texture !== Texture.EMPTY) return;
    this.sheep.texture = texture;
    this.wool.use(texture);
  }

  /** A chained command must never pin an earlier opponent's texture. */
  vacate() {
    this.sheep.texture = Texture.EMPTY;
    this.wool.use(this.fleece);
    this.sheep.visible = this.wool.view.visible = this.reverse.visible = false;
  }

  /** One cup sticks, the other flicks its passenger free. @hot */
  private pump(f: FinaleFrame, tug: number) {
    const dt = f.age - f.first;
    const t = f.age - f.last;
    const first = f.aim(0),
      other = f.aim(0, 1),
      hit = f.aim(1);
    const suction =
      ease.smoothstep((dt + 0.331) / 0.331) - ease.outQuad(dt / 0.261);
    const whip = ease.smoothstep((t + 0.326) / 0.326) - ease.outQuad(t / 0.277);
    const release = ease.outQuad(t / 0.482);
    const fill = suction + whip;
    const down =
      ventImpulse(dt, -0.093, 0.029, 0.172) +
      ventImpulse(t, -0.094, 0.034, 0.152);
    const wind = ease.outQuad(suction),
      reach = ease.outQuad(whip);
    const x = (first?.x ?? -129) * wind + (hit?.x ?? -157) * reach;
    const y =
      (first?.y ?? f.floor - 56) * suction + (hit?.y ?? f.floor - 66) * whip;
    const ready = Math.min(f.floor - 208, 0.39 * f.floor);
    this.cup.position.set(
      x + (-65 + 194 * release) * (1 - wind - reach),
      y +
        (ready - (1 - ease.outQuad(f.age / 0.216)) * (ready + 141) - 24 * tug) *
          (1 - fill),
    );
    this.cup.rotation =
      -0.22 * suction + 0.54 * (1 - fill) + 0.26 * tug + 4.42 * release;
    this.cup.scale.set(0.74 + 0.18 * down, 0.75 - 0.23 * down);
    this.cup.alpha = 1 - ease.smoothstep((release - 0.658) / 0.342);
    this.second.visible = !!other && dt >= -0.25 && dt < 0.29;
    if (!other || !this.second.visible) return;
    const up = ease.smoothstep((dt + 0.25) / 0.25) - ease.outQuad(dt / 0.29);
    this.second.position.set(
      other.x + Math.sign(other.x) * 72 * (1 - up),
      other.y - (1 - up) * 272,
    );
    this.second.alpha = ease.outQuad(up * 1.69);
    this.second.rotation = 0.22 + Math.sign(other.x) * (1 - up) * 1.46;
  }

  /** The real catch rides above the kicks while the handle reaches down for a second yank. @hot */
  private stretch(f: FinaleFrame, tug: number) {
    const who = pipeCatch(f, 0);
    const dt = f.age - f.first;
    const t = f.age - f.last;
    const yank = pipeCatch(f, 1);
    this.sheep.visible = !!who && t < (yank ? 0.137 : 0.473);
    this.wool.view.visible = !!who && t < 0;
    if (!who || !this.sheep.visible) return;
    this.borrow(this.fleece);
    const lift = ease.outCubic(dt / 0.46);
    const slide = ease.inOutQuad(dt / 0.514);
    const y = Math.min(f.floor - 197, 0.46 * f.floor);
    const tall = who.tall + (166 - who.tall) * lift;
    const scale = tall / this.sheep.texture.height;
    this.sheep.scale.set(-scale * (1 + 0.11 * tug), scale * (1 - 0.13 * tug));
    const drop = yank ? ease.smoothstep(t / 0.137) : ease.outQuad(t / 0.473);
    this.sheep.alpha =
      ease.smoothstep((dt - 0.04) / 0.079) *
      (1 - ease.smoothstep((drop - 0.48) / 0.52));
    this.sheep.position.set(
      who.x +
        (-167 - who.x) * slide +
        19 * tug +
        ((yank?.x ?? -f.w / 2 - 188) + 167) * drop,
      who.y + (y - who.y) * lift + 18 * tug + ((yank?.y ?? y + 146) - y) * drop,
    );
    this.sheep.rotation = -0.18 * lift + 0.12 * tug - 3.85 * drop;
    if (!this.wool.view.visible) return;
    const swap =
      f.aim(0, 1) === who ? 1 - ease.smoothstep((dt - 0.109) / 0.163) : 0;
    this.wool.stretch(
      this.sheep.x + 43 * lift,
      this.sheep.y + 9 * lift,
      this.cup.x + (this.second.x - this.cup.x) * swap,
      this.cup.y + (this.second.y - this.cup.y) * swap,
      f.age,
      lift,
    );
  }

  /** The inside-out lining can only erupt from a fallen target. @hot */
  pose(f: FinaleFrame) {
    const stretch = ease.linear((f.age - f.first) / (f.last - f.first));
    const tug = 4 * stretch * (1 - stretch) * Math.sin(18 * f.age);
    this.pump(f, tug);
    this.stretch(f, tug);
    const t = f.age - f.last;
    const last = pipeCatch(f, 1);
    const flip = ease.smoothstep(t / 0.615);
    this.reverse.visible = !!last;
    const x = last?.x ?? -125;
    const y = last?.y ?? f.floor - 63;
    this.reverse.position.set(
      x + (-122 - x) * flip,
      y - (y - 0.395 * f.floor) * 4 * flip * (1 - flip) - 122 * flip,
    );
    this.reverse.rotation = 0.196 + 6.129 * flip;
    this.reverse.scale.set(0.776 * ease.outBack(t / 0.177));
    pipeBurst(f, this.grip, 0, f.age - f.first, 135);
    pipeBurst(f, this.pop, 1, t, 171, 1.24);
    pipeBurst(f, this.gut, 1, t - 0.063, 126);
  }

  /** The rubber and its passenger share the same stretch until the seal pops. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
    place: number,
  ) {
    if (f.age < at) {
      guest.position.set(x, y);
      guest.rotation = 0;
      return;
    }
    const lift = 4 * u * (1 - u);
    if (at === f.first) {
      const held = pipeCatch(f, 0);
      if (held && held.x === x && held.y === y) {
        guest.position.copyFrom(this.sheep.position);
        guest.rotation = this.sheep.rotation;
        guest.alpha *= 1 - this.sheep.alpha;
      } else {
        const dir = Math.sign(x);
        guest.position.set(
          x + dir * 0.255 * f.w * u,
          y - Math.min(y * 0.74, 0.419 * f.h) * lift,
        );
        guest.rotation = dir * 7 * u;
      }
      return;
    }
    const spin = u * Math.PI * 3 + place * 2.73;
    const pinch = ease.smoothstep(u / 0.43);
    guest.position.set(
      x + (this.reverse.x - x) * pinch + Math.sin(spin) * lift * 62,
      y + (this.reverse.y - y) * pinch - 72 * lift,
    );
    guest.rotation = 7.25 * u;
    guest.alpha *= 1 - ease.smoothstep(u / 0.58);
  }
}
