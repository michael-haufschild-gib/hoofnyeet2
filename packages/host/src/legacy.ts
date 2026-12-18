/**
 * The legacy adapter of design §3.3: until a view moves its memory into
 * Presenter.tick, it runs as before, updated once a frame by the time the
 * frame stepped.
 */

import type { DeepReadonly } from '@kiln/core';
import type { FrameInfo, GameTypes, Presenter } from './game.ts';

/** The longest step, in seconds, one legacy update takes, as views took it before. */
export const LEGACY_MAX_DT = 0.05;

/** A view updated by elapsed time: the shape views had before presenters. */
export interface LegacyView<S> {
  update(s: S, dt: number, f: FrameInfo): void;
  dispose(): void;
}

/**
 * `view` as a presenter named `name`: each frame it updates once, with
 * dt = min(LEGACY_MAX_DT, ticks stepped since the last frame / hz), so its
 * pixels still depend on the display rate.
 */
export function legacyPresenter<G extends GameTypes>(
  name: string,
  view: LegacyView<DeepReadonly<G['state']>>,
): Presenter<G> {
  let stepped = 0;
  return {
    name,
    tick: () => {
      stepped += 1;
    },
    frame: (s, f) => {
      const dt = Math.min(LEGACY_MAX_DT, stepped / f.hz);
      stepped = 0;
      view.update(s, dt, f);
    },
    dispose: () => view.dispose(),
  };
}
