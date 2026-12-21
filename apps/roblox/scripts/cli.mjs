import { writeSummary } from '../../../tooling/portable/source.mjs';
import { tree, home, app, digest, pretty } from './sources.mjs';
import { compile } from './lower.mjs';
import { mkdirSync, cpSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Materialize the shared runtime and local-only modules for the independent Luau CLI. */
export function cli() {
  const { files, report } = tree();
  const { entries } = compile(files);
  writeFileSync(
    join(home, 'work/revision.luau'),
    'return {rules=' +
      report.stamp.declared +
      ',saveVersion=' +
      report.stamp.saveVersion +
      '}\n',
  );
  const dest = join(home, 'work/cli');
  const shared = join(dest, 'Fury/shared');
  mkdirSync(shared, { recursive: true });
  const src = join(app, 'src/ReplicatedStorage/Fury');
  cpSync(src, join(dest, 'Fury'), { recursive: true });
  cpSync(join(app, 'src/ServerScriptService/Server'), join(dest, 'Server'), {
    recursive: true,
  });
  for (const item of entries) files.set(item.name + '.luau', item.text);
  for (const [name, text] of files) writeFileSync(join(shared, name), text);
  writeFileSync(
    join(home, 'work/portable.json'),
    pretty({
      graphDigest: report.graphDigest,
      rules: report.stamp.declared,
      modules: entries.map(projectedSource),
      files: [...files].map(([name, text]) => [name, digest(text)]),
    }),
  );
  return dest;
}
if (process.argv[1] === import.meta.filename) writeSummary(cli());

function projectedSource(entry) {
  const { name, source, digest, outputDigest, map, deps } = entry;
  return { name, source, digest, outputDigest, map, deps };
}
