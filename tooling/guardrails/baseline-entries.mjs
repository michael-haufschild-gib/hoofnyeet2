/**
 * Baselines stored as JSON arrays of flat objects, keyed by one or more
 * fields joined into a composite key: the format the ratchet gates
 * (ratchet.mjs) and `--rename` (rename.mjs) read and write.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const KEY_SEPARATOR = '\t';

/** Joins the fields of a composite key. */
export function keyOf(...fields) {
  return fields.join(KEY_SEPARATOR);
}

/** Splits a composite key back into its fields. */
export function fieldsOf(key) {
  return key.split(KEY_SEPARATOR);
}

/** Reads a baseline stored as a JSON array of flat objects; absent is empty. */
export function readEntries(path, fields, countField) {
  if (!existsSync(path)) return new Map();
  const entries = JSON.parse(readFileSync(path, 'utf8'));
  return new Map(
    entries.map((entry) => [
      keyOf(...fields.map((field) => entry[field])),
      entry[countField],
    ]),
  );
}

/** Writes a baseline as a key-sorted JSON array of flat objects. */
export function writeEntries(path, counts, fields, countField) {
  const entries = [...counts]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, count]) => {
      const values = fieldsOf(key);
      return Object.fromEntries([
        ...fields.map((field, index) => [field, values[index]]),
        [countField, count],
      ]);
    });
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(entries, null, 2)}\n`);
}
