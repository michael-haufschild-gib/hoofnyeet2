import { writeSummary } from '../../../tooling/portable/source.mjs';
import { home, json, digest } from './sources.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const work = join(home, 'work');
const current = json(join(work, 'stage.json'));
assert.match(current.relative, /^place-r\d+-[\w-]+$/);
const stage = join(work, current.relative);
const receipt = json(join(stage, 'receipt.json'));
const maps = json(join(work, 'media.json'));
const rows = ['local scripts={}'];
const key = JSON.stringify;
for (const { file, digest: sha } of receipt.scripts) {
  const text = readFileSync(join(stage, 'src', file), 'utf8');
  assert.equal(digest(text), sha, file);
  assert.ok(!text.includes(']=====]'));
  const path = file.replace(/\.luau$/, '');
  let expr = '[=====[' + text + ']=====]';
  if (path.startsWith('ServerStorage/Art/')) {
    const direct = './' + current.relative + '/src/' + path;
    expr = 'function() return require(' + key(direct) + ') end';
  }
  rows.push('scripts[' + key(path) + ']=' + expr);
}
rows.push('local sizes={}');
const counts = new Set();
for (const page of maps.pages) {
  assert.ok(!counts.has(page.compressed), 'ambiguous compressed page');
  counts.add(page.compressed);
  rows.push('sizes[' + page.compressed + ']=' + page.width * page.height * 4);
}
rows.push('return {scripts=scripts,sizes=sizes}');
writeFileSync(join(work, 'studio-fixture.luau'), rows.join('\n') + '\n');
writeSummary(
  'Checked Studio source image',
  receipt.sourceGraph,
  receipt.scripts.length,
);
