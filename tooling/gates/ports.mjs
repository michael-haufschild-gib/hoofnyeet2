/**
 * port-has-fake: every `*Port` interface a package exports from its entry
 * has a fake that @kiln/testkit exports from its entry
 * (packages/testkit/src/index.ts), in the same change, so tests drive the
 * code that takes the port through the public testkit, without the device
 * behind it. A fake is an exported class whose instances are assignable to
 * the port (whether or not it says `implements`), an exported class that
 * `implements` the port or an interface extending it, or an exported
 * function or const declared to return or hold the port type. Both entries
 * are resolved with the TypeScript checker, so `export *` counts.
 */

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const PORT = /Port$/;
const TESTKIT_ENTRY = 'packages/testkit/src/index.ts';
const OPTIONS = {
  allowImportingTsExtensions: true,
  lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  noEmit: true,
  skipLibCheck: true,
  target: ts.ScriptTarget.ES2022,
  types: [],
};

/** One [AGENT FIX] line per exported port without a fake the testkit exports. */
export function portProblems(root, manifest) {
  const entries = Object.keys(manifest.packages)
    .filter((name) => name !== 'testkit')
    .map((name) => [name, join(root, `packages/${name}/src/index.ts`)])
    .filter(([, path]) => existsSync(path));
  const testkit = join(root, TESTKIT_ENTRY);
  const program = ts.createProgram(
    [
      ...entries.map(([, path]) => path),
      ...(existsSync(testkit) ? [testkit] : []),
    ],
    OPTIONS,
  );
  const checker = program.getTypeChecker();
  const ports = entries.flatMap(([name, path]) =>
    exportedSymbols(program, checker, path)
      .filter(
        (symbol) =>
          symbol.flags & ts.SymbolFlags.Interface && PORT.test(symbol.name),
      )
      .map((symbol) => ({ name, symbol })),
  );
  if (ports.length === 0) return [];
  const fakes = exportedSymbols(program, checker, testkit);
  const named = namedInterfaces(checker, fakes);
  const classes = fakes
    .filter((symbol) => symbol.flags & ts.SymbolFlags.Class)
    .map((symbol) => checker.getDeclaredTypeOfSymbol(symbol));
  return ports
    .filter(
      (port) =>
        !named.has(port.symbol) &&
        !classes.some((type) =>
          checker.isTypeAssignableTo(
            type,
            checker.getDeclaredTypeOfSymbol(port.symbol),
          ),
        ),
    )
    .map(
      ({ name, symbol }) =>
        `[AGENT FIX]: @kiln/${name} exports ${symbol.name}, but @kiln/testkit (${TESTKIT_ENTRY}) exports no fake for it. Add a class that implements ${symbol.name} (a ManualClock for a ClockPort) in packages/testkit/src and export it from that entry in the same change, so tests drive the code that takes the port through @kiln/testkit.`,
    );
}

/** The symbols one entry module exports, aliases resolved; none when it is absent. */
function exportedSymbols(program, checker, path) {
  const source = program.getSourceFile(path);
  const module = source && checker.getSymbolAtLocation(source);
  if (!module) return [];
  return checker
    .getExportsOfModule(module)
    .map((symbol) =>
      symbol.flags & ts.SymbolFlags.Alias
        ? checker.getAliasedSymbol(symbol)
        : symbol,
    );
}

/** Every interface an exported fake implements, returns or holds, with its bases. */
function namedInterfaces(checker, fakes) {
  const faked = new Set();
  const add = (type) => {
    const symbol = type.aliasSymbol ?? type.target?.symbol ?? type.symbol;
    if (!symbol || faked.has(symbol)) return;
    faked.add(symbol);
    const declared = checker.getDeclaredTypeOfSymbol(symbol);
    if (declared.isClassOrInterface())
      checker.getBaseTypes(declared).forEach(add);
  };
  for (const symbol of fakes)
    for (const declaration of symbol.declarations ?? [])
      declaredTypeNodes(declaration).forEach((node) =>
        add(checker.getTypeAtLocation(node)),
      );
  return faked;
}

/** A class's implements clauses, or a function's or const's declared type. */
function declaredTypeNodes(node) {
  if (ts.isClassLike(node))
    return (node.heritageClauses ?? [])
      .filter((clause) => clause.token === ts.SyntaxKind.ImplementsKeyword)
      .flatMap((clause) => clause.types);
  const typed = ts.isFunctionLike(node) || ts.isVariableDeclaration(node);
  return typed && node.type ? [node.type] : [];
}
