import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CAMPAIGN_ACHIEVEMENTS,
  CAMPAIGN_PROGRESS,
} from '../../../apps/desktop/main/awards.mjs';
import { FEATS } from '../../../games/fury/src/sim/gear/feats.ts';
import { compareText, writeSummary } from '../../portable/source.mjs';
import { distributionFolder } from '../tree.mjs';

// https://partner.steamgames.com/doc/features/achievements/ach_guide
const headings = [
  'api_name',
  'setid',
  'permission',
  'spoiler',
  'archived',
  'progress_stat_name',
  'progress_stat_min',
  'progress_stat_max',
];

function english(text) {
  assert.ok(
    typeof text === 'string' && text.trim().length > 0 && !text.includes('\0'),
    'Missing or invalid English achievement text',
  );
  // Quoting alone does not prevent formula interpretation in spreadsheets.
  assert.doesNotMatch(text.trimStart(), /^[=+@-]/, 'Unsafe spreadsheet cell');
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

function csv(rows) {
  return rows.map((row) => row.join(',') + '\r\n').join('');
}

function iconReview(names, printed = false) {
  return [
    printed
      ? 'Private review only. Both icon states in icons/. Confirm rights before use.'
      : 'Private review only. No icons generated. Confirm rights before use.',
    'Square PNGs, minimum 64x64, recommended 256x256. JPG also supported.',
    'Steam scales larger art down. Use the exact case of each API name.',
    'Unachieved icons may be generated in the editor from achieved art.',
    '',
    'Achieved\tUnachieved',
    ...names.map((name) => name + '_ACHIEVED.png\t' + name + '_UNACHIEVED.png'),
    '',
  ].join('\n');
}

/** Pair each rap sheet entry with its published API key, independent of order or icon cell. */
export function steamAchievementReview(feats = FEATS) {
  const ids = CAMPAIGN_ACHIEVEMENTS;
  assert.equal(feats.length, Object.keys(ids).length, 'Incomplete award map');
  const seen = new Set();
  const definitions = [headings];
  const localization = [['api_name', 'field', 'english']];
  for (const { id, name, blurb } of feats) {
    assert.ok(Object.hasOwn(ids, id), 'Unmapped feat ' + id);
    const key = ids[id];
    assert.match(key, /^ACH_[A-Z0-9_]+$/);
    assert.ok(!seen.has(key), 'Duplicate API name ' + key);
    seen.add(key);
    const range = CAMPAIGN_PROGRESS[id] ?? ['', '', ''];
    definitions.push([key, '', 'Client', 'false', 'false', ...range]);
    localization.push([key, 'name', english(name)]);
    localization.push([key, 'description', english(blurb)]);
  }
  return {
    definitions: csv(definitions),
    localization: csv(localization),
    icons: iconReview([...seen]),
  };
}

function prefix(args) {
  if (args.length === 0) return 'review';
  const [option, app] = args;
  assert.ok(
    args.length === 2 &&
      option === '--app-id' &&
      typeof app === 'string' &&
      /^[1-9][0-9]{0,9}$/.test(app) &&
      Number(app) <= 0xffff_ffff,
    'Use node --import tsx tooling/desktop/steam/achievements.mjs [--app-id <decimal>] [--icons]',
  );
  return app;
}

function destination(root, label) {
  assert.ok(distributionFolder(root), 'Missing repository root');
  const output = join(root, 'output');
  const base = join(output, 'steam-review');
  for (const parent of [output, base]) {
    if (!distributionFolder(parent)) mkdirSync(parent, { mode: 0o700 });
  }
  return join(base, label);
}

const options = { flag: 'wx', mode: 0o600 };

async function render(root, label) {
  const folder = destination(root, label);
  assert.equal(distributionFolder(folder), false, 'Review already exists');
  const { steamIconPairs } = await import('./icons.mjs');
  const images = await steamIconPairs(join(import.meta.dirname, '../../..'));
  assert.deepEqual(
    [...images.keys()].sort(compareText),
    Object.keys(CAMPAIGN_ACHIEVEMENTS).sort(compareText),
  );
  return images;
}

function saveIcons(folder, images) {
  const output = join(folder, 'icons');
  mkdirSync(output, { mode: 0o700 });
  const names = [];
  for (const { id } of FEATS) {
    const key = CAMPAIGN_ACHIEVEMENTS[id];
    const { achieved, locked } = images.get(id);
    names.push(key);
    writeFileSync(join(output, key + '_ACHIEVED.png'), achieved, options);
    writeFileSync(join(output, key + '_UNACHIEVED.png'), locked, options);
  }
  return iconReview(names, true);
}

/** Create a new private review directory. Never merge with a previous export. */
export async function writeSteamAchievementReview(root, args) {
  const print = args.at(-1) === '--icons';
  const label = prefix(print ? args.slice(0, -1) : args);
  const review = steamAchievementReview();
  const images = print ? await render(root, label) : null;
  // Check the parents again after asynchronous image processing.
  const folder = destination(root, label);
  mkdirSync(folder, { mode: 0o700 });
  const stem = join(folder, label + '-achievements-');
  writeFileSync(stem + 'definitions.csv', review.definitions, options);
  writeFileSync(stem + 'localization.csv', review.localization, options);
  const icons = images ? saveIcons(folder, images) : review.icons;
  writeFileSync(join(folder, 'icons.txt'), icons, options);
  return folder;
}

if (import.meta.main) {
  const folder = await writeSteamAchievementReview(
    join(import.meta.dirname, '../../..'),
    process.argv.slice(2),
  );
  writeSummary('Private Steam achievement review in %s. No uploads.', folder);
}
