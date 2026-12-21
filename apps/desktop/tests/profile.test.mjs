import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mkdtemp,
  mkdir,
  readFile,
  writeFile,
  rm,
  readdir,
  symlink,
} from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { offlineDirectory } from '../main/profile.mjs';

async function device(t) {
  const dir = await mkdtemp(join(tmpdir(), 'fury-device-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const home = join(dir, 'Hoof and Yeet');
  const lab = join(dir, 'trial');
  const paths = { appData: dir, userData: home };
  const app = {
    commandLine: {
      hasSwitch: (key) => key === 'user-data-dir' && app.trial !== undefined,
      getSwitchValue: () => app.trial,
    },
    getPath: (key) => paths[key],
    setPath: (key, path) => {
      paths[key] = path;
    },
    isPackaged: true,
  };
  return { dir, home, lab, app, paths };
}
void test('An installed game needs no switch and finds its own offline campaign on the second launch', async (t) => {
  const { app, paths, home, dir } = await device(t);
  const profile = offlineDirectory(app);
  assert.equal(profile, join(home, 'profiles', 'offline'));
  assert.equal(paths.userData, home);
  assert.equal(paths.sessionData, join(home, 'runtime'));
  const save = join(profile, 'progress.kv');
  await writeFile(save, 'first');
  assert.equal(offlineDirectory(app), profile);
  assert.equal(await readFile(save, 'utf8'), 'first');
  assert.deepEqual(await readdir(dir), ['Hoof and Yeet']);
});
void test('A developer launch requires an owned isolated directory, even when a campaign exists', async (t) => {
  const { app, home, lab, paths } = await device(t);
  const live = offlineDirectory(app);
  await writeFile(join(live, 'progress.kv'), 'live');
  app.isPackaged = false;
  assert.throws(() => offlineDirectory(app), /user-data-dir/);
  for (const trial of ['', 'relative', home, live, join(home, 'other')]) {
    app.trial = trial;
    assert.throws(() => offlineDirectory(app));
  }
  assert.deepEqual((await readdir(home)).sort(), ['profiles', 'runtime']);
  app.trial = lab;
  const rehearsal = offlineDirectory(app);
  assert.equal(rehearsal, join(lab, 'profiles', 'offline'));
  assert.equal(paths.userData, lab);
  assert.deepEqual(await readdir(rehearsal), []);
  await writeFile(join(rehearsal, 'progress.kv'), 'local');
  app.isPackaged = true;
  assert.equal(offlineDirectory(app), rehearsal);
  assert.equal(await readFile(join(live, 'progress.kv'), 'utf8'), 'live');
});
void test('The rehearsal rejects other data and links in its profile path before opening progress', async (t) => {
  const { app, home, lab, dir } = await device(t);
  await mkdir(lab);
  await writeFile(join(lab, 'foreign'), 'unrelated');
  app.trial = lab;
  assert.throws(() => offlineDirectory(app));
  assert.deepEqual(await readdir(lab), ['foreign']);
  app.trial = join(dir, 'new');
  await mkdir(app.trial);
  await symlink(lab, join(app.trial, 'profiles'), 'junction');
  assert.throws(() => offlineDirectory(app));
  await mkdir(home);
  await symlink(lab, join(home, 'profiles'), 'junction');
  delete app.trial;
  assert.throws(() => offlineDirectory(app));
  assert.deepEqual(await readdir(lab), ['foreign']);
});

void test('the stock executable enters an embedded game without a flag and still isolates an explicit test profile', async (t) => {
  const { dir, home, lab, app, paths } = await device(t);
  const resourcesPath = join(dir, 'runtime-resources');
  const embedded = join(resourcesPath, 'app');
  await mkdir(embedded, { recursive: true });
  app.isPackaged = false;
  app.getAppPath = () => embedded;
  const installed = offlineDirectory(app, { resourcesPath });
  assert.equal(installed, join(home, 'profiles', 'offline'));
  await writeFile(join(installed, 'progress.kv'), 'live');
  app.trial = lab;
  assert.equal(
    offlineDirectory(app, { resourcesPath }),
    join(lab, 'profiles', 'offline'),
  );
  assert.equal(paths.userData, lab);
  assert.equal(await readFile(join(installed, 'progress.kv'), 'utf8'), 'live');
});
void test('a launcher argument, neighboring package or linked resource cannot claim the installed offline profile', async (t) => {
  const { dir, home, app } = await device(t);
  const resourcesPath = join(dir, 'runtime-resources');
  await mkdir(resourcesPath);
  const embedded = join(resourcesPath, 'app');
  app.getAppPath = () => embedded;
  assert.throws(
    () => offlineDirectory(app, { resourcesPath, defaultApp: true }),
    /user-data-dir/,
  );
  app.isPackaged = false;
  app.getAppPath = () => join(resourcesPath, 'app-other');
  assert.throws(
    () => offlineDirectory(app, { resourcesPath }),
    /user-data-dir/,
  );
  app.getAppPath = () => embedded;
  await symlink(dir, embedded, 'junction');
  assert.throws(
    () => offlineDirectory(app, { resourcesPath }),
    /user-data-dir/,
  );
  await assert.rejects(readdir(home), { code: 'ENOENT' });
});
