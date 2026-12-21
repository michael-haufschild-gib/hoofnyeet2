import { readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, sep } from 'node:path';
import { format } from 'node:util';

/** Resolve the workspace selected by the package command. */
export const repo = realpathSync(process.cwd());
/** Imports, receipts and Luau module names always use forward slashes. */
export const relativeModule = (base, path) =>
  relative(base, path).split(sep).join('/');
/** Resolve a repository-relative path shared by the projector and the test driver. */
export const file = (path) => join(repo, path);
/** Read authored UTF-8 source for the TypeScript projector. */
export const read = (path) => readFileSync(file(path), 'utf8');
/** Parse a checked-in fixture or repository configuration file. */
export const data = (path) => JSON.parse(read(path));
/** Load exactly the compiler and tooling selected by this workspace. */
export const local = createRequire(file('package.json'));
/** Keep ordinal JS order across launch locales, including uppercase and punctuation. */
export const compareText = (left, right) =>
  left === right ? 0 : left < right ? -1 : 1;
/** Print one readable line of progress from a long offline comparison. */
export function writeSummary(...values) {
  process.stdout.write(format(...values) + '\n');
}
