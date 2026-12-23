import assert from 'node:assert/strict';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { digest, pretty } from '../../portable/identity.mjs';

/** Follow only actual directories below a known root, including intermediate segments. */
export function reviewFolder(root, relative) {
  let path = root;
  for (const part of relative.split('/')) {
    assert.match(part, /^[\w@-][\w@.-]*$/);
    path = join(path, part);
    assert.ok(lstatSync(path).isDirectory());
  }
  return path;
}

/** Read a single fixed or checkout-allowlisted file. No aliases or device files. */
export function reviewBytes(root, relative) {
  const parts = relative.split('/');
  const name = parts.pop();
  assert.match(name, /^[\w@-][\w@.-]*$/);
  const parent = parts.length ? reviewFolder(root, parts.join('/')) : root;
  const path = join(parent, name);
  const stat = lstatSync(path);
  assert.ok(stat.isFile() && stat.nlink === 1);
  return readFileSync(path);
}

/** Receipts supply values to compare, never paths to open or messages to print. */
export function reviewData(root, relative) {
  return JSON.parse(reviewBytes(root, relative).toString('utf8'));
}

/** Preserve the owner’s canonical JSON identity, including its final newline. */
export function recordDigest(record) {
  return digest(pretty(record));
}

/** Expose only numeric versions from local reports. */
export function reportedVersion(value) {
  assert.match(value, /^\d+\.\d+(?:\.\d+)?$/);
  return value;
}

class Mismatch extends Error {}

/** Only fixed diagnostic names from this reviewer can appear in its output. */
export function requireEvidence(actual, expected, reason) {
  if (!isDeepStrictEqual(actual, expected)) throw new Mismatch(reason);
}

/** A broken or missing item cannot hide the remaining targets or print a private path. */
export async function localEvidence(read) {
  try {
    return { status: 'observed', ...(await read()) };
  } catch (error) {
    if (error instanceof Mismatch) return { status: error.message };
    if (error?.code === 'ENOENT') return { status: 'missing-evidence' };
    return { status: 'invalid-inventory' };
  }
}
