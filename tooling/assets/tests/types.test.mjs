import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { demoRepo } from './support/repo.mjs';

/** A probe module that uses the generated types, one wrong use marked by its comment. */
const PROBE = [
  "import { catalog, type FontId, type GroupId, type ImageId, type SoundId } from './assets.gen.ts';",
  "const image: ImageId = 'faces';",
  "const sound: SoundId = 'coin';",
  "const font: FontId = 'plain';",
  "const group: GroupId = 'farm';",
  'export const used = [image, sound, font, group, catalog.entries.pony.kind, catalog.groups.boot.length];',
  "export const wrong: ImageId = 'farm'; // not a picture",
  '',
].join('\n');

/** The diagnostics of the probe compiled against the real @kiln/assets, as [line, code]. */
function probeDiagnostics(game) {
  const probe = join(game, 'src', 'probe.ts');
  writeFileSync(probe, PROBE);
  const program = ts.createProgram([probe], {
    strict: true,
    noEmit: true,
    noUncheckedIndexedAccess: true,
    verbatimModuleSyntax: true,
    allowImportingTsExtensions: true,
    resolveJsonModule: true,
    skipLibCheck: true,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
    types: [],
  });
  return ts
    .getPreEmitDiagnostics(program)
    .map((diagnostic) => [
      diagnostic.file?.fileName.endsWith('probe.ts') &&
        diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start ?? 0)
          .line + 1,
      diagnostic.code,
    ]);
}

void test('the generated assets.gen.ts types each id by kind against the real @kiln/assets, and refuses a sound id where a picture id goes', (t) => {
  const repo = demoRepo(t);
  repo.linkPackages();
  assert.equal(repo.run().status, 0);
  assert.deepEqual(probeDiagnostics(repo.game), [[7, 2322]]);
});

void test('the generated assets.gen.ts stays within 30 lines whatever the catalog holds, and imports @kiln/assets by its entry', (t) => {
  const repo = demoRepo(t);
  repo.run();
  const lines = repo.generated('assets.gen.ts').split('\n');
  assert.equal(lines.length <= 30, true);
  assert.equal(
    lines.filter((line) => line.startsWith('import ')).join('\n'),
    [
      "import { defineCatalog } from '../../../packages/assets/src/index.ts';",
      "import data from './assets.gen.json' with { type: 'json' };",
    ].join('\n'),
  );
});
