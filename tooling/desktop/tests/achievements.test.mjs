import assert from 'node:assert/strict';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { digest } from '../../portable/identity.mjs';
import { steamIconPairs } from '../steam/icons.mjs';
import {
  CAMPAIGN_ACHIEVEMENTS,
  campaignAwards,
} from '../../../apps/desktop/main/awards.mjs';
import {
  FURY_SAVE,
  bankFuryProgress,
} from '../../../games/fury/src/save/save.ts';
import { blankFury } from '../../../games/fury/src/sim/fresh.ts';
import { FEATS } from '../../../games/fury/src/sim/gear/feats.ts';
import { encodeSave } from '../../../packages/core/src/index.ts';
import {
  steamAchievementReview,
  writeSteamAchievementReview,
} from '../steam/achievements.mjs';

const progress = [
  ['fifty', 'bestCombo', 'STAT_BEST_COMBO', 50],
  ['carpal', 'bestCombo', 'STAT_BEST_COMBO', 150],
  ['million', 'score', 'STAT_BEST_SCORE', 1_000_000],
];

function rows(text, header, count) {
  const list = text.split('\r\n');
  assert.equal(list.shift(), header);
  assert.equal(list.pop(), '');
  assert.equal(list.length, count);
  return list;
}

void test('all 25 rap sheet keys stay paired with their English names and descriptions through reordering', () => {
  const cast = [...FEATS].reverse();
  const review = steamAchievementReview(cast);
  const definitions = rows(
    review.definitions,
    'api_name,setid,permission,spoiler,archived,progress_stat_name,progress_stat_min,progress_stat_max',
    25,
  );
  const strings = rows(review.localization, 'api_name,field,english', 50);
  const seen = new Set();
  for (const [index, { id, name, blurb }] of cast.entries()) {
    const api = CAMPAIGN_ACHIEVEMENTS[id];
    const bar = progress.find(([feat]) => feat === id);
    const range = bar ? [bar[2], '0', String(bar[3])] : ['', '', ''];
    assert.deepEqual(definitions[index].split(','), [
      api,
      '',
      'Client',
      'false',
      'false',
      ...range,
    ]);
    assert.equal(strings[index * 2], api + ',name,' + name);
    assert.equal(strings[index * 2 + 1], api + ',description,' + blurb);
    seen.add(api);
  }
  assert.equal(seen.size, 25);
  assert.ok(definitions.includes('ACH_ABATTOIR,,Client,false,false,,,'));
  assert.doesNotMatch(review.definitions, /STAT_KILLS|STAT_LEVELS_CLEARED/);
});

async function sentStats(tally) {
  const stats = [];
  const awards = campaignAwards({
    getStat: async () => 0,
    setStat: async (name, value) => {
      stats.push([name, value]);
      return true;
    },
  });
  const initial = blankFury({ seed: 11 }).tally;
  const save = bankFuryProgress(FURY_SAVE.fresh(), tally, initial, 0);
  awards.offer(encodeSave(FURY_SAVE, save));
  assert.equal(await awards.flush(), true);
  return stats;
}

void test('only verdict thresholds that match an actual desktop stat get a progress bar', async () => {
  for (const [id, key, api, limit] of progress) {
    const feat = FEATS.find((row) => row.id === id);
    for (const value of [limit - 1, limit]) {
      const state = blankFury({ seed: 11 });
      state.tally[key] = value;
      assert.equal(feat.done(state, true), value === limit);
      assert.equal(feat.done(state, false), value === limit);
      assert.deepEqual(await sentStats(state.tally), [[api, value]]);
    }
  }
});

function changed(first) {
  const copy = [{ ...FEATS[0], ...first }, ...FEATS.slice(1)];
  return steamAchievementReview(copy);
}

void test('English review preserves Unicode, commas, embedded newlines and doubled CSV quotes', () => {
  const value = changed({ name: 'A, "B"', blurb: 'Yeet 🌶\r\nagain.' });
  assert.ok(
    value.localization.startsWith(
      'api_name,field,english\r\nACH_PASTE,name,"A, ""B"""\r\n' +
        'ACH_PASTE,description,"Yeet 🌶\r\nagain."\r\n',
    ),
  );
});

void test('an unknown or repeated feat, incomplete copy or spreadsheet formula cannot produce a review', () => {
  assert.throws(() => steamAchievementReview(FEATS.slice(1)), /Incomplete/);
  assert.throws(() => changed({ id: 'constructor' }), /Unmapped/);
  assert.throws(() => changed({ id: FEATS[1].id }), /Duplicate/);
  assert.throws(() => changed({ name: ' ' }), /English/);
  assert.throws(() => changed({ blurb: '\u0000' }), /English/);
  for (const name of ['=1', '+1', '-1', ' \t@SUM(A1)'])
    assert.throws(() => changed({ name }), /spreadsheet/);
});

function scratch(t) {
  const root = mkdtempSync(join(tmpdir(), 'fury-steam-review-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

void test('private local review writes just two CSVs and an icon list without opening Steam or replacing a dashboard export', async (t) => {
  const root = scratch(t);
  const fetches = t.mock.method(globalThis, 'fetch', () =>
    assert.fail('Network'),
  );
  const expected = steamAchievementReview();
  for (const label of ['review', '12345']) {
    const args = label === 'review' ? [] : ['--app-id', label];
    const folder = await writeSteamAchievementReview(root, args);
    assert.equal(folder, join(root, 'output', 'steam-review', label));
    const definitions = label + '-achievements-definitions.csv';
    const localization = label + '-achievements-localization.csv';
    assert.deepEqual(
      readdirSync(folder).sort(),
      [definitions, localization, 'icons.txt'].sort(),
    );
    assert.equal(
      readFileSync(join(folder, definitions), 'utf8'),
      expected.definitions,
    );
    assert.equal(
      readFileSync(join(folder, localization), 'utf8'),
      expected.localization,
    );
    const icons = readFileSync(join(folder, 'icons.txt'), 'utf8');
    assert.match(icons, /minimum 64x64, recommended 256x256/);
    assert.match(icons, /Confirm rights/);
    assert.deepEqual(
      icons.split('\n').filter((line) => line.startsWith('ACH_')),
      FEATS.map(({ id }) => {
        const key = CAMPAIGN_ACHIEVEMENTS[id];
        return key + '_ACHIEVED.png\t' + key + '_UNACHIEVED.png';
      }),
    );
    const original = join(folder, definitions);
    writeFileSync(original, 'partner draft');
    await assert.rejects(writeSteamAchievementReview(root, args), {
      code: 'EEXIST',
    });
    await assert.rejects(
      writeSteamAchievementReview(root, [...args, '--icons']),
      /exists/,
    );
    assert.equal(readFileSync(original, 'utf8'), 'partner draft');
  }
  assert.equal(fetches.mock.callCount(), 0);
});

void test('the local export rejects path selectors, upload flags and malformed AppIDs before creating any file', async (t) => {
  const root = scratch(t);
  const ids = [
    '0',
    '01',
    '-1',
    '1e3',
    '4294967296',
    '../escape',
    '1\\..\\escape',
  ];
  for (const args of [
    ...ids.map((id) => ['--app-id', id]),
    ['--app-id'],
    ['--app-id', '1', '--upload'],
    ['--output', root],
    ['--publish'],
    ['--icons', '--icons'],
    ['--icons', '--upload'],
    ['--app-id', '../escape', '--icons'],
  ]) {
    await assert.rejects(writeSteamAchievementReview(root, args), /--app-id/);
  }
  assert.deepEqual(readdirSync(root), []);
});

void test('linked output paths cannot redirect either Steam CSV outside the private review directory', async (t) => {
  for (const depth of [0, 1, 2]) {
    const root = scratch(t);
    const outside = scratch(t);
    const names = ['output', 'steam-review', 'review'];
    const parent = join(root, ...names.slice(0, depth));
    if (depth) mkdirSync(parent, { recursive: true });
    symlinkSync(outside, join(parent, names[depth]), 'junction');
    await assert.rejects(
      writeSteamAchievementReview(root, []),
      /Unsafe|EEXIST/,
    );
    await assert.rejects(
      writeSteamAchievementReview(root, ['--icons']),
      /Unsafe/,
    );
    assert.deepEqual(readdirSync(outside), []);
  }
});

async function pixels(path, pins) {
  const bytes = readFileSync(path);
  const image = sharp(bytes);
  const { format, width, height, channels } = await image.metadata();
  assert.deepEqual([format, width, height, channels], ['png', 256, 256, 4]);
  const small = await image.clone().resize(64, 64).raw().toBuffer();
  pins.add(digest(small));
  return image.raw().toBuffer();
}

function comparePixels(colour, locked) {
  let changedAlpha = 0;
  let tinted = 0;
  let margin = 256;
  let solid = 0;
  let bright = 0;
  let dark = 255;
  let vivid = 0;
  for (let i = 0; i < 256 * 256; i++) {
    const p = i * 4;
    if (colour[p + 3] !== locked[p + 3]) changedAlpha++;
    if (locked[p] !== locked[p + 1] || locked[p] !== locked[p + 2]) tinted++;
    if (colour[p + 3] < 128) continue;
    const x = i % 256;
    const y = Math.floor(i / 256);
    margin = Math.min(margin, x, y, 255 - x, 255 - y);
    solid++;
    bright = Math.max(bright, locked[p]);
    dark = Math.min(dark, locked[p]);
    if (Math.abs(colour[p] - colour[p + 2]) > 30) vivid++;
  }
  return { changedAlpha, tinted, margin, solid, bright, dark, vivid };
}

function paired(name, colour, locked) {
  const { changedAlpha, tinted, margin, solid, bright, dark, vivid } =
    comparePixels(colour, locked);
  assert.deepEqual([changedAlpha, tinted], [0, 0], name);
  assert.ok(margin >= 8 && margin <= 12, name + ' margin ' + margin);
  assert.ok(solid > 9000 && solid < 51000, name + ' silhouette ' + solid);
  assert.ok(bright <= 179 && bright - dark > 90, name + ' locked contrast');
  assert.ok(vivid > 1000, name + ' colour');
}

void test('opt-in Steam review adds 25 distinct colour and muted PNG pairs with matching silhouettes to an unchanged CSV set', async (t) => {
  const root = scratch(t);
  const fetches = t.mock.method(globalThis, 'fetch', () =>
    assert.fail('Network'),
  );
  const folder = await writeSteamAchievementReview(root, [
    '--app-id',
    '12345',
    '--icons',
  ]);
  const out = join(folder, 'icons');
  const summary = readFileSync(join(folder, 'icons.txt'), 'utf8');
  const { definitions, localization } = steamAchievementReview();
  const stem = join(folder, '12345-achievements-');
  assert.equal(readFileSync(stem + 'definitions.csv', 'utf8'), definitions);
  assert.equal(readFileSync(stem + 'localization.csv', 'utf8'), localization);
  assert.match(summary, /Both icon states in icons\//);
  assert.doesNotMatch(summary, /No icons generated/);
  const pins = new Set();
  const files = [];
  for (const { id } of FEATS) {
    const api = CAMPAIGN_ACHIEVEMENTS[id];
    const achieved = api + '_ACHIEVED.png';
    const locked = api + '_UNACHIEVED.png';
    files.push(achieved, locked);
    assert.ok(summary.includes(achieved + '\t' + locked + '\n'));
    const face = await pixels(join(out, achieved), pins);
    const muted = await pixels(join(out, locked), pins);
    paired(api, face, muted);
  }
  assert.equal(pins.size, 50);
  assert.deepEqual(readdirSync(out).sort(), files.sort());
  const kept = join(out, files[0]);
  const before = digest(readFileSync(kept));
  await assert.rejects(
    writeSteamAchievementReview(root, ['--app-id', '12345', '--icons']),
    /exists/,
  );
  assert.equal(digest(readFileSync(kept)), before);
  assert.equal(fetches.mock.callCount(), 0);
});

void test('an altered approval source stops the icon pass before decoding any file', async (t) => {
  const root = scratch(t);
  const master = join(root, 'assets/source-art/arcade');
  mkdirSync(master, { recursive: true });
  writeFileSync(join(master, 'arcade-icons.png'), 'stale');
  await assert.rejects(
    steamIconPairs(root),
    /Changed icon source .*arcade-icons\.png/,
  );
  assert.deepEqual(readdirSync(root), ['assets']);
});
