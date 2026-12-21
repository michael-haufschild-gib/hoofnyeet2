import { join, resolve } from 'node:path';
import { lstatSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

/** Resolve source and output separately so a package command can never emit under its own source. */
export const app = resolve(import.meta.dirname, '..');
/** Only ignored local output belongs to the place builder. */
export const outputRoot = resolve(app, '../../output/roblox');
/** Read a complete UTF-8 JSON receipt. */
export const json = (path) => JSON.parse(readFileSync(path, 'utf8'));
/** Inspect a path without following links. Missing entries return undefined. */
export const pathStat = (path) => lstatSync(path, { throwIfNoEntry: false });
/** Use one unambiguous filename per approved positive rules revision. */
export const placeName = (rules) => 'Fury-R' + rules + '-Studio.rbxlx';

/** Child processes may write only into a nonce directory created by this build. */
export function phaseRoot(rules) {
  const name = process.env.FURY_ROBLOX_TEMP;
  assert.ok(name && /^\.build-\w{6}$/.test(name), 'Run the Studio build entry');
  const home = join(outputRoot, name);
  for (const path of [outputRoot, home, join(home, 'work'), join(home, 'tmp')])
    assert.ok(lstatSync(path).isDirectory(), 'invalid staging directory');
  assert.equal(
    json(join(home, 'owner.json')).rules,
    rules,
    'wrong build owner',
  );
  return home;
}
