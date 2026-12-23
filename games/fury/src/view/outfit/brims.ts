import { MeshSimple, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { HATS, MAX_HATS } from '../../sim/gear/rank';
import type { FuryArt } from '../art';

type Hat = (typeof HATS)[number]['id'] | 'crown';
type Opening = readonly [
  width: number,
  height: number,
  x: number,
  y: number,
  halfWidth: number,
  halfDepth: number,
  slope: number,
];

// Ellipses measured in the source paintings. The skull and the brain
// already have closed bases. Keep the same landmarks at every texture tier.
const OPENINGS: Partial<Record<Hat, Opening>> = {
  'sausage-crown': [384, 304, 196, 262, 149, 33, -17],
  'hat-parasite': [229, 256, 116, 236, 93, 9, -1],
  'hat-aquarium': [256, 249, 129, 229, 111, 6, -1],
  'hat-choir': [239, 256, 121, 238, 98, 8, -1],
  'hat-godhead': [256, 246, 128, 225, 90, 10, -1],
  crown: [309, 308, 130, 258, 101, 29, 22],
};

/** The hinge stays put through landing, swaying and detachment. */
export const HAT_PIVOT = 0.92;
const SPANS = 16;
const ROWS = 5;
const APPROACH = 20;

function strips() {
  const indices = [];
  for (let i = 0; i < SPANS + 2; i++) {
    for (let row = 0; row < ROWS - 1; row++) {
      const a = i * ROWS + row;
      const b = a + ROWS;
      indices.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  return new Uint32Array(indices);
}

const STRIPS = strips();

// Bring the rear edge of the opening forward until only a narrow ink line
// separates it from the front. Carry the outer piping down intact.
function tailor(texture: Texture, id: Hat, opening: Opening) {
  const [w, h, cx, cy, rx, ry, slope] = opening;
  const vertices = new Float32Array((SPANS + 3) * ROWS * 2);
  const uvs = new Float32Array(vertices.length);
  let k = 0;
  function knot(u: number, v: number, y = v) {
    uvs[k] = u / w;
    vertices[k++] = (u / w - 0.5) * texture.width;
    uvs[k] = v / h;
    vertices[k++] = (y / h - HAT_PIVOT) * texture.height;
  }
  for (let i = -1; i <= SPANS + 1; i++) {
    const t = 2 * ease.linear(i / SPANS) - 1;
    const x = i < 0 ? 0 : i > SPANS ? w : cx + t * rx;
    const mid = cy + t * slope;
    const depth = 1 + ry * (0.05 + 0.95 * Math.sqrt(1 - t * t));
    const lip = mid + (id === 'crown' ? 0.12 : 0.7) * ry * (1 - t * t);
    knot(x, 0);
    // Leave the faces, gems and braid above the band undisturbed.
    knot(x, id === 'sausage-crown' ? h * 0.56 : mid - depth - 8);
    knot(x, mid - depth, lip - 0.16 * depth);
    knot(x, mid + depth, lip + 0.06 * depth);
    knot(x, h, h + lip - mid - 0.94 * depth);
  }
  return { vertices, uvs };
}

/** A brim is open in flight. Only its final approach changes any vertices. */
export class FittedBrim extends MeshSimple {
  private readonly closed?: Float32Array;
  private gap = 0;

  constructor(texture: Texture, id: Hat, opening: Opening, landed: boolean) {
    const { vertices, uvs } = tailor(texture, id, opening);
    super({
      texture,
      uvs,
      vertices,
      indices: STRIPS,
    });
    this.autoUpdate = false;
    const { geometry } = this;
    this.once('destroyed', () => geometry.destroy(true));
    if (!landed) {
      this.closed = vertices.slice();
      this.approach(APPROACH);
    }
  }

  /** Close over the last twenty world pixels, before the squash and rebound. @hot */
  approach(fall: number) {
    const gap = ease.smoothstep(fall / APPROACH);
    if (!this.closed || this.gap === gap) return;
    this.gap = gap;
    const { vertices, closed, geometry } = this;
    const { uvs } = geometry;
    for (let i = 1; i < vertices.length; i += 2) {
      const rest = closed[i] ?? 0;
      const open = ((uvs[i] ?? 0) - HAT_PIVOT) * this.texture.height;
      vertices[i] = rest + gap * (open - rest);
    }
    geometry.getBuffer('aPosition').update();
  }
}

/** The trophy for one tier of the pile, with its hinge in local picture units. */
export function rankHat(art: FuryArt, index: number, landed: boolean) {
  const id =
    index === MAX_HATS - 1
      ? 'crown'
      : (HATS[index % HATS.length] ?? HATS[0]).id;
  const texture = art.get(
    id === 'crown'
      ? '/art/sprites/crown.webp'
      : '/art/costumes/' + id + '.webp',
  );
  const opening = OPENINGS[id];
  if (opening) return new FittedBrim(texture, id, opening, landed);
  const sprite = new Sprite(texture);
  sprite.anchor.set(0.5, HAT_PIVOT);
  return sprite;
}
