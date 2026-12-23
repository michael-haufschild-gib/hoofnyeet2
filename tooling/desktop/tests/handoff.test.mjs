import assert from 'node:assert/strict';
import {
  existsSync,
  linkSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';
import test from 'node:test';
import { digest, pretty } from '../../portable/identity.mjs';
import { desktopHandoff } from '../handoff.mjs';
import { rehearsal } from './fixture.mjs';
import { windowsFixture } from './windows-fixture.mjs';
import { NtExecutable, NtExecutableResource, Resource } from 'resedit';

const windows = { target: 'win32-x64' };
const owner = {
  version: '1.12.2',
  build: '86',
  company: 'Unit Test',
  copyright: 'Fixture only',
};
const receipt = (path) => JSON.parse(readFileSync(path, 'utf8'));

async function ready(t) {
  const fixture = rehearsal(t, windows.target, await windowsFixture());
  const path = join(fixture.root, 'identity.json');
  writeFileSync(path, pretty(owner));
  await fixture.run('build');
  const stock = await fixture.run('audit');
  const dir = join(fixture.root, 'offline-win32-x64');
  const runtime = join(dir, 'runtime');
  const run = (action = 'handoff') =>
    desktopHandoff(windows, stock, path, action);
  return { fixture, stock, path, dir, runtime, run };
}

void test('Windows handoff preserves the audited parent and pairs the renamed helper with the installed executable', async (t) => {
  const { fixture, stock, dir, runtime, run } = await ready(t);
  const created = await run();
  const file = join(dir, 'handoff.json');
  const proof = receipt(file);
  assert.equal(
    proof.parent,
    digest(readFileSync(join(fixture.packaged, 'receipt.json'))),
  );
  assert.equal(created.digest, digest(readFileSync(file)));
  assert.equal(proof.stage, 'pre-sign');
  assert.equal(proof.resources.version, '1.12.2.86');
  assert.equal(proof.resources.CompanyName, owner.company);
  assert.equal(
    proof.resources.iconSha256,
    digest(readFileSync(join(fixture.app, 'buttercup.ico'))),
  );
  assert.equal(proof.resources.OriginalFilename, 'HoofAndYeet.exe');
  const player = receipt(join(runtime, 'resources/app/package.json'));
  assert.equal(player.version, owner.version);
  assert.equal(player.engines.electron, '45.8.2');
  assert.equal(receipt(join(fixture.app, 'package.json')).version, '0.0.0');
  assert.equal(proof.transfer.depots.length, 0);
  for (const suffix of ['.exe', '_wer.dll']) {
    const name = 'HoofAndYeet' + suffix;
    const original = readFileSync(join(fixture.runtime, 'electron' + suffix));
    const written = readFileSync(join(runtime, name));
    if (suffix === '.exe') {
      assert.equal(digest(original), proof.resources.stockSha256);
      assert.notEqual(digest(written), digest(original));
      const { entries } = NtExecutableResource.from(NtExecutable.from(written));
      const [version] = Resource.VersionInfo.fromEntries(entries);
      assert.equal(
        version.getStringValues({ lang: 1033, codepage: 1200 }).FileVersion,
        proof.resources.version,
      );
    } else assert.deepEqual(written, original);
    assert.equal(existsSync(join(runtime, 'electron' + suffix)), false);
    assert.deepEqual(
      proof.transfer.runtime.find((item) => item.name === name),
      { name, size: written.length, sha256: digest(written) },
    );
  }
  assert.deepEqual(await run('check-handoff'), created);
  assert.equal((await fixture.run('audit')).parent, stock.parent);
  await assert.rejects(run(), /already exists/);
  writeFileSync(join(runtime, 'HoofAndYeet_wer.dll'), 'unrelated binary');
  await assert.rejects(run('check-handoff'), /Handoff contents changed/);
});

void test('The handoff rejects stale parent bytes and a different release identity even if the executable is intact', async (t) => {
  const { fixture, path, run } = await ready(t);
  await run();
  writeFileSync(path, pretty({ ...owner, build: '87' }));
  await assert.rejects(run('check-handoff'), /Identity or parent changed/);
  writeFileSync(join(fixture.runtime, 'electron.exe'), 'old');
  await assert.rejects(fixture.run('audit'), /Modified desktop/);
});

void test('Windows handoff rejects ambiguous or missing crash helpers and never overwrites an occupied directory', async (t) => {
  const { dir, run, stock } = await ready(t);
  const collision = 'HOOFANDYEET_wer.DLL';
  stock.runtime.set(collision, stock.runtime.get('electron_wer.dll'));
  await assert.rejects(run(), /Ambiguous launcher/);
  stock.runtime.delete(collision);
  stock.runtime.delete('electron_wer.dll');
  await assert.rejects(run(), /Missing electron_wer/);
  assert.equal(existsSync(dir), false);
  mkdirSync(dir);
  writeFileSync(join(dir, 'mine'), 'untouched');
  await assert.rejects(run(), /already exists/);
  assert.equal(readFileSync(join(dir, 'mine'), 'utf8'), 'untouched');
});

void test('Private identity rejects extra fields, placeholders, out-of-range PE versions and unsafe destinations', async (t) => {
  const { fixture, dir, path, stock, run } = await ready(t);
  for (const patch of [
    { command: 'open' },
    { company: 'bad\nfield' },
    { copyright: ' ' },
    { version: '0.0.0' },
    { version: '1.2.65536' },
    { build: '0' },
    { build: 1 },
  ]) {
    writeFileSync(path, pretty({ ...owner, ...patch }));
    await assert.rejects(run(), /identity|rights holder|version|build/i);
  }
  const mac = { target: 'darwin-universal' };
  const input = {
    version: '1.2.3',
    build: '1',
    bundleId: 'com.github.Electron',
  };
  for (const patch of [
    {},
    { bundleId: 'com/example' },
    { bundleId: 'org.fixture.game', build: '1.2.3.4' },
  ]) {
    writeFileSync(path, pretty({ ...input, ...patch }));
    await assert.rejects(desktopHandoff(mac, stock, path, 'handoff'), /bundle/);
  }
  await assert.rejects(
    desktopHandoff(windows, stock, 'here.json', 'handoff'),
    /private identity/,
  );
  await assert.rejects(
    desktopHandoff({ target: 'darwin-x64' }, stock, path, 'handoff'),
    /store architecture/,
  );
  linkSync(path, join(fixture.root, 'copy'));
  await assert.rejects(run(), /Unsafe identity/);
  assert.equal(existsSync(dir), false);
});

void test('Steam identity uses the existing player version and preserves separate depot bytes and upload paths', async (t) => {
  const { fixture, path, stock } = await ready(t);
  const req = { ...windows, steam: true };
  await assert.rejects(
    desktopHandoff(req, stock, path, 'handoff'),
    /Steam version/,
  );
  const member = 'resources/app/package.json';
  const bytes = Buffer.from(
    pretty({
      ...receipt(join(fixture.app, 'package.json')),
      version: owner.version,
      steam: { packs: [] },
    }),
  );
  const node = { kind: 'file', mode: 0o644, chunks: () => [bytes] };
  stock.runtime.set(member, node);
  stock.depots.set('123', { kind: 'dir', mode: 0o755 });
  stock.depots.set('123/payload', {
    ...node,
    chunks: () => [Buffer.from('level')],
  });
  const dir = join(fixture.root, 'steam-win32-x64');
  await desktopHandoff(req, stock, path, 'handoff');
  assert.deepEqual(readFileSync(join(dir, 'runtime', member)), bytes);
  assert.equal(readFileSync(join(dir, 'depots/123/payload'), 'utf8'), 'level');
  const proof = receipt(join(dir, 'handoff.json'));
  assert.deepEqual(proof.transfer.depots, [
    { name: '123/payload', size: 5, sha256: digest('level') },
  ]);
  writeFileSync(join(dir, 'depots/123/payload'), 'changed');
  await assert.rejects(
    desktopHandoff(req, stock, path, 'check-handoff'),
    /contents changed/,
  );
});

void test('A failed handoff retires its own unfinished transfer and preserves a neighbouring folder and linked destination', async (t) => {
  const { fixture, dir, run, stock } = await ready(t);
  const before = readdirSync(fixture.root).sort();
  stock.runtime.set('resources.pak', {
    kind: 'file',
    mode: 0o644,
    chunks() {
      throw new Error('interrupted');
    },
  });
  await assert.rejects(run(), /interrupted/);
  assert.deepEqual(readdirSync(fixture.root).sort(), before);
  symlinkSync(fixture.packaged, dir, 'dir');
  await assert.rejects(run(), /Unsafe distribution directory/);
  assert.equal((await fixture.run('audit')).parent, stock.parent);
});

void test('A destination claimed during transfer survives the final ownership check and the staging folder is removed', async (t) => {
  const { fixture, dir, run, stock } = await ready(t);
  const expected = [...readdirSync(fixture.root), basename(dir)].sort();
  stock.runtime.set('resources.pak', {
    kind: 'file',
    mode: 0o644,
    chunks() {
      mkdirSync(dir);
      writeFileSync(join(dir, 'mine'), 'untouched');
      return [Buffer.from('private player')];
    },
  });
  await assert.rejects(run(), /Handoff became occupied/);
  assert.deepEqual(readdirSync(fixture.root).sort(), expected);
  assert.deepEqual(readdirSync(dir), ['mine']);
  assert.equal(readFileSync(join(dir, 'mine'), 'utf8'), 'untouched');
});

void test('Windows refuses an inconsistent installed icon or obsolete text launcher without leaving a pre-sign directory', async (t) => {
  const { stock, run, dir } = await ready(t);
  const icon = 'resources/app/buttercup.ico';
  const approved = stock.runtime.get(icon);
  stock.runtime.set(icon, {
    ...approved,
    chunks: () => [Buffer.from('fixture launcher')],
  });
  await assert.rejects(run(), /installed icon disagree/);
  stock.runtime.set(icon, approved);
  const exe = 'electron.exe';
  stock.runtime.set(exe, {
    ...stock.runtime.get(exe),
    chunks: () => [Buffer.from('miniature stock binary')],
  });
  await assert.rejects(run(), /binary format|bounds|DataView/i);
  assert.equal(existsSync(dir), false);
});
