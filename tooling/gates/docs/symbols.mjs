/**
 * Resolves the symbol references agent docs and [AGENT FIX] messages make:
 * `@kiln/<pkg>#Symbol` (or `@game/<g>#Symbol`) through the package's
 * package.json entry, and `<path>.ts#Symbol` through that module, both with
 * the TypeScript checker, so a name re-exported through `export *` counts.
 * `Symbol.member` also needs the member on the symbol's type.
 */

import { existsSync, globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { readManifest } from '../roots.mjs';

/** Files a `path#Symbol` anchor is resolved in. */
export const CODE_FILE = /\.(?:ts|tsx|mts|js|jsx|mjs)$/;

const OPTIONS = {
  allowJs: true,
  allowImportingTsExtensions: true,
  jsx: ts.JsxEmit.ReactJSX,
  lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  noEmit: true,
  resolveJsonModule: true,
  skipLibCheck: true,
  target: ts.ScriptTarget.ES2022,
  types: [],
};

/**
 * Libraries export their root. Each private app has a declared launch entry.
 */
export function workspaceEntries(root) {
  const entries = new Map();
  for (const manifest of globSync('{packages,games}/*/package.json', {
    cwd: root,
  })) {
    const { name, exports } = JSON.parse(
      readFileSync(join(root, manifest), 'utf8'),
    );
    const entry = typeof exports === 'string' ? exports : exports?.['.'];
    if (typeof name === 'string' && typeof entry === 'string')
      entries.set(name, join(manifest, '..', entry));
  }
  addLaunchers(root, entries);
  return entries;
}

/** App launchers can be referenced without exposing their modules to other packages. */
function addLaunchers(root, entries) {
  for (const [slug, app] of Object.entries(readManifest(root).apps ?? {})) {
    const dir = join('apps', slug);
    const file = join(root, dir, 'package.json');
    if (!existsSync(file)) continue;
    const { name } = JSON.parse(readFileSync(file, 'utf8'));
    if (name === '@app/' + slug) entries.set(name, join(dir, app.entry));
  }
}

/**
 * Why each reference does not resolve, or null when it does. A reference is
 * {module, symbol}: the repo path of a module and `Name` or `Name.member`.
 */
export function unresolvedSymbols(root, references) {
  const modules = [...new Set(references.map((ref) => ref.module))].filter(
    (path) => existsSync(join(root, path)),
  );
  const exported = new Map();
  const program = ts.createProgram(
    modules.map((path) => join(root, path)),
    OPTIONS,
  );
  const checker = program.getTypeChecker();
  for (const path of modules)
    exported.set(path, moduleExports(program, checker, join(root, path)));
  return references.map((ref) =>
    exported.has(ref.module)
      ? reasonFor(checker, exported.get(ref.module), ref)
      : `${ref.module} does not exist`,
  );
}

/** The exports of one module by name, `export *` included. */
function moduleExports(program, checker, path) {
  const source = program.getSourceFile(path);
  const symbol = source && checker.getSymbolAtLocation(source);
  if (!symbol) return new Map();
  return new Map(
    checker.getExportsOfModule(symbol).map((entry) => [entry.name, entry]),
  );
}

/** Why one reference misses, or null. */
function reasonFor(checker, exports, { module, symbol }) {
  const [head, member] = symbol.split('.');
  const found = exports.get(head);
  if (!found) return `${module} does not export \`${head}\``;
  if (member === undefined || hasMember(checker, found, member)) return null;
  return `\`${head}\` (exported by ${module}) has no member \`${member}\``;
}

/** True when the symbol's value or declared type has the member. */
function hasMember(checker, symbol, member) {
  const target =
    symbol.flags & ts.SymbolFlags.Alias
      ? checker.getAliasedSymbol(symbol)
      : symbol;
  const declaration = target.valueDeclaration ?? target.declarations?.[0];
  const types = [checker.getDeclaredTypeOfSymbol(target)];
  if (declaration)
    types.push(checker.getTypeOfSymbolAtLocation(target, declaration));
  return types.some((type) => checker.getPropertyOfType(type, member));
}
