import { expect, test } from '@playwright/test';
import { fixture, openRender, pageErrors } from './page.ts';

for (const copy of ['bitmap', 'encoded'] as const) {
  test(`with ${copy} copies, a context lost in the middle of a frame stops drawing, restores on the same canvas within 3 s with 8 batch textures, and draws the same pixels`, async ({
    page,
  }) => {
    const errors = pageErrors(page);
    await openRender(page);
    const opened = await fixture(page, 'open', copy);
    expect(opened).toMatchObject({
      version: 2,
      batch: 8,
      closed: copy === 'encoded',
      canvases: 1,
    });
    const report = await fixture(page, 'loseMidFrame');
    expect(report).toMatchObject({
      events: ['lost', 'restored'],
      gated: { state: 'lost', drew: 0 },
      same: true,
      batch: 8,
      closed: copy === 'encoded',
      match: true,
    });
    expect(Reflect.get(Object(report), 'ms')).toBeLessThan(3000);
    expect(errors).toEqual([]);
  });

  test(`with ${copy} copies, a context lost in the middle of a load under a loader uploads again what came before once restored, then the rest`, async ({
    page,
  }) => {
    const errors = pageErrors(page);
    await openRender(page);
    await fixture(page, 'open', copy);
    expect(await fixture(page, 'loseMidLoad')).toMatchObject({
      events: ['lost', 'restored'],
      uploads: [
        [816, 628],
        [576, 384],
        [816, 628],
        [320, 320],
      ],
      resident: true,
    });
    expect(errors).toEqual([]);
  });
}

test('a restore whose owner throws recreates the renderer on a new canvas that is not lost, removes the old one and draws the same pixels', async ({
  page,
}) => {
  const errors = pageErrors(page);
  await openRender(page);
  await fixture(page, 'open', 'encoded');
  expect(await fixture(page, 'forcedThrow')).toEqual({
    events: ['lost', 'recreated'],
    replaced: true,
    oldAttached: false,
    newLost: false,
    canvases: 1,
    batch: 8,
    failure: 'brittle could not rebuild',
    match: true,
  });
  expect(errors).toEqual([]);
});

test('a page whose canvases refuse webgl2 gets unsupported from createRenderHost and keeps no canvas', async ({
  page,
}) => {
  await openRender(page);
  expect(await fixture(page, 'unsupported')).toEqual({
    result: 'unsupported',
    canvases: 0,
  });
});

test('twenty Agains of a run with a level of owners, targets and pooled sprites leave live() empty and the GPU textures where they started', async ({
  page,
}) => {
  const errors = pageErrors(page);
  await openRender(page);
  await fixture(page, 'open', 'bitmap');
  expect(await fixture(page, 'cycles', 20)).toEqual({
    live: [],
    baseline: [],
    run: [],
    level: [],
    textures: 0,
  });
  expect(errors).toEqual([]);
});

test("a filter fills Pixi's texture pool, fit() meters it on the gpu line, and resize() empties it", async ({
  page,
}) => {
  await openRender(page);
  await fixture(page, 'open', 'bitmap');
  const report = await fixture(page, 'poolResize');
  const filled = Reflect.get(Object(report), 'filled');
  const pool: unknown = Reflect.get(Object(filled), 'pool');
  expect(pool).toBeGreaterThan(0);
  expect(report).toMatchObject({ emptied: 0, resolution: 1 });
  expect(Reflect.get(Object(filled), 'metered')).toBe(
    Number(pool) + 576 * 384 * 4,
  );
  expect(Reflect.get(Object(report), 'metered')).toBe(576 * 384 * 4);
});
