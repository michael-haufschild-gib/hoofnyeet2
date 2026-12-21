import type { RenderHost } from '../../../../../packages/render/src/index';
import { mutatorsAt } from '../../sim/gear/mutators';
import { SUPERS } from '../../sim/types/auto';
import type { FuryState } from '../../sim/types/types';
import { RUPTURE } from '../shaders/rupture';
import { flameGeometry, flameMesh } from './flame-mesh';
import { Plasma } from './plasma';
import { ArenaQuad } from './quad';
import { Singularity } from './singularity';

const VORTEX = SUPERS.findIndex((weapon) => weapon.id === 'vortex');
const LASER = SUPERS.findIndex((weapon) => weapon.id === 'laser');
const NUKE = SUPERS.findIndex((weapon) => weapon.id === 'nuke');

// Combat torches borrow shared geometry. The loader has its own single wick for recovery.
class Wick extends ArenaQuad {
  readonly view = flameMesh(flameGeometry(), 0);

  override dispose() {
    this.view.shader?.destroy();
    this.view.geometry.destroy(true);
    super.dispose();
  }
}

function volatile(s: FuryState, stop: number) {
  const mutators = stop === s.stop ? s.muts : mutatorsAt(s.seed, stop);
  return mutators.includes('volatile');
}

/** Only arm effects the next fight can use. The run scope warms them again after context loss. */
export class WeaponPrograms {
  private through = -1;
  private beam = false;
  private wick = false;

  arrive(render: RenderHost, s: FuryState, stop: number) {
    if (stop <= this.through) return;
    const scope = render.scope('run');
    const renderer = render.renderer;
    if (this.through < VORTEX && stop >= VORTEX)
      scope.own(new Singularity()).prepare(renderer);
    if (!this.beam && (stop >= LASER || s.perks.includes('coil'))) {
      scope.own(new Plasma()).prepare(renderer);
      this.beam = true;
    }
    if (!this.wick && volatile(s, stop)) {
      scope.own(new Wick()).prepare(renderer);
      this.wick = true;
    }
    if (this.through < NUKE && stop >= NUKE)
      void render.passes.use(RUPTURE, scope).prepare?.(renderer);
    this.through = stop;
  }
}
