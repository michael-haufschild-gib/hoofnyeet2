import { test } from '@playwright/test';
import type { RenderHost } from '../../../../../packages/render/src/index';
import { expect, prepare, startRun } from '../fury-fixtures';

test('the rolling sun’s flames cross the left rim without a straight cut in either colour', async ({
  page,
  context,
}) => {
  await prepare(context, {
    boot: { hold: true, seed: 11 },
    save: { tutorialDone: true, music: false, effects: false },
  });
  await page.goto('/');
  await startRun(page);
  const samples = await page.evaluate(() => {
    const devices = Object(Reflect.get(Object(window.__kiln?.run), 'd'));
    const host: RenderHost = Reflect.get(devices, 'render');
    const target = host.stage.getChildByLabel('solar-disc', true);
    if (!target) throw new Error('The sky has no sun');
    const state: Float32Array = Reflect.get(target, 'shader').resources.solar
      .uniforms.uSun;
    // Only the central pair crosses from -π to +π. Sample the fire
    // between the edge of the mesh and the face in each adjacent row.
    function delta(pixels: Uint8ClampedArray, y: number) {
      const stride = 256 * 4;
      let sum = 0;
      for (let x = 2 * 4; x < 61 * 4; x++) {
        const j = y * stride + x;
        sum += Math.abs((pixels[j] ?? 0) - (pixels[j - stride] ?? 0));
      }
      return sum;
    }
    const prior = state.slice();
    try {
      return [0, 1].map((cold) => {
        let seam = 0;
        let nearby = 0;
        for (let i = 0; i < 8; i++) {
          state.set([i * 0.71, cold, cold]);
          const { pixels, width, height } = host.renderer.extract.pixels({
            target,
            resolution: 256,
          });
          if (width !== 256 || height !== 256)
            throw new Error('Expected a unit solar mesh at 256 pixels');
          seam += delta(pixels, 128);
          nearby += (delta(pixels, 127) + delta(pixels, 129)) / 2;
        }
        return { seam, nearby };
      });
    } finally {
      state.set(prior);
    }
  });
  for (const { seam, nearby } of samples) {
    expect(nearby).toBeGreaterThan(0);
    expect(seam).toBeGreaterThan(0);
    expect(seam).toBeLessThan(nearby * 2);
  }
});
