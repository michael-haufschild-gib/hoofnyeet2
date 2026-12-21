import assert from 'node:assert/strict';
import {
  existsSync,
  chmodSync,
  readFileSync,
  readdirSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { digest } from '../../portable/identity.mjs';
import { runtimeRequest } from '../cli.mjs';
import { stageRuntime } from '../stage.mjs';
import { checkUniversalSlices, universalMembers } from '../universal.mjs';
import { rehearsal, testArchive } from './fixture.mjs';

const target = 'darwin-universal';
const args = (action) => [action, '--target', target];
const mac = 'Electron.app/Contents/';
const frameworks = mac + 'Frameworks/';
const electron = frameworks + 'Electron Framework.framework/Versions/A/';
const snap = electron + 'Resources/v8_context_snapshot.';
const launcher = mac + 'MacOS/Electron';
const helpers = ['', ' (GPU)', ' (Plugin)', ' (Renderer)'].map((kind) => {
  const label = 'Electron Helper' + kind;
  return frameworks + label + '.app/Contents/MacOS/' + label;
});
const executables = [
  launcher,
  ...helpers,
  electron + 'Helpers/app_shim_loader',
  electron + 'Helpers/chrome_crashpad_handler',
  frameworks + 'Squirrel.framework/Versions/A/Resources/ShipIt',
];
const libraries = [
  electron + 'Electron Framework',
  electron + 'Libraries/libffmpeg.dylib',
  electron + 'Libraries/libvk_swiftshader.dylib',
  ...['Squirrel', 'Mantle', 'ReactiveObjC'].map(
    (name) => frameworks + name + '.framework/Versions/A/' + name,
  ),
];

function thin(cpu, name) {
  const app = executables.includes(name);
  const binary = Buffer.alloc(name === launcher ? 560000 : 128);
  binary.writeUInt32LE(0xfeedfacf);
  binary.writeUInt32LE(cpu === 'arm64' ? 0x100000c : 0x1000007, 4);
  binary.writeUInt32LE(cpu === 'arm64' ? 0 : app ? 0x80000003 : 3, 8);
  binary.writeUInt32LE(app ? 2 : 6, 12);
  binary.write(name.slice(-45), 32);
  binary[binary.length - 1] = cpu === 'arm64' ? 64 : 86;
  return binary;
}

function pair(t) {
  const game = rehearsal(t, target);
  const paths = { arm64: game.zip, x64: join(game.root, 'x64.zip') };
  const request = runtimeRequest(args('build'), undefined, paths);
  const standard = game.stock.filter(([, , mode]) => mode !== 0o100755);
  function write(cpu, edit = () => {}) {
    const snapshot = snap + (cpu === 'arm64' ? 'arm64' : 'x86_64') + '.bin';
    const rows = [
      ...standard,
      [snapshot, cpu],
      ...[...executables, ...libraries].map((name) => [
        name,
        thin(cpu, name),
        0o100755,
      ]),
    ];
    edit(rows);
    const bytes = testArchive(rows);
    writeFileSync(paths[cpu], bytes);
    request.sha256[cpu] = digest(bytes);
  }
  write('arm64');
  write('x64');
  function run(action, verify = game.proof) {
    return stageRuntime(game.out, { ...request, action }, verify);
  }
  return { ...game, write, run, paths, request };
}

void test('a universal Mac requires separate pinned absolute archive paths and cleans without them', (t) => {
  const { zip, root } = rehearsal(t);
  const paths = { arm64: zip, x64: join(root, 'intel.zip') };
  const build = runtimeRequest(args('build'), undefined, paths);
  assert.deepEqual(build.zip, paths);
  assert.deepEqual(build.sha256, {
    arm64: runtimeRequest(['clean', '--target', 'darwin-arm64']).sha256,
    x64: runtimeRequest(['clean', '--target', 'darwin-x64']).sha256,
  });
  assert.deepEqual(runtimeRequest(args('clean')).sha256, build.sha256);
  assert.throws(() => runtimeRequest(args('build'), zip), /ARM64_ZIP/);
  assert.throws(
    () => runtimeRequest(args('audit'), zip, { ...paths, x64: 'intel' }),
    /X64_ZIP/,
  );
});

void test('the universal rehearsal preserves all fourteen pairs of unmodified Mach-O slices, both V8 snapshots and one offline player', async (t) => {
  const {
    app,
    runtime,
    resources,
    source,
    packaged,
    run,
    request,
    paths,
    base,
  } = pair(t);
  await run('build');
  await run('audit');
  const receipt = JSON.parse(readFileSync(join(packaged, 'receipt.json')));
  assert.deepEqual(receipt.sha256, request.sha256);
  assert.deepEqual(readdirSync(base), [target]);
  assert.deepEqual(readdirSync(join(runtime, resources)).sort(), [
    'app',
    'en.lproj',
  ]);
  assert.equal(
    readFileSync(join(app, 'player/index.html'), 'utf8'),
    'Hoof & Yeet',
  );
  for (const [name, data] of source)
    assert.deepEqual(readFileSync(join(runtime, resources, name)), data);
  assert.equal(
    readFileSync(join(runtime, snap + 'arm64.bin'), 'utf8'),
    'arm64',
  );
  assert.equal(readFileSync(join(runtime, snap + 'x86_64.bin'), 'utf8'), 'x64');
  for (const name of [...executables, ...libraries]) {
    const data = readFileSync(join(runtime, name));
    assert.equal(data.readBigUInt64BE(), 0xcafebabe00000002n);
    let end = 48;
    for (const [cpu, start] of [
      ['x64', 8],
      ['arm64', 28],
    ]) {
      const expected = thin(cpu, name);
      const offset = data.readUInt32BE(start + 8);
      const size = data.readUInt32BE(start + 12);
      assert.equal(data.readUInt32BE(start), expected.readUInt32LE(4));
      assert.equal(data.readUInt32BE(start + 4), expected.readUInt32LE(8));
      assert.equal(data.readUInt32BE(start + 16), 14);
      assert.equal(offset, Math.ceil(end / 16384) * 16384);
      assert.deepEqual(data.subarray(end, offset), Buffer.alloc(offset - end));
      end = offset + size;
      assert.deepEqual(data.subarray(offset, end), expected);
    }
    assert.equal(data.length, end);
  }
  for (const zip of Object.values(paths)) unlinkSync(zip);
  await run('clean', () => assert.fail('clean called the player builder'));
  assert.deepEqual(readdirSync(base), []);
});

void test('damaged or switched universal archives fail before the game audit and cannot touch the player', async (t) => {
  for (const cpu of ['arm64', 'x64']) {
    const { paths, run, packaged, proof } = pair(t);
    writeFileSync(
      paths[cpu],
      readFileSync(paths[cpu === 'arm64' ? 'x64' : 'arm64']),
    );
    await assert.rejects(
      run('build', () => assert.fail('player audit started')),
      /SHA-256/,
    );
    assert.equal(existsSync(packaged), false);
    proof();
  }
});

void test('mismatched native inputs and resource or mode drift cannot produce a partial Mac rehearsal', async (t) => {
  for (const [name, edit, issue] of [
    [launcher, (row) => row[1].writeUInt32LE(0xcafebabe), /thin Mach-O/],
    [launcher, (row) => row[1].writeUInt32LE(0x100000c, 4), /architecture/],
    [launcher, (row) => row[1].writeUInt32LE(1, 8), /type/],
    [helpers[0], (row) => row[1].writeUInt32LE(6, 12), /Mach-O (type|roles)/],
    [
      helpers[2],
      (row) => {
        row[2] = 0o100644;
      },
      /path or mode/,
    ],
    [
      libraries[1],
      (row) => {
        row[0] = '../wrong';
      },
      /path or mode/,
    ],
    [
      snap + 'x86_64.bin',
      (row) => {
        row[0] = snap + 'x64.bin';
      },
      /V8 snapshot/,
    ],
    [
      'LICENSE',
      (row) => {
        row[1] = 'changed';
      },
      /resource/,
    ],
  ]) {
    const { write, run, packaged } = pair(t);
    write('x64', (rows) => edit(rows.find((row) => row[0] === name)));
    await assert.rejects(run('build'), issue);
    assert.equal(existsSync(packaged), false);
  }
});

void test('a different pair cannot replace ShipIt even when both archives still contain fourteen programs', async (t) => {
  const { write, run, packaged } = pair(t);
  for (const cpu of ['arm64', 'x64'])
    write(cpu, (rows) => {
      rows.find((row) => row[0].endsWith('/ShipIt'))[0] = frameworks + 'other';
    });
  await assert.rejects(run('build'), /Mach-O/);
  assert.equal(existsSync(packaged), false);
});

void test('matching archives cannot smuggle an extra CPU-specific snapshot or a shared thin program', async (t) => {
  for (const item of [
    [snap + 'extra.bin', 'extra'],
    [frameworks + 'surprise', thin('x64', launcher)],
  ]) {
    const { write, run, packaged } = pair(t);
    for (const cpu of ['arm64', 'x64']) write(cpu, (rows) => rows.push(item));
    await assert.rejects(run('build'), /snapshot|Mach-O/);
    assert.equal(existsSync(packaged), false);
  }
});

void test('independent universal readback catches overlapping slices and changes to either CPU even beyond the first stream chunk', async (t) => {
  const { run, request, runtime } = pair(t);
  await run('build');
  const expected = await universalMembers(request);
  const main = join(runtime, launcher);
  const original = readFileSync(main);
  for (const index of [
    8,
    12,
    16,
    20,
    24,
    28,
    32,
    36,
    40,
    44,
    560000,
    original.length - 1,
  ]) {
    const broken = Buffer.from(original);
    broken[index] ^= 1;
    writeFileSync(main, broken);
    await assert.rejects(
      checkUniversalSlices(runtime, expected),
      /universal|slice/,
    );
  }
  const overlap = Buffer.from(original);
  overlap.writeUInt32BE(original.readUInt32BE(16), 36);
  writeFileSync(main, overlap);
  await assert.rejects(checkUniversalSlices(runtime, expected), /slice offset/);
  await assert.rejects(run('audit'), /Modified/);
  await assert.rejects(run('clean'), /Modified/);
  assert.deepEqual(readFileSync(main), overlap);
});

void test('Mac audit refuses snapshot replacement, changed permissions and linked helpers, keeping the failed candidate intact', async (t) => {
  for (const edit of [
    (path) => writeFileSync(path(snap + 'arm64.bin'), 'x64'),
    (path) => chmodSync(path(helpers[0]), 0o644),
    (path) => {
      unlinkSync(path(helpers[1]));
      symlinkSync(path(launcher), path(helpers[1]));
    },
  ]) {
    const { run, runtime, packaged } = pair(t);
    await run('build');
    edit((name) => join(runtime, name));
    await assert.rejects(run('audit'), /Modified/);
    await assert.rejects(run('clean'), /Modified/);
    assert.deepEqual(readdirSync(packaged).sort(), ['receipt.json', 'runtime']);
  }
});
