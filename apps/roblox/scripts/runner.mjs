import { basename, join, isAbsolute } from 'node:path';
import { spawnSync } from 'node:child_process';

import {
  constants,
  globSync,
  copyFileSync,
  mkdirSync,
  writeFileSync,
} from 'node:fs';
import assert from 'node:assert/strict';
import { release } from '../../../tooling/portable/parity/execute.mjs';
import { pretty } from '../../../tooling/portable/identity.mjs';
import {
  compareText,
  writeSummary,
} from '../../../tooling/portable/source.mjs';
import { rojo, verified } from './link.mjs';
import { app } from './paths.mjs';

function execute(binary, args, env) {
  const result = spawnSync(binary, args, {
    env,
    timeout: 240_000,
    maxBuffer: 2 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (result.status !== 0 || result.stderr.length) {
    process.stderr.write(result.stdout);
    throw new Error(
      basename(binary) +
        ' exited ' +
        result.status +
        ' ' +
        result.stderr.toString('utf8'),
    );
  }
  return result.stdout.toString('utf8');
}
/** Run an isolated standard-library helper without writing bytecode. */
export function python(script, args) {
  return execute(
    'python3',
    ['-I', '-B', join(app, 'scripts', script + '.py'), ...args],
    { PATH: process.env.PATH, LANG: 'C' },
  );
}

function tool(key, pin) {
  const path = process.env[key];
  assert.ok(path && isAbsolute(path), 'Set ' + key + ' to an absolute path');
  verified(path, pin);
  return path;
}
/** Resolve pinned tools and set a private, single-worker child environment. */
export function environment(home, rules) {
  const bin = tool('FURY_LUAU', release.executable_sha256);
  const archive = tool('FURY_ROJO_ARCHIVE', rojo.sha);
  const temp = join(home, 'tmp');
  const executable = join(temp, 'rojo-bin');
  python('extract', [archive, rojo.sha, executable, rojo.binary]);
  verified(executable, rojo.binary);
  return {
    PATH: process.env.PATH,
    LANG: 'C',
    HOME: temp,
    TMPDIR: temp,
    TMP: temp,
    TEMP: temp,
    RAYON_NUM_THREADS: '1',
    UV_THREADPOOL_SIZE: '1',
    VIPS_CONCURRENCY: '1',
    TSX_DISABLE_CACHE: '1',
    NODE_DISABLE_COMPILE_CACHE: '1',
    FURY_ROBLOX_TEMP: basename(home),
    FURY_ROBLOX_RULES: String(rules),
    FURY_LUAU: bin,
    FURY_ROJO_ARCHIVE: archive,
  };
}

function fixtures(home) {
  const tests = join(home, 'tests');
  mkdirSync(tests);
  const files = globSync('tests/**/*.luau', { cwd: app }).sort(compareText);
  const suite = [];
  for (const file of files) {
    const path = join(tests, basename(file));
    copyFileSync(join(app, file), path, constants.COPYFILE_EXCL);
    if (!file.startsWith('tests/studio/')) suite.push(path);
  }
  assert.ok(suite.length > 0, 'No adapter tests');
  return { suite, studio: join(tests, 'studio.luau') };
}

function regressions(env) {
  // The .place cases read the freshly stamped graph and packed media from this build.
  const files = globSync('tests/*.{test,place}.mjs', { cwd: app })
    .sort(compareText)
    .map((name) => join(app, name));
  assert.ok(
    files.some((path) => path.endsWith('.place.mjs')),
    'No staged place tests',
  );
  return execute(
    process.execPath,
    ['--test', '--test-concurrency=1', ...files],
    env,
  );
}

/** Test exactly the adapter, recordings and linked entry points that will be serialized. */
export function rehearse(home, env) {
  const node = (name) => {
    writeSummary('Studio', name);
    const result = execute(
      process.execPath,
      [join(app, 'scripts', name + '.mjs')],
      env,
    );
    process.stdout.write(result);
  };
  const test = (path) => {
    verified(env.FURY_LUAU, release.executable_sha256);
    writeSummary('Luau CLI', basename(path));
    const result = execute(env.FURY_LUAU, [path], env);
    process.stdout.write(result);
    return basename(path);
  };
  for (const phase of [
    'cli',
    'media/media',
    'media/rig',
    'media/choreography',
    'media/showbook',
    'probes/health',
    'probes/migrations',
    'probes/probes',
    'probes/starts',
  ])
    node(phase);
  process.stdout.write(regressions(env));
  const { suite, studio } = fixtures(home);
  const passed = suite.map(test);
  for (const phase of ['stage', 'compile', 'linked']) node(phase);
  passed.push(test(studio));
  writeFileSync(
    join(home, 'work/checks.json'),
    pretty({ version: release.tag, passed, emulated: true }),
    { flag: 'wx' },
  );
  node('place');
}
