import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import {
  EndAct,
  endCel,
  FINALE_SEATS,
  type FinaleFrame,
  FinaleScatter,
} from './stage';
import { RealitySeam, TheatreStrip, zipTravel } from './seam';

const RINGS = 15;
const PULL = 155;

function stitches(parent: Container) {
  const strand = new Graphics()
    .poly([0, -3.5, 94, -2.5, 100, 0, 94, 2.5, 0, 3.5])
    .fill(0x7d1f38)
    .poly([0, -1.8, 100, -0.8, 100, 0.8, 0, 1.8])
    .fill(0xffd985);
  strand.context.batchMode = 'batch';
  return Array.from({ length: FINALE_SEATS }, (_, i) => {
    const thread = i === 0 ? strand : new Graphics({ context: strand.context });
    thread.label = 'live stitch';
    return parent.addChild(thread);
  });
}

class Bungee {
  private readonly tubes;
  private readonly organ;
  private readonly sign;
  readonly view = new Container({ label: 'gut string' });

  constructor(art: FuryArt, sign: number) {
    this.sign = sign;
    this.tubes = [0x64213b, 0xe53f66, 0xff9a9c].map(
      (colour) => new TheatreStrip(this.view, 'elastic gut', RINGS, colour),
    );
    this.organ = this.view.addChild(
      pictureOf(art.common(sign < 0 ? 'carnage/heart' : 'carnage/brain'), 86),
    );
    this.organ.label = sign < 0 ? 'racing heart' : 'brain drain';
  }

  /** A snap of the cloth throws the organs out; the tubes bridle both on the way back. @hot */
  whip(f: FinaleFrame, x: number, y: number, energy: number) {
    const side = this.sign;
    const t = f.age - f.last;
    const start = ease.outBack((t + 1.11 - 0.072 * side) / 0.46);
    const pull = ease.inQuad((t - 0.015) / 0.31);
    const reach = start * (1 - pull);
    this.view.visible = reach > 0;
    if (!this.view.visible) return;
    const cycle = 11 * t + side;
    const kick = 0.55 + 0.45 * Math.cos(cycle);
    const drop = ease.smoothstep((t + 0.31) / 0.31);
    const victim = f.flank(side);
    const edge = side * Math.min(f.w * 0.346, 0.438 * f.h + 31 + 83 * kick);
    const lift = f.h * (0.035 + 0.152 * Math.sin(cycle * 0.76));
    const aimX = victim?.x ?? edge;
    const aimY = victim?.y ?? f.floor - 42;
    const dx = reach * (edge + (aimX - x - edge) * drop);
    const dy = reach * (lift + (aimY - y - lift) * drop);
    this.organ.position.set(x + dx, y + dy);
    this.organ.rotation = side * (-0.23 + 0.66 * Math.cos(cycle) + 5 * pull);
    this.organ.scale.set((81 * reach) / Math.max(1, this.organ.texture.height));
    for (let i = 0; i <= RINGS; i++) {
      const u = i / RINGS;
      const arc = 4 * u * (1 - u);
      const px = x + dx * u;
      const wave = u * 8 - cycle;
      const amp = 28 + 18 * energy;
      const sag = 51 + amp * Math.sin(wave);
      const py = y + dy * u + reach * arc * sag;
      // Keep the cross section normal to the curve as it switches from hanging to diving.
      const slope =
        dy + reach * (4 * (1 - 2 * u) * sag + 8 * arc * amp * Math.cos(wave));
      const normal =
        (side * reach) / Math.max(0.001, Math.sqrt(dx * dx + slope * slope));
      const nx = -slope * normal;
      const ny = dx * normal;
      this.tubes[0]?.edge(
        i,
        px - nx * 14,
        py - ny * 14,
        px + nx * 14,
        py + ny * 14,
      );
      this.tubes[1]?.edge(
        i,
        px - nx * 10,
        py - ny * 10,
        px + nx * 10,
        py + ny * 10,
      );
      this.tubes[2]?.edge(
        i,
        px - nx * 8,
        py - ny * 8,
        px - nx * 4,
        py - ny * 4,
      );
    }
    for (const tube of this.tubes) tube.finish();
  }
}

class Pull {
  private readonly slider;
  private readonly hand;
  private readonly held;
  constructor(art: FuryArt, layer: Container) {
    this.slider = endCel(art, layer, 9, 136, 'reset slider');
    this.slider.anchor.set(0.5, 77 / 288);
    this.hand = endCel(art, layer, 11, 144, 'pinch glove');
    this.hand.anchor.set(156 / 288, 255 / 288);
    this.held = layer.addChild(pictureOf(art.common('sprites/eye'), 35));
    this.held.label = 'last witness';
  }

  /** The seam spits out an eye. The rising glove pins it to the tab. @hot */
  grab(f: FinaleFrame, seam: RealitySeam, shake: number, knot: Container) {
    const t = f.age - f.last;
    const angle = -0.014 * shake;
    const reach = ease.outCubic(f.age / 0.202);
    const release = ease.inCubic((t - 0.515) / 0.3);
    this.slider.position.set(seam.x, seam.y);
    this.slider.rotation = angle;
    const arm = PULL * this.slider.scale.y;
    const px = seam.x - Math.sin(angle) * arm;
    const py = seam.y + Math.cos(angle) * arm;
    this.hand.position.set(
      px + (1 - reach + release) * f.w * 0.333,
      py - 95 * (1 - reach + release),
    );
    this.hand.rotation = 1.14 + angle - 0.24 * release;
    this.hand.alpha = reach * (1 - release);
    this.held.visible = t > 0.056;
    if (!this.held.visible) return;
    const hook = ease.smoothstep((t - 0.056) / 0.155);
    this.held.position.set(
      knot.x + (px - knot.x + 260 * (1 - hook)) * hook,
      knot.y + (py - knot.y) * hook,
    );
    // First stare into the hole. Then follow the fingers that let go.
    this.held.rotation =
      1.91 - 3.4 * (1 - hook) - 2.25 * ease.outBack((t - 0.515) / 0.17);
    this.held.scale.set(
      (51 * ease.outBack((t - 0.056) / 0.108)) /
        Math.max(1, this.held.texture.height),
    );
  }
}

/** Unzip the world, turn it inside out, then catch the last witness in the handle. */
export class FactoryReset extends EndAct {
  private readonly seam;
  private readonly left;
  private readonly right;
  private readonly entrails;
  private readonly hand;
  private readonly loose;
  private readonly spray;
  private readonly knot;
  private readonly scrap;
  private readonly threads;
  private readonly stitches;

  constructor(art: FuryArt) {
    super();
    this.seam = new RealitySeam();
    this.rear.addChild(this.seam.view);
    this.left = new Bungee(art, -1);
    this.right = new Bungee(art, 1);
    this.rear.addChild(this.left.view, this.right.view);
    this.stitches = stitches(this.rear);
    this.entrails = endCel(art, this.rear, 10, 224, 'tangled insides');
    this.loose = new FinaleScatter(art, this.front, [
      'eye',
      'tooth',
      'heart',
      'bone',
      'spark',
      'eye',
      'brain',
      'spark',
      'bone',
    ]);
    this.spray = new FinaleScatter(art, this.front, [
      'brain',
      'eye',
      'spark',
      'heart',
      'bone',
      'spark',
      'tooth',
      'eye',
    ]);
    this.knot = new FinaleScatter(art, this.rear, [
      'spark',
      'tooth',
      'eye',
      'spark',
      'heart',
      'spark',
    ]);
    this.scrap = new FinaleScatter(art, this.rear, [
      'brain',
      'spark',
      'bone',
      'eye',
      'spark',
      'tooth',
    ]);
    this.threads = this.front.addChild(new Container());
    this.hand = new Pull(art, this.threads);
  }

  /** The rip and the glove move. The player's camera and light level stay still. @hot */
  pose(f: FinaleFrame) {
    const { w, h, age, last } = f;
    const t = age - last;
    const zip = zipTravel(f);
    const enter = ease.outCubic(age / 0.21);
    const stretch = ease.smoothstep((t + 0.975) / 0.813);
    const shake = stretch * (1 - ease.smoothstep(t / 0.21));
    const wobble = (5 + 15 * shake) * Math.sin(8 * age + 4 * stretch);
    this.seam.open(f, zip, wobble);
    this.seam.view.alpha = this.threads.alpha = enter;
    const x = wobble * 1.83;
    const y = h * (0.199 + 0.23 * zip) + 24 * shake * Math.sin(18 * age);
    const ball =
      ease.outBack((age - 0.789) / 0.413) *
      (1 - ease.inCubic((t + 0.029) / 0.396));
    this.entrails.visible = ball > 0;
    this.entrails.position.set(x, y);
    this.hand.grab(f, this.seam, wobble, this.entrails);
    this.entrails.scale.set(ball * 0.812);
    this.entrails.rotation =
      -0.179 +
      0.13 * Math.sin(9 * age) +
      0.414 * shake * Math.sin(19 * age) +
      6 * ease.inQuad(t / 0.42);
    this.left.whip(f, x, y, shake);
    this.right.whip(f, x, y, shake);
    this.knot.fly(t + 0.65, -0.196 * w, 0.54 * h, 114, 1.23);
    this.scrap.fly(t + 0.423, 0.212 * w, 0.54 * h, 127, 1.21);
    const throwTo = Math.min(w * 0.279, h * 0.368);
    const left = f.flank(-1);
    const right = f.flank(1);
    this.loose.fly(left ? t : -1, left?.x ?? 0, left?.y ?? 0, throwTo, 1.5);
    this.spray.fly(right ? t : -1, right?.x ?? 0, right?.y ?? 0, throwTo, 1.5);
    for (const thread of this.stitches) thread.visible = false;
  }

  /** Stagger the last few bodies so the whole cast clears the closing teeth. @hot */
  override carryDuration(place: number) {
    return 0.305 + 0.025 * (place % 5);
  }

  /** Each passenger is caught at its actual centre and winds around the rising pull. @hot */
  override carry(
    guest: Sprite,
    f: FinaleFrame,
    x: number,
    y: number,
    u: number,
    at: number,
    place: number,
    seat: number,
  ) {
    guest.position.set(x, y);
    guest.rotation = 0;
    const thread = this.stitches[seat];
    if (!thread || f.age < at) return;
    const tension = Math.sin(Math.PI * u);
    const winding = (place % 2 === 0 ? 1 : -1) * Math.PI * u;
    const px = (x - this.seam.x) * (1 - u) + 16 * tension * Math.sin(winding);
    const py =
      (y - this.seam.y) * (1 - u) - tension * (45 + 25 * Math.cos(place * 2.6));
    guest.position.set(this.seam.x + px, this.seam.y + py);
    guest.rotation = winding * 1.65;
    guest.scale.x *= 1 - tension * 0.41;
    guest.scale.y *= 1 + tension * 0.57;
    thread.position.set(this.seam.x, this.seam.y);
    thread.visible = true;
    thread.rotation = Math.atan2(py, px);
    thread.scale.set(Math.hypot(px, py) / 100, 1 - 0.7 * u);
    thread.alpha = guest.alpha;
  }
}
