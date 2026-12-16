import { readFileSync } from 'node:fs';
import { test } from '@playwright/test';
import type { PoseTrace } from '../../app/fury/fury-arena';
import { writeGenerated } from '../support/golden';
import { drift, expect, prepare, startRun } from './fury-fixtures';

/**
 * The pony's procedural pose, pinned for the rig that replaces it (W2-D,
 * W12-A): part transforms at rest and along two kick curves at a fixed dt.
 * FURY_RECORD=pose re-records the fixture from chromium; every engine must
 * then agree with it to 1e-6.
 */

const TRACE = 'tests/fixtures/pony-pose-trace.json';

test('the pony poses at rest and along both kick curves within a millionth of the recorded trace', async ({
  page,
  context,
}, info) => {
  await prepare(context, {
    save: { tutorialDone: true },
    boot: { hold: true },
  });
  await page.goto('/');
  await startRun(page);
  const trace: PoseTrace | undefined = await page.evaluate(() =>
    window.__fury?.poseTrace(),
  );
  if (process.env.FURY_RECORD === 'pose' && info.project.name === 'chromium')
    await writeGenerated(TRACE, trace);
  const recorded: unknown = JSON.parse(readFileSync(TRACE, 'utf8'));
  expect(trace?.frames.length).toBe(90);
  expect(drift(trace, recorded, 1e-6)).toEqual([]);
});
