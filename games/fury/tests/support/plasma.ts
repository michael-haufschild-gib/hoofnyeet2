import type { Litter } from '../../src/view/arena/litter';
import type { Side } from '../../src/sim/types/types';

/** Read the actual endpoint of a rendered bolt, discarding the extra radius for its corona. */
export function plasmaTerminal(ray: Litter['view'], end: Side) {
  const r = (ray.scale.x - ray.scale.y) * 0.5;
  const point = {
    x: ray.x + end * r * Math.cos(ray.rotation),
    y: ray.y + end * r * Math.sin(ray.rotation),
  };
  return ray.parent?.toGlobal(point);
}
