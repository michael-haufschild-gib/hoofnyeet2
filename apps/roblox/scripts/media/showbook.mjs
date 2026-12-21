import { writeSummary } from '../../../../tooling/portable/source.mjs';
import { compareText } from '../../../../tooling/portable/source.mjs';
import { home, json, pretty, digest } from '../sources.mjs';
import { lua, textModule, moveCodes } from './media.mjs';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';

/** Ensure every command references a verified motion and image registry. */
export function linkShows(motions, library) {
  const output = {
    index: {},
    order: Object.keys(motions.clips),
    pages: [],
    peak: motions.peak,
  };
  assert.deepEqual(
    output.order.toSorted(compareText),
    moveCodes.toSorted(compareText),
  );
  for (const [code, row] of Object.entries(motions.clips)) {
    const file = join(home, 'work/local/Shows', row.id + '.luau');
    assert.equal(digest(readFileSync(file)), row.digest, code);
    if (row.extra) {
      const tail = join(home, 'work/local/Shows', row.extra.id + '.luau');
      assert.equal(
        digest(readFileSync(tail)),
        row.extra.digest,
        code + ' tail',
      );
    }
    const pages = [
      ...new Set(
        row.keys.map((key) => {
          assert.ok(library.index[key], 'unmapped ' + code + ' ' + key);
          return library.index[key][0];
        }),
      ),
    ];
    output.index[code] = { file: row.id, pages };
    for (const id of pages)
      if (!output.pages.includes(id)) output.pages.push(id);
  }
  return output;
}
if (process.argv[1] === import.meta.filename) {
  const motions = json(join(home, 'work/shows.json'));
  const images = json(join(home, 'work/media-meta.json'));
  const book = linkShows(motions, images);
  textModule(
    join(home, 'work'),
    'Showbook',
    'showbook.mjs from linked motion and art receipts',
    lua(book),
  );
  writeSummary(
    'Verified moves',
    book.order.length,
    'asset pages',
    book.pages.length,
    digest(pretty(book)),
  );
}
