import { webPlatform } from '../../../platform/src/index.ts';
import { metronome, MetronomeProbe } from '../../../testkit/src/index.ts';
import { createHost } from '../../src/index.ts';
import type { MetronomeTypes } from '../support/rig.ts';

/** The level the browser fixtures play: seed 7, level 1. */
export const PAGE_LEVEL = { seed: 7, level: 1 };

/**
 * The real host in `root` (in the page or not yet), sized 640 × 360: createHost over
 * webPlatform(root), the WebGL2 render host and Web Audio, playing
 * PAGE_LEVEL of the metronome with one MetronomeProbe as its scene.
 */
export async function metronomeOnPage(root: HTMLElement) {
  root.style.width = '640px';
  root.style.height = '360px';
  const host = await createHost(root, webPlatform(root), {
    debug: true,
    catalog: metronome.catalog,
  });
  if (host === 'unsupported') throw new Error('this browser has no WebGL2');
  const run = host.start<MetronomeTypes>(
    { ...metronome, scene: () => [new MetronomeProbe('probe')] },
    PAGE_LEVEL,
  );
  return { host, run };
}
