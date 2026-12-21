import assert from 'node:assert/strict';
import { archiveMembers } from '../desktop/archive.mjs';
import { digest } from '../portable/identity.mjs';
import { archiveBytes } from './archive.mjs';
import { checkApplication } from './renderer.mjs';

const sdk = 'https://www.youtube.com/game_api/v1';
const include = '<script src="' + sdk + '"></script>';
const mib = 1024 * 1024;

/** Install the SDK synchronously. The HTML itself paints until the first usable screen commits. */
export function playablesPage(html) {
  const start = 'class="boot-trouble boot-start"';
  assert.equal(html.split(start).length, 2, 'Missing loading screen');
  return html
    .replace(' Play free.', '')
    .replace('<head>', '<head>\n    ' + include)
    .replace('<div id="root">', '<div id="saddling" role="status">')
    .replace(start, 'class="boot-trouble"')
    .replace('Saddling up…', 'Loading the brawl…')
    .replace('<a href="">Reload game</a>', '')
    .replace(
      '<script type="module"',
      '<div id="root"></div>\n    <script type="module"',
    );
}

function validatePage(files, records) {
  const html = files.get('app/player/index.html').toString('utf8');
  assert.ok(html.startsWith('<!doctype html>'), 'Missing HTML page');
  assert.equal(html.split(include).length, 2, 'Expected one Playables SDK');
  assert.equal(
    html.indexOf('<script'),
    html.indexOf(include),
    'Load the SDK before the game',
  );
  // WebKit retries each entry dependency through its own module script.
  const modules = Array.from(
    html.matchAll(
      /<script type="module" crossorigin src="(\.\/assets\/[\w.-]+\.js)"><\/script>/g,
    ),
    (m) => m[1],
  );
  assert.ok(modules.length > 0, 'Missing relative module scripts');
  assert.equal(
    new Set(modules).size,
    modules.length,
    'Duplicate module script',
  );
  assert.equal(
    html.match(/<script\b/gi)?.length,
    1 + modules.length,
    'Only the SDK and local modules may execute',
  );
  assert.match(html, /id="saddling" role="status"/);
  assert.doesNotMatch(html, /<base\b|boot-start|<iframe\b/i);
  checkApplication(files, records, sdk);
}

function book(files, records) {
  assert.equal(files.size, records.length, 'Incomplete Playables inventory');
  assert.ok(records.length <= 8000, 'More than 8000 files');
  const names = new Set();
  let total = 0;
  const oversize = [];
  for (const row of records) {
    const name = row.path.slice(1);
    assert.match(
      row.path,
      /^\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*$/,
      'Invalid Playables filename ' + name,
    );
    assert.ok(
      !names.has(name.toLowerCase()),
      'Ambiguous Playables path ' + name,
    );
    names.add(name.toLowerCase());
    assert.ok(row.bytes < 30 * mib, '30 MiB file ' + name);
    total += row.bytes;
    if (row.bytes >= 512 * 1024) oversize.push(name);
  }
  assert.ok(total < 250 * mib, '250 MiB game');
  return { total, oversize };
}

async function verifyArchive(bytes, records) {
  const members = archiveMembers(bytes);
  assert.equal(members.length, records.length, 'Incomplete Playables archive');
  for (const [index, member] of members.entries()) {
    const row = records[index];
    assert.equal('/' + member.name, row.path);
    assert.equal(member.mode, 0o100644);
    assert.equal(member.size, row.bytes);
    const chunks = [];
    for await (const chunk of member.chunks()) chunks.push(chunk);
    assert.equal(
      digest(Buffer.concat(chunks)),
      row.digest,
      'Altered member ' + member.name,
    );
  }
}

/** A reproducible portal candidate. The local receipt and any host code stay out of the ZIP. */
export async function playablesBundle(files, records) {
  const sizes = book(files, records);
  validatePage(files, records);
  const rows = records.map(({ path }) => [
    path.slice(1),
    files.get('app/player' + path),
  ]);
  const bytes = archiveBytes(rows);
  await verifyArchive(bytes, records);
  return {
    archive: new Map([['app/hoof-and-yeet.zip', bytes]]),
    manifest: {
      sdk,
      ...sizes,
      files: records.length,
      zip: bytes.length,
      digest: digest(bytes),
    },
  };
}
