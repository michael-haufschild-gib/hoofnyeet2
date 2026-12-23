import assert from 'node:assert/strict';
import test from 'node:test';
import { digest } from '../../portable/identity.mjs';
import { localEvidence } from '../release/evidence.mjs';
import { reviewSourceList } from '../release/studio.mjs';
import { reviewWorkspace as workspace } from './release-stage.mjs';
void test('a retained Studio art input with changed bytes fails even if the same rules were staged', async (t) => {
  const { root, put } = workspace(t);
  const name = 'games/fury/src/view/art.ts';
  const context = { root, tracked: new Set([name]) };
  const source = (path) =>
    localEvidence(() =>
      reviewSourceList(context, [{ name: path, digest: digest('old') }]),
    );
  put(name, 'old');
  assert.deepEqual(await source(name), { status: 'observed' });
  put(name, 'new');
  assert.deepEqual(await source(name), { status: 'stale-studio-sources' });
  assert.deepEqual(await source('../foreign'), {
    status: 'stale-studio-sources',
  });
});

void test('a retained Studio place misses a newly introduced input even when its recorded bytes are intact', async (t) => {
  const { root, put } = workspace(t);
  const dir = 'apps/roblox/';
  const names = ['src/Cast.luau', 'src/Fire.luau'];
  const tracked = new Set(names.map((name) => dir + name));
  for (const path of tracked) put(path, 'unchanged');
  const rows = names.map((name) => ({ name, digest: digest('unchanged') }));
  const check = (list) =>
    localEvidence(() => reviewSourceList({ root, tracked }, list, dir, names));
  assert.deepEqual(await check(rows), { status: 'observed' });
  assert.deepEqual(await check(rows.slice(0, 1)), {
    status: 'stale-studio-sources',
  });
});
