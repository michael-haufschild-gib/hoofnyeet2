import { Graphics, Matrix } from 'pixi.js';
import {
  POSE_STRIDE,
  type Rig,
} from '../../../../../../packages/rig/src/index';

function offset(rig: Rig, name: string) {
  const index = rig.boneIndex.get(name);
  if (index === undefined) throw new RangeError('Missing jaw ' + name);
  return index * POSE_STRIDE;
}

function gum(w: Float64Array, axis: number, down: number) {
  return (w[axis + 4] ?? 0) - 84 * (w[axis] ?? 0) + down * (w[axis + 2] ?? 0);
}

/** The gap between the two independently hinged gums expands in both axes. */
export class Gullet {
  readonly view = new Graphics({ label: 'mouth lining' })
    .roundRect(-82, -50, 164, 100, 31)
    .fill(0x631032)
    .ellipse(0, -3, 67, 40)
    .fill(0x340c29);
  private readonly m = new Matrix();
  private readonly u: number;
  private readonly l: number;

  constructor(rig: Rig) {
    this.u = offset(rig, 'upper');
    this.l = offset(rig, 'lower');
  }

  /** Keep the dark lining tucked inside both candy rims through the snap. @hot */
  close(w: Float64Array) {
    const u = this.u,
      l = this.l;
    const tx = gum(w, u, -21),
      ty = gum(w, u + 1, -21);
    const bx = gum(w, l, 18),
      by = gum(w, l + 1, 18);
    this.m.set(
      ((w[u] ?? 0) + (w[l] ?? 0)) * 0.5,
      ((w[u + 1] ?? 0) + (w[l + 1] ?? 0)) * 0.5,
      (bx - tx) / 100,
      (by - ty) / 100,
      (tx + bx) * 0.5,
      (ty + by) * 0.5,
    );
    this.view.setFromMatrix(this.m);
  }
}
