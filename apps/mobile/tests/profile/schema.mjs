import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encodeSave } from '@kiln/core';
import { BOOT_SCHEMA } from '../../../../packages/host/src/index.ts';

// The game entry imports CSS and keeps device schemas private. Read their
// declarations without importing the game into either native test process.
const game = readFileSync('../../games/fury/src/save/save.ts', 'utf8');
const keyboard = readFileSync('../../games/fury/src/save/keyboard.ts', 'utf8');
const motor = readFileSync('../../games/fury/src/save/vibration.ts', 'utf8');
function schema(source, name) {
  const fields = source.split('export const ' + name + ':')[1];
  const match = fields?.match(
    /^\s*SaveSchema<\w+>\s*=\s*\{\s*key:\s*'([^']+)',\s*version:\s*(\d+),/,
  );
  assert.equal(
    match?.length,
    3,
    'Check ' + name + ' declaration before updating native guards',
  );
  return { key: match[1], version: Number(match[2]) };
}

const legacy = game.match(/export const FURY_SAVE_KEY = '([^']+)';/);
assert.equal(legacy?.length, 2);
assert.match(game, /legacy:\s*\[\{\s*key:\s*FURY_SAVE_KEY,[^}]*}\]/);
const envelope = encodeSave(BOOT_SCHEMA, BOOT_SCHEMA.fresh());
const sample = JSON.parse(envelope);
const setting = schema(motor, 'VIBRATION_SAVE');
const vibration = JSON.parse(encodeSave(setting, { enabled: false }));
assert.deepEqual(vibration.data, { enabled: false });
assert.equal(
  JSON.stringify({ version: BOOT_SCHEMA.version, data: sample.data }),
  envelope,
);
console.log(['blocked', legacy[1], envelope].join('\t'));
for (const { key, version } of [
  schema(game, 'FURY_SAVE'),
  schema(keyboard, 'KEYBOARD_SAVE'),
  BOOT_SCHEMA,
  setting,
]) {
  const data = key === setting.key ? vibration.data : {};
  for (const candidate of [version - 1, version, version + 1]) {
    const expected = candidate === version ? 'ok' : 'blocked';
    console.log(
      [expected, key, JSON.stringify({ version: candidate, data })].join('\t'),
    );
  }
}
