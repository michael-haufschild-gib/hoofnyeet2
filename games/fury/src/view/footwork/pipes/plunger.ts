import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import { ventImpulse } from '../../scenery/vents/marks';
import { EndAct, endMesh, type FinaleFrame, FinaleScatter } from '../end/stage';
import { TheatreStrip } from '../end/seam';
import { pipeCel } from './plumbing';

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

  /** Follow the patch under the cup, sampling only the sheep's unbroken fleece. @hot */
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
  private readonly wool;
  private readonly cup;
  private readonly reverse;
  private readonly grip;
  private readonly pop;
  private readonly gut;

  constructor(art: FuryArt) {
    super();
    this.sheep = this.rear.addChild(pictureOf(art.actor('sheep'), 186));
    this.sheep.label = 'woolly volunteer';
    this.sheep.scale.x *= -1;
    this.wool = new Wool(art);
    this.rear.addChild(this.wool.view);
    this.cup = pipeCel(art, this.front, 0, 214, 'rubber lip');
    this.cup.anchor.set(0.5, 264 / 288);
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

  /** The rubber stays planted while the handle rocks from one failed tug to the next. @hot */
  private pump(f: FinaleFrame, pull: number, tug: number) {
    const dt = f.age - f.first;
    const release = ease.outQuad((f.age - f.last) / 0.482);
    const arrive = ease.outCubic(f.age / 0.214);
    const seal = ventImpulse(dt, -0.128, 0, 0.139);
    const pressure = ease.inCubic((dt + 0.341) / 0.341);
    const lead = 1 - pressure;
    this.sheep.position.set(
      f.w * (0.034 - 0.216 * pull) + 11 * tug + 118 * (1 - arrive),
      f.h * (0.532 + 0.048 * seal) + 11 * pull,
    );
    this.sheep.rotation = -0.088 + 0.157 * seal + 0.163 * tug - 0.104 * pull;
    this.sheep.alpha = arrive;
    this.sheep.visible = f.age < f.last + 0.061;
    this.cup.position.set(
      this.sheep.x + 51 + 0.221 * f.w * pull + 0.068 * f.w * release,
      this.sheep.y -
        37 -
        0.179 * f.h * pull -
        22 * tug -
        227 * lead -
        81 * Math.sin(Math.PI * release),
    );
    this.cup.rotation = -0.189 + 0.998 * pull + 0.236 * tug + 4.64 * release;
    this.cup.scale.set(0.742 + 0.131 * seal, 0.742 - 0.183 * seal);
    this.cup.alpha = 1 - ease.smoothstep((release - 0.658) / 0.342);
    this.wool.view.visible = dt >= 0 && f.age < f.last;
    if (this.wool.view.visible)
      this.wool.stretch(
        this.sheep.x + 48,
        this.sheep.y - 4,
        this.cup.x,
        this.cup.y,
        f.age,
        pull,
      );
  }

  /** The red lining pops over the old coat, then the released sheep tries to right itself. @hot */
  pose(f: FinaleFrame) {
    const stretch = ease.smoothstep(
      (f.age - f.first - 0.093) / (f.last - f.first - 0.093),
    );
    const pull = stretch * (0.879 + 0.121 * stretch);
    const tug = 4 * stretch * (1 - stretch) * Math.sin(18 * f.age);
    const dt = f.age - f.last;
    this.pump(f, pull, tug);
    const flip = ease.outQuad(dt / 0.529);
    const bloom = ease.outBack(dt / 0.177);
    this.reverse.visible = dt >= 0;
    this.reverse.position.set(
      this.sheep.x + 0.228 * f.w * flip,
      this.sheep.y - 0.201 * f.h * 4 * flip * (1 - flip),
    );
    this.reverse.rotation = 0.196 + 6.129 * flip;
    this.reverse.scale.set(0.807 * bloom);
    this.grip.fly(f.age - f.first, 0.086 * f.w, 0.496 * f.h, 135);
    this.pop.fly(dt, -0.168 * f.w, 0.505 * f.h, 171, 1.24);
    this.gut.fly(dt - 0.063, 0.116 * f.w, 0.378 * f.h, 126);
  }

  /** A popped seal spits the first pair away. The last pull winds its catch into the lining. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
    place: number,
  ) {
    const dir = x < 0 ? -1 : 1;
    const lift = 4 * u * (1 - u);
    const pinch = ease.smoothstep(u / 0.388);
    if (at === f.first) {
      guest.position.set(
        x + dir * 0.254 * f.w * u,
        y - Math.min(y * 0.74, 0.419 * f.h) * lift,
      );
      guest.rotation = dir * 7 * u;
      return;
    }
    const spin = u * Math.PI * 3 + place * 2.73;
    guest.position.set(
      x + (this.reverse.x - x) * pinch + Math.sin(spin) * lift * 116,
      y + (this.reverse.y - y) * pinch + Math.cos(spin) * lift * 79,
    );
    guest.rotation = 9.45 * u;
  }
}
