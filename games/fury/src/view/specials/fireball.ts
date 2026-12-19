import { Container, MeshPlane, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { pictureOf, stuntProp } from '../gear/acts';

const ROWS = 15;
const COLS = 13;

function inferno(art: FuryArt) {
  const face = new MeshPlane({
    texture: art.fallout(0),
    verticesX: COLS,
    verticesY: ROWS,
    label: 'mushroom laugh',
  });
  const grid = face.geometry;
  // The shared mesh shader otherwise holds this sheet past the end of the run.
  grid.batchMode = 'batch';
  face.once('destroyed', () => grid.destroy(true));
  return face;
}

/** The hot gas rises and rolls back down around the column. The mouth rides the updraft. @hot */
function billow(face: MeshPlane, t: number, size: number, jaw: number) {
  const points = face.geometry.positions;
  let i = 0;
  for (let row = 0; row < ROWS; row++) {
    const v = row / (ROWS - 1);
    const chin = ease.smoothstep((v - 0.52) / 0.27);
    const muzzle = 0.11 * Math.sin(3.14 * v) * jaw;
    const puff = Math.sin(t * 13 + v * 12) * 0.067;
    const rise = Math.cos(t * 9 - v * 12) * 0.04;
    for (let col = 0; col < COLS; col++) {
      const x = col / (COLS - 1) - 0.5;
      const rim = ease.smoothstep((Math.abs(x) - 0.23) / 0.26);
      const throat = (1 - rim) * chin;
      points[i++] =
        size * (x * (1 + rim * puff - muzzle * throat) + jaw * throat * 0.032);
      points[i++] = size * (v - 0.47 + rim * rise + throat * 0.116 * jaw);
    }
  }
  face.geometry.getBuffer('aPosition').update();
}

class Front {
  private readonly roll: Sprite;
  private readonly smoke: Sprite;
  private readonly ring: Sprite;
  private readonly side: number;

  constructor(layer: Container, art: FuryArt, side: number) {
    this.side = side;
    this.smoke = pictureOf(art.fallout(2), 158);
    this.roll = pictureOf(art.fallout(2), 220);
    layer.addChild(this.smoke, this.roll);
    this.ring = stuntProp(art, 'bunker', layer, 11, 54, 'smoke ring');
  }

  /** Boiling gas outruns the smoke and rolls back on itself after the pressure wave. @hot */
  pose(t: number, span: number) {
    const side = this.side;
    const radius = Math.min(span, 700);
    const blast = ease.outCubic(t / 0.72);
    const reach = radius * blast;
    const height = 182 * ease.outBack((t + 0.015) / 0.29);
    const eddy = Math.sin(13 * t);
    this.roll.setSize(reach * 0.66 + 74, height * (1 + 0.11 * eddy));
    this.roll.scale.x = side * Math.abs(this.roll.scale.x);
    this.roll.position.set(
      side * reach * 0.8,
      22 - height * 0.38 - t * t * 105,
    );
    this.roll.rotation = -side * (0.06 + 0.48 * t * t);
    this.roll.alpha = 1 - ease.smoothstep((t - 0.43) / 0.56);
    this.smoke.setSize(reach * 0.87 + 42, height * 0.77);
    this.smoke.scale.x = side * Math.abs(this.smoke.scale.x);
    this.smoke.position.set(side * reach * 0.56, 4 - height * 0.3 - t * t * 65);
    this.smoke.rotation = side * 0.13 * eddy;
    this.smoke.alpha = 1 - ease.smoothstep((t - 0.53) / 0.62);
    const u = ease.linear((t - 0.16) / 0.73);
    this.ring.visible = u > 0 && u < 1;
    if (!this.ring.visible) return;
    this.ring.setSize(61 + 112 * u, 58 + 28 * u);
    this.ring.position.set(side * (128 + u * 156), -79 - u * 164);
    this.ring.rotation = side * (0.26 + u * 1.75);
    this.ring.alpha = 1 - ease.inQuad(u);
  }
}

/** A mushroom cloud grows from the impact crater. The cap gets the last laugh. */
export class Fireball {
  readonly view = new Container({ label: 'ground zero', visible: false });
  private readonly column: Sprite;
  private readonly face: MeshPlane;
  private readonly left: Front;
  private readonly right: Front;
  private readonly collar: Sprite;
  private readonly skulls: Sprite[] = [];

  constructor(decor: Container, art: FuryArt) {
    this.column = pictureOf(art.fallout(1), 380);
    this.column.anchor.set(0.5, 0.964);
    this.column.label = 'fire column';
    this.view.addChild(this.column);
    this.left = new Front(this.view, art, -1);
    this.right = new Front(this.view, art, 1);
    this.collar = stuntProp(art, 'bunker', this.view, 11, 127, 'shock collar');
    this.face = inferno(art);
    this.view.addChild(this.face);
    for (let i = 0; i < 6; i++) {
      const skull = pictureOf(art.fallout(3), 72);
      skull.label = 'hellfire';
      this.view.addChild(skull);
      this.skulls.push(skull);
    }
    decor.addChild(this.view);
  }

  /** A spinning fan of skulls rides the front rather than raining on fresh targets. @hot */
  private sparks(t: number, span: number) {
    for (let i = 0; i < this.skulls.length; i++) {
      const skull = this.skulls[i];
      if (!skull) continue;
      const pair = Math.floor(i / 2);
      const u = (t - 0.052 * pair) / 0.58;
      skull.visible = u >= 0 && u < 1;
      if (!skull.visible) continue;
      const side = i % 2 === 0 ? -1 : 1;
      const up = pair === 1 ? 340 : 165;
      const dx = span * (1.13 - 0.21 * pair) + 53;
      const y = -32 - u * (up + pair * 80) + u * u * 153;
      skull.position.set(side * (54 + u * dx), y);
      skull.rotation =
        side * (-0.84 + Math.atan2(-up - pair * 80 + 306 * u, dx));
      const size =
        (62 + 41 * Math.sin(Math.PI * u) - pair * 11) / skull.texture.height;
      skull.scale.set(side * size, size);
      skull.alpha = 1 - ease.inQuad((u - 0.7) / 0.3);
    }
  }

  /** Seconds after touchdown. Truncate behind the HUD on the shortest layouts. */
  pose(t: number, span: number, sky: number) {
    this.view.visible = t >= 0 && t < 1.76;
    if (!this.view.visible) return;
    const peak = Math.min(470, sky * 0.95);
    const lift = ease.outCubic(t / 0.53);
    const top = peak * lift;
    const expand = ease.outQuad((t + 0.038) / 0.34);
    this.column.setSize((peak * 1.32 + 31 * t) * expand, top + 19);
    this.column.rotation = 0.035 * Math.sin(t * 10);
    this.column.alpha = 1 - ease.smoothstep((t - 0.74) / 0.68);
    this.left.pose(t, span);
    this.right.pose(t, span);
    this.sparks(t, span);
    const surge = ease.outQuad(t / 0.61);
    this.collar.position.set(0, -top * (0.35 + 0.15 * surge));
    this.collar.setSize(100 + 440 * surge, 61 + 92 * surge);
    this.collar.rotation = 0.08 * Math.sin(15 * t);
    this.collar.alpha = 1 - ease.inQuad(t / 0.7);
    this.laugh(t, peak);
  }

  private laugh(t: number, peak: number) {
    const face = this.face;
    face.visible = t > 0.135;
    if (!face.visible) return;
    const enter = ease.outBack((t - 0.135) / 0.36);
    const drift = ease.inQuad((t - 0.92) / 0.89);
    const jaw = 0.51 * Math.sin(16 * t) + 0.38 * Math.cos(39 * t);
    const size = enter * Math.min(265, peak * 0.55) * (1 + 0.34 * drift);
    billow(face, t, size, jaw);
    face.position.set(
      12 * Math.sin(t * 8),
      -(0.18 + 0.52 * enter + 0.45 * drift) * peak + 8 * jaw,
    );
    face.rotation = 0.13 * Math.sin(11 * t);
    face.alpha = 1 - ease.smoothstep((t - 1.09) / 0.67);
  }
}
