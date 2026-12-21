import { signal, type ThermalState } from '../../../../core/src/index.ts';
import { webPlatform } from '../../../../platform/src/index.ts';
import { metronome, type FixtureMount } from '../../../../testkit/src/index.ts';
import { prepareHost } from '../../../src/index.ts';

/** A local player owns its shader bindings. Leave the import pending across a menu selection. */
const mount: FixtureMount = (root) => {
  let attempts = 0;
  let finish: (allowed: boolean) => void = () => {};
  const thermal = signal<ThermalState>('unknown');
  const owner = prepareHost(
    root,
    { ...webPlatform(root), thermal },
    {
      debug: true,
      catalog: metronome.catalog,
      prepareRenderer() {
        attempts++;
        return new Promise<void>((resolve, reject) => {
          finish = (allowed) => {
            if (allowed) resolve();
            else reject(new Error('Bindings unavailable'));
          };
        });
      },
    },
  );
  let opening: Promise<string> | undefined;
  const status = () => ({
    attempts,
    waiting: owner.current.get() === null,
    canvases: root.querySelectorAll('canvas').length,
  });
  return {
    status,
    hot() {
      thermal.set('serious');
    },
    critical() {
      const host = owner.current.get();
      if (!host || host === 'unsupported' || host instanceof Error)
        throw new Error('Expected a live renderer');
      thermal.set('critical');
      const before = host.render.quality.get();
      const width = host.render.canvas.width;
      const after = host.render.govern(0, false, 60);
      return [
        before,
        width,
        after,
        host.render.canvas.width,
        host.render.renderer.screen.width,
      ];
    },
    start() {
      const preview = owner.activate();
      const match = owner.activate();
      opening = match.then(
        (active) => (active === 'unsupported' ? active : active.render.state),
        (reason: unknown) =>
          reason instanceof Error ? reason.message : 'failed',
      );
      return preview === match;
    },
    async settle(allowed: boolean) {
      finish(allowed);
      const answer = await opening;
      return { answer, ...status() };
    },
    close() {
      owner.dispose();
      return root.querySelectorAll('canvas').length;
    },
  };
};

export default mount;
