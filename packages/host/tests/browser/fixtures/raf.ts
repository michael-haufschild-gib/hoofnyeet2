import type { FixtureMount } from '../../../../testkit/src/index.ts';
import { metronomeOnPage } from '../page-host.ts';

/**
 * The real host in the page (webPlatform, the WebGL2 render host, Web
 * Audio) playing the metronome, with every requestAnimationFrame callback
 * counted by the frame stamp it ran at. wait(n) waits n frames through the
 * unwrapped rAF, so its own frames are not counted.
 */
const mount: FixtureMount = async (root) => {
  const native = window.requestAnimationFrame.bind(window);
  const stamps: number[] = [];
  window.requestAnimationFrame = (fn) =>
    native((stamp) => {
      stamps.push(stamp);
      fn(stamp);
    });
  const { run } = await metronomeOnPage(root);
  return {
    status: () => run.status.get(),
    counted: () => ({ callbacks: stamps.length, frames: new Set(stamps).size }),
    wait: (frames: number) =>
      new Promise<number>((resolve) => {
        let left = frames;
        const next = () => {
          left -= 1;
          if (left <= 0) resolve(stamps.length);
          else native(next);
        };
        native(next);
      }),
    kiln: () => window.__kiln?.hash() ?? null,
  };
};

export default mount;
