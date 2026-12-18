import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { pictureOf, stuntProp } from '../gear/acts';
import { costumePath } from '../players/program';

/** The flying kick pulls the dragon out by its tail. Its mouth snaps on each button press. */
export class StoolDragon {
  readonly view = new Container({ label: 'stool dragon' });
  private readonly head = new Container({ label: 'snout' });
  private readonly spine: Sprite[] = [];
  private readonly skirt: Sprite;
  private readonly muzzle: Sprite;
  private readonly jaw: Sprite;
  private readonly spit: Sprite;
  private readonly marks: Sprite[] = [];

  constructor(art: FuryArt) {
    for (let i = 0; i < 6; i++) {
      const scale = stuntProp(
        art,
        'shitstorm',
        this.view,
        7,
        58 + i * 11,
        'vertebra',
      );
      this.spine.push(scale);
    }
    this.skirt = stuntProp(art, 'shitstorm', this.view, 11, 215, 'fire wheel');
    this.skirt.anchor.set(0.15, 0.5);
    this.view.addChild(this.head);
    this.spit = stuntProp(art, 'shitstorm', this.head, 10, 120, 'hawk');
    this.spit.anchor.set(0.08, 0.5);
    this.jaw = stuntProp(art, 'shitstorm', this.head, 9, 104, 'jut');
    this.jaw.anchor.set(0.18, 0.38);
    this.jaw.position.set(-29, 12);
    // Hinge the upper skull separately from the open lower teeth.
    this.muzzle = pictureOf(
      art.frame(costumePath('shitstorm'), 0, 288, 144, 100),
      138,
    );
    this.muzzle.label = 'snarl';
    this.muzzle.anchor.set(0.37, 0.82);
    this.head.addChild(this.muzzle);
    for (let i = 0; i < 4; i++) {
      const stud = pictureOf(art.stunt('corn'), 28 + 3 * i);
      this.marks.push(stud);
      this.view.addChild(stud);
    }
  }

  /** Smoothly link every scale, even as the snout banks back across the lane. @hot */
  private snake(t: number, x: number, y: number, k: number) {
    const back = ease.smoothstep((t - 0.58) / 0.24);
    const length = 171 * (2 * back - 1);
    const rise = 53 + 35 * back;
    const crest = 39 * Math.sin(15 * t) + 51 * (1 - back);
    for (let i = 0; i < this.spine.length; i++) {
      const bone = this.spine[i];
      if (!bone) continue;
      const r = (i + 1) / 7;
      const u = 1 - r;
      const wave = Math.sin(t * 30 - r * 6);
      const lift = 4 * r * u * (crest + 13 * wave) + rise * u;
      bone.position.set(x + k * length * u, y + k * lift);
      bone.scale.set(k * (0.63 + 0.33 * r), k * (0.45 + 0.39 * r));
      const tangent = rise + 4 * (2 * r - 1) * crest;
      bone.rotation = Math.atan2(-tangent, -length) + 0.26 * wave;
    }
  }

  /** A front of flying kernels follows the knuckles right through the turn. @hot */
  private corn(t: number, x: number, y: number) {
    for (let i = 0; i < this.marks.length; i++) {
      const bit = this.marks[i];
      if (!bit) continue;
      const z = (t - 0.34) * 2.23 - 0.06 * i;
      bit.visible = z >= 0 && z < 1;
      if (!bit.visible) continue;
      const v = 4 * z * (1 - z);
      bit.position.set(x + z * (i * 56 - 160), y - v * (81 + i * 26));
      bit.rotation = i + z * 9;
      bit.alpha = Math.min(1, (1 - z) * 5);
    }
  }

  /** Sample the fly-out, crest and return from the cast's original timeline. @hot */
  pose(t: number, x: number, snap: number) {
    const grow = ease.outCubic((t - 0.28) / 0.2);
    const pop = ease.smoothstep((t - 0.895) / 0.105);
    const k = grow * (1 - 0.8 * pop);
    this.view.visible = k > 0;
    if (!this.view.visible) return;
    const rear = ease.smoothstep((t - 0.67) / 0.2);
    const soar = Math.sin((t - 0.44) * Math.PI * 4.2);
    const chew = Math.max(snap, rear * rear, Math.sin(t * 41));
    const y =
      -86 - 46 * Math.max(0, soar) - 106 * rear + 28 * (1 - grow) - 30 * pop;
    const turn = ease.smoothstep((t - 0.636) / 0.086);
    const face = turn < 0.5 ? 1 : -1;
    const at = x - 14 + snap * face * 17 - 38 * rear + 91 * pop;
    this.snake(t, at, y, k);
    this.head.position.set(at, y);
    const spin = Math.sin(Math.PI * turn);
    this.head.scale.set(
      face * (0.86 + 0.1 * chew - 0.6 * spin) * k,
      (0.92 - 0.14 * chew) * k,
    );
    this.head.rotation = face * (-0.09 - 0.29 * soar + 0.4 * spin - 0.35 * pop);
    this.muzzle.rotation = -0.14 + 0.19 * chew;
    this.jaw.rotation = 0.41 - 0.4 * chew;
    this.jaw.y = 17 - 12 * chew;
    this.spit.position.set(15, 28);
    this.spit.scale.set(0.18 + 0.9 * snap, 0.23 + 0.54 * snap);
    this.spit.rotation = 0.18;
    this.skirt.position.set(at - 24 * face, y - 6);
    this.skirt.scale.set(k);
    this.skirt.rotation = t * 18;
    this.corn(t, x, y);
  }
}
