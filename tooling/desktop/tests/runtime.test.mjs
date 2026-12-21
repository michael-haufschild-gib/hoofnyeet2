import assert from 'node:assert/strict';
import {
  chmodSync,
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  renameSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { digest } from '../../portable/identity.mjs';
import { runtimeRequest } from '../cli.mjs';
import { stageRuntime } from '../stage.mjs';
import { rehearsal, testArchive } from './fixture.mjs';

void test('the runtime CLI accepts exactly one pinned private development target and no alternate output', (t) => {
  const { zip } = rehearsal(t);
  const windows = ['build', '--target', 'win32-x64'];
  const mac = ['audit', '--target', 'darwin-arm64'];
  const intel = ['clean', '--target', 'darwin-x64'];
  assert.equal(
    runtimeRequest(windows, zip).sha256,
    '995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3',
  );
  assert.equal(
    runtimeRequest(mac, zip).sha256,
    '4b70082b29acbb746d1a0d4f20290ca7f988f2c07a29a2082b2b3b88bac79b1e',
  );
  assert.equal(
    runtimeRequest(intel).sha256,
    '5f24b6b10fdc4c40ca1ff4927cc4f7f29a3743f63230a4970d10c282f5b8ab2f',
  );
  for (const args of [
    [],
    ['publish', ...mac.slice(1)],
    [...windows, '--out', '/tmp'],
    ['audit', '--target', 'darwin-arm64/..'],
    ['clean', '--target', 'constructor'],
    ['build', '--target', 'linux-x64'],
    ['build', 'win32-x64'],
  ])
    assert.throws(() => runtimeRequest(args, zip), /target/);
  assert.throws(() => runtimeRequest(windows), /FURY_ELECTRON_ZIP/);
  assert.throws(() => runtimeRequest(mac, 'input.zip'), /absolute/);
});

void test('an incorrect vendor digest fails before the player audit or any staging writes', async (t) => {
  const { out, zip, base } = rehearsal(t);
  const request = runtimeRequest(['build', '--target', 'darwin-arm64'], zip);
  await assert.rejects(
    stageRuntime(out, request, () => assert.fail('audit started')),
    /SHA-256/,
  );
  assert.equal(existsSync(base), false);
});

void test('Windows x64 and both Mac layouts preserve the exact player and licences without the sample app', async (t) => {
  for (const target of ['win32-x64', 'darwin-arm64', 'darwin-x64']) {
    const {
      run,
      proof,
      packaged,
      runtime,
      launcher,
      app,
      resources,
      source,
      framework,
      root,
      base,
      zip,
    } = rehearsal(t, target);
    let audits = 0;
    const verify = () => {
      audits++;
      proof();
    };
    await run('build', verify);
    await run('audit', verify);
    assert.equal(audits, 2);
    assert.equal(
      readFileSync(join(runtime, launcher), 'utf8'),
      'miniature stock binary',
    );
    assert.equal(
      readFileSync(join(runtime, 'LICENSE'), 'utf8'),
      'Electron licence',
    );
    assert.equal(
      readFileSync(join(runtime, 'LICENSES.chromium.html'), 'utf8'),
      'Chromium licences',
    );
    assert.equal(
      existsSync(join(runtime, resources, 'default_app.asar')),
      false,
    );
    assert.equal(existsSync(join(runtime, resources, 'app.asar')), false);
    for (const [file, bytes] of source)
      assert.deepEqual(readFileSync(join(runtime, resources, file)), bytes);
    assert.equal(statSync(join(app, 'player/index.html')).nlink, 1);
    if (target !== 'win32-x64') {
      assert.equal(statSync(join(runtime, launcher)).mode & 0o777, 0o755);
      assert.equal(
        readlinkSync(join(runtime, framework, 'Versions/Current')),
        'A',
      );
      assert.equal(
        readFileSync(join(runtime, framework, 'Electron Framework'), 'utf8'),
        'code',
      );
      assert.deepEqual(readdirSync(join(runtime, resources, 'en.lproj')), []);
    }
    const receipt = readFileSync(join(packaged, 'receipt.json'), 'utf8');
    assert.equal(receipt.includes(root), false);
    assert.equal(JSON.parse(receipt).target, target);
    assert.match(receipt, /private development/i);
    await assert.rejects(run('build'), /clean/);
    unlinkSync(zip);
    mkdirSync(join(base, 'other-target'));
    await run('clean', () => assert.fail('clean must not need a player build'));
    assert.deepEqual(readdirSync(base), ['other-target']);
    proof();
  }
});

void test('a changed player or an unsuccessful independent reproduction cannot yield a package', async (t) => {
  const { out, base, run, proof } = rehearsal(t);
  await assert.rejects(
    run('build', () => {
      throw new Error('stale generation');
    }),
    /stale generation/,
  );
  await assert.rejects(
    run('build', () => {
      proof();
      writeFileSync(
        join(out, 'desktop/app/index.mjs'),
        'replaced during audit',
      );
    }),
    /changed|stale/,
  );
  assert.equal(existsSync(base), false);
});

void test('audit and clean refuse changed game or runtime files, links, modes, directories and receipts', async (t) => {
  for (const change of [
    ({ app }) => writeFileSync(join(app, 'player/art/rig.webp'), 'different'),
    ({ runtime }) =>
      writeFileSync(join(runtime, 'LICENSE'), 'not the original'),
    ({ runtime, launcher }) => chmodSync(join(runtime, launcher), 0o644),
    ({ runtime, resources }) =>
      writeFileSync(join(runtime, resources, 'default_app.asar'), 'sample'),
    ({ runtime, framework }) => {
      const link = join(runtime, framework, 'Versions/Current');
      unlinkSync(link);
      symlinkSync('missing', link);
    },
    ({ root, runtime }) => symlinkSync(root, join(runtime, 'extra')),
    ({ runtime, root }) =>
      linkSync(join(runtime, 'LICENSE'), join(root, 'licence')),
    ({ runtime }) => mkdirSync(join(runtime, 'empty')),
    ({ packaged }) => writeFileSync(join(packaged, 'receipt.json'), '{}'),
    ({ packaged }) => writeFileSync(join(packaged, 'local-save'), 'user data'),
  ]) {
    const candidate = rehearsal(t);
    await candidate.run('build');
    change(candidate);
    const before = readdirSync(candidate.packaged);
    await assert.rejects(candidate.run('audit'));
    await assert.rejects(candidate.run('clean'));
    assert.deepEqual(readdirSync(candidate.packaged), before);
  }
});

void test('foreign, linked and concurrently staged output folders are never replaced or cleaned', async (t) => {
  const { root, run, base, packaged } = rehearsal(t);
  mkdirSync(packaged, { recursive: true });
  writeFileSync(join(packaged, 'note'), 'mine');
  await assert.rejects(run('clean'));
  await assert.rejects(run('build'));
  assert.equal(readFileSync(join(packaged, 'note'), 'utf8'), 'mine');
  renameSync(base, join(root, 'elsewhere'));
  symlinkSync(join(root, 'elsewhere'), base, 'junction');
  await assert.rejects(run('build'));
  await assert.rejects(run('clean'));
  unlinkSync(base);
  mkdirSync(base);
  mkdirSync(join(base, '.darwin-arm64-stage'));
  await assert.rejects(run('build'));
  assert.deepEqual(readdirSync(base), ['.darwin-arm64-stage']);
});

void test('unsafe ZIP layouts fail even when the miniature archive matches its fixture digest', async (t) => {
  const { stock, zip, packaged, run, proof, resources, framework } =
    rehearsal(t);
  for (const entries of [
    [...stock, ['../escape', 'no']],
    [...stock, ['nested/../escape', 'no']],
    [...stock, ['LINK', '../outside', 0o120777]],
    [...stock, [framework + 'wrong', '../outside', 0o120755]],
    [...stock, ['license', 'collision']],
    [...stock, ['LICENSE', 'duplicate']],
    [...stock, [resources + '/app/other', 'no']],
    [...stock, [resources + '/app.asar', 'no']],
    stock.filter(([name]) => name !== 'LICENSE'),
    stock.filter(([name]) => !name.endsWith('default_app.asar')),
  ]) {
    const bytes = testArchive(entries);
    writeFileSync(zip, bytes);
    await assert.rejects(run('build', proof, digest(bytes)));
    assert.equal(existsSync(packaged), false);
  }
});

void test('runtime staging rejects a destination redirected while the independent player audit runs', async (t) => {
  const { root, base, run, proof } = rehearsal(t);
  const outside = join(root, 'elsewhere');
  mkdirSync(base);
  await assert.rejects(
    run('build', () => {
      proof();
      renameSync(base, outside);
      symlinkSync(outside, base, 'junction');
    }),
    /directory/,
  );
  assert.deepEqual(readdirSync(outside), []);
});

void test('a multi-chunk framework survives a ZIP path change and a failed CRC leaves no partial distribution', async (t) => {
  const { stock, framework, zip, base, runtime, run, proof } = rehearsal(t);
  const bytes = Buffer.alloc(530000, 0x8a);
  const name = framework + 'Versions/A/Resources/resources.pak';
  const valid = testArchive([...stock, [name, bytes]]);
  const damaged = Buffer.from(valid);
  const first = damaged.readUInt32LE(damaged.length - 6);
  damaged[first + 16] ^= 1;
  writeFileSync(zip, damaged);
  await assert.rejects(run('build', proof, digest(damaged)), /CRC/);
  assert.deepEqual(readdirSync(base), []);
  writeFileSync(zip, valid);
  await run(
    'build',
    () => {
      proof();
      writeFileSync(zip, damaged);
    },
    digest(valid),
  );
  assert.deepEqual(readFileSync(join(runtime, name)), bytes);
  await assert.rejects(run('audit', proof, digest(valid)), /SHA-256/);
});
