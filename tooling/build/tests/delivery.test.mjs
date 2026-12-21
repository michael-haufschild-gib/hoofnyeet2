import assert from 'node:assert/strict';
import {
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { deliverPlayer, verifyPlayer } from '../delivery.mjs';

function stage(t) {
  const dir = mkdtempSync(join(tmpdir(), 'hoof-installed-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = join(dir, 'output');
  const base = join(out, 'desktop');
  const html = join(base, 'app/player/index.html');
  const files = new Map([
    ['app/player/index.html', Buffer.from('first')],
    ['app/index.mjs', Buffer.from('boot')],
  ]);
  const stamp = { target: 'desktop', inputs: 'one' };
  return { dir, out, base, html, files, stamp };
}

void test('desktop delivery publishes whole packages together, rechecks the bytes and retires only the prior owned package', (t) => {
  const { out, base, html, files, stamp } = stage(t);
  deliverPlayer(out, stamp, files);
  assert.deepEqual(readdirSync(out), ['desktop']);
  assert.deepEqual(readdirSync(base).sort(), ['app', 'receipt.json']);
  assert.equal(readFileSync(html, 'utf8'), 'first');
  verifyPlayer(out, stamp, files);
  stamp.inputs = 'two';
  assert.throws(() => verifyPlayer(out, stamp, files), /stale|changed/);
  files.set('app/player/index.html', Buffer.from('next'));
  deliverPlayer(out, stamp, files);
  verifyPlayer(out, stamp, files);
  assert.deepEqual(readdirSync(out), ['desktop']);
  assert.equal(readFileSync(html, 'utf8'), 'next');
});

void test('unowned, modified, missing or linked player files fail audit and survive a refused rebuild intact', (t) => {
  for (const [name, change] of [
    [
      'a foreign file',
      ({ base }) => writeFileSync(join(base, 'gift'), 'keep this'),
    ],
    ['an unexpected directory', ({ base }) => mkdirSync(join(base, 'other'))],
    [
      'a modified launcher',
      ({ base }) => writeFileSync(join(base, 'app/index.mjs'), 'BOOT'),
    ],
    ['a missing file', ({ html }) => rmSync(html)],
    [
      'a modified stamp',
      ({ base }) => writeFileSync(join(base, 'receipt.json'), '{}'),
    ],
    [
      'an external directory link',
      ({ base, dir }) =>
        symlinkSync(dir, join(base, 'app/outside'), 'junction'),
    ],
    [
      'an external hardlink',
      ({ html, dir }) => linkSync(html, join(dir, 'other')),
    ],
  ]) {
    const info = stage(t);
    const { out, base, files, stamp } = info;
    deliverPlayer(out, stamp, files);
    change(info);
    const before = readdirSync(base);
    assert.throws(() => verifyPlayer(out, stamp, files));
    assert.throws(() => deliverPlayer(out, stamp, files));
    assert.deepEqual(readdirSync(out), ['desktop']);
    assert.deepEqual(readdirSync(base), before, name);
  }
});

void test('an occupied output with no receipt or a linked output root stays untouched by desktop delivery', (t) => {
  const { out, dir, base, stamp, files } = stage(t);
  mkdirSync(base, { recursive: true });
  const gift = join(base, 'holiday');
  writeFileSync(gift, 'do not remove');
  assert.throws(() => deliverPlayer(out, stamp, files));
  assert.equal(readFileSync(gift, 'utf8'), 'do not remove');
  const alias = join(dir, 'alias');
  symlinkSync(out, alias, 'junction');
  assert.throws(() => deliverPlayer(alias, stamp, files), /directory/);
  assert.equal(readFileSync(gift, 'utf8'), 'do not remove');
});

void test('case collisions, DOS reserved names and escaping filenames fail before packaging writes anything', (t) => {
  const { out, dir, base, files, stamp } = stage(t);
  for (const file of [
    '../outside',
    'app/../outside',
    'app\\escape',
    'app/CON.dat',
    'app/PRN',
    'app/COM2.mjs',
    'app/NUL',
    'app/player/index.html.',
    'app/pic:other',
    'APP/INDEX.MJS',
    'app/player//outside',
    'app/./foo',
    '/root',
    resolve(dir, 'foo'),
  ])
    assert.throws(
      () =>
        deliverPlayer(
          out,
          stamp,
          new Map([...files, [file, Buffer.from('bad')]]),
        ),
      /unsafe|duplicate/i,
      file,
    );
  assert.throws(() => readdirSync(base), { code: 'ENOENT' });
  assert.throws(() => readFileSync(join(dir, 'outside')), { code: 'ENOENT' });
});

void test('a private mobile receipt cannot overwrite the desktop release or authorize a path outside staging', (t) => {
  const { out, files, stamp, html } = stage(t);
  deliverPlayer(out, stamp, files);
  const mobile = { ...stamp, target: 'mobile' };
  const player = new Map([['app/player/index.html', Buffer.from('phone')]]);
  deliverPlayer(out, mobile, player);
  verifyPlayer(out, stamp, files);
  verifyPlayer(out, mobile, player);
  assert.equal(readFileSync(html, 'utf8'), 'first');
  assert.equal(
    readFileSync(join(out, 'mobile/app/player/index.html'), 'utf8'),
    'phone',
  );
  for (const target of ['../mobile', 'mobile/..', 'web', 'MOBILE']) {
    assert.throws(
      () => deliverPlayer(out, { target }, player),
      /Unknown player/,
    );
  }
  assert.deepEqual(readdirSync(out).sort(), ['desktop', 'mobile']);
});
