import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/** Never reuse an output tree, even for two captures begun in the same millisecond. */
export function benchDirectory(label, created = new Date().toISOString()) {
  const root = resolve('output/bench-fury');
  mkdirSync(root, { recursive: true });
  return mkdtempSync(
    join(root, label + '-' + created.replaceAll(':', '-') + '-'),
  );
}

/** Keep each raw observation and its aggregate as a separate immutable result. */
export function writeBench(dir, name, value) {
  writeFileSync(
    join(dir, name + '.json'),
    JSON.stringify(value, null, 2) + '\n',
    { flag: 'wx' },
  );
}
