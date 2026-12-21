import { writeSummary } from '../../../tooling/portable/source.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { digest, home, json, pretty, rules } from './sources.mjs';
import { rojo, verified } from './link.mjs';
import {
  readFileSync as bytes,
  mkdirSync,
  writeFileSync,
  existsSync,
} from 'node:fs';
import { join, resolve } from 'node:path';

const work = join(home, 'work');
const stamp = json(join(work, 'stage.json'));
assert.match(stamp.relative, /^place-r\d+-[a-zA-Z0-9]+$/);
const staged = join(work, stamp.relative);
const receipt = json(join(staged, 'receipt.json'));
assert.equal(receipt.rules, rules);
assert.equal(receipt.graph, stamp.graph);
assert.equal(receipt.sourceGraph, stamp.revision);
assert.equal(receipt.sourceGraph, digest(pretty(receipt.scripts)));
for (const row of receipt.scripts)
  assert.equal(
    digest(bytes(join(staged, 'src', row.file))),
    row.digest,
    row.file,
  );
const tool = join(home, 'tmp', 'rojo-bin');
const archive = resolve(process.env.FURY_ROJO_ARCHIVE);
verified(archive, rojo.sha);
verified(tool, rojo.binary);
const temp = join(home, 'tmp', 'rojo');
mkdirSync(temp, { recursive: true });
const env = {
  PATH: '/usr/bin:/bin',
  LANG: 'C',
  NO_COLOR: '1',
  HOME: temp,
  TMPDIR: temp,
  TMP: temp,
  TEMP: temp,
  XDG_CONFIG_HOME: temp,
  XDG_CACHE_HOME: temp,
  XDG_DATA_HOME: temp,
  RAYON_NUM_THREADS: '1',
};
const output = 'Fury-R' + rules + '-Studio.rbxlx';
assert.ok(
  !existsSync(join(staged, output)),
  'Refusing to overwrite earlier Studio place',
);
const result = spawnSync(
  tool,
  ['build', 'default.project.json', '-o', output],
  { cwd: staged, env, encoding: 'utf8' },
);
if (result.error) throw result.error;
writeSummary(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
assert.equal(result.status, 0, 'Rojo build exited unsuccessfully');
const payload = bytes(join(staged, output));
const binary = {
  rojo,
  sourceGraph: stamp.revision,
  file: output,
  bytes: payload.length,
  sha256: digest(payload),
};
writeFileSync(join(staged, 'place.json'), pretty(binary));
writeSummary(binary.file, binary.bytes, binary.sha256);
