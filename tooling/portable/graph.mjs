import { eventsOf, actionsOf } from './signatures.mjs';
import { compareText } from './source.mjs';
import { owner, location, inspectOperations } from './operations.mjs';
import { relativeModule, local, repo, file, read } from './source.mjs';

const ts = local('typescript');
const simRoot = 'games/fury/src/sim/';
const entry = simRoot + 'def.ts';
const publicCore = 'packages/core/src/index.ts';
const allowedCore = new Set(['dmath', 'ease', 'random', 'stream']);
const coreRuntime =
  /^packages\/core\/src\/(?:dmath(?:\/[^/]+)?|ease|random)\.ts$/;
function compiler(overlays, types) {
  const spec = read('pnpm-workspace.yaml').match(/^\s+typescript: (\S+)/m)?.[1];
  if (ts.version !== spec)
    throw new Error(
      'compiler ' + ts.version + ' differs from workspace ' + spec,
    );

  const tsconfig = file('games/fury/tsconfig.sim.json');
  const config = ts.getParsedCommandLineOfConfigFile(tsconfig, {}, ts.sys);
  const options = {
    ...config.options,
    noEmit: !types,
    declaration: types,
    emitDeclarationOnly: types,
    outDir: file('portable-declarations'),
    composite: false,
    rootDir: repo,
  };
  const host = ts.createCompilerHost(options);
  const get = host.readFile;
  host.readFile = (path) => overlays[relativeModule(repo, path)] ?? get(path);
  const program = ts.createProgram([file(entry)], options, host);
  const checker = program.getTypeChecker();
  const source = (name) => program.getSourceFile(file(name));
  const resolve = (spec, name) => {
    const resolution = ts.resolveModuleName(
      spec,
      file(name),
      options,
      host,
    ).resolvedModule;
    if (!resolution) return null;
    return relativeModule(repo, resolution.resolvedFileName);
  };
  return { source, resolve, checker, program, options };
}

function moduleSymbols(statement) {
  if (ts.isImportDeclaration(statement)) {
    const clause = statement.importClause;
    const bindings = clause?.namedBindings;
    if (!clause || clause.name || !bindings || !ts.isNamedImports(bindings))
      return [];
    return bindings.elements.map((part) => ({
      id: part.name,
      symbol: (part.propertyName ?? part.name).text,
      typeOnly: clause.isTypeOnly || part.isTypeOnly,
    }));
  }
  const clause = statement.exportClause;
  if (!clause || !ts.isNamedExports(clause)) return [];
  return clause.elements.map((part) => ({
    id: part.name,
    symbol: (part.propertyName ?? part.name).text,
    typeOnly: statement.isTypeOnly || part.isTypeOnly,
  }));
}

function coreBinding(id, symbol, ctx) {
  const { checker, fail, coreValues, coreAliases, follow } = ctx;
  const alias = checker.getSymbolAtLocation(id);
  if (!allowedCore.has(symbol) || !alias)
    return fail(id, 'unapproved core export ' + symbol);
  const actual = checker.getAliasedSymbol(alias).valueDeclaration;
  if (!actual) return fail(id, 'no executable definition for ' + symbol);
  coreValues.add(symbol);
  coreAliases.set(alias, symbol);
  follow(id, location(actual).file, symbol);
}

function typeBinding(target, spec, id, symbol, ctx) {
  const allowed =
    target &&
    (target.startsWith(simRoot) ||
      target === publicCore ||
      coreRuntime.test(target));
  if (!allowed)
    return ctx.fail(id, 'unapproved type dependency ' + spec + '#' + symbol);
  ctx.typeOnly.push({ from: ctx.name, to: target, symbol });
}

function runtimeBinding(target, spec, id, symbol, ctx) {
  const { name, checker, drawAliases, fail, follow } = ctx;
  if (!target)
    return fail(id, 'unresolved runtime import ' + spec + '#' + symbol);
  if (target === simRoot + 'draws.ts' && symbol === 'draws')
    drawAliases.add(checker.getSymbolAtLocation(id));
  if (target === publicCore) return coreBinding(id, symbol, ctx);
  if (name.startsWith(simRoot) && !target.startsWith(simRoot))
    return fail(id, 'unapproved direct dependency ' + target + '#' + symbol);
  follow(id, target, symbol);
}

function inspectImport(item, ctx) {
  if (ts.isImportEqualsDeclaration(item))
    return ctx.fail(item, 'unsupported import equals');
  if (
    !(ts.isImportDeclaration(item) || ts.isExportDeclaration(item)) ||
    !item.moduleSpecifier
  )
    return;
  const spec = item.moduleSpecifier.text;
  const symbols = moduleSymbols(item);
  const target = ctx.resolve(spec, ctx.name);
  if (!symbols.length) return ctx.fail(item, 'unclassified import ' + spec);
  for (const { id, symbol, typeOnly } of symbols) {
    if (typeOnly) typeBinding(target, spec, id, symbol, ctx);
    else runtimeBinding(target, spec, id, symbol, ctx);
  }
}

function importsOf(sf, ctx) {
  for (const item of sf.statements) inspectImport(item, ctx);
}

function diagnostic(d) {
  const sf = d.file;
  const where =
    sf && d.start !== undefined
      ? sf.getLineAndCharacterOfPosition(d.start)
      : null;
  return {
    file: sf ? relativeModule(repo, sf.fileName) : 'program',
    line: where ? where.line + 1 : null,
    problem:
      'TS' + d.code + ' ' + ts.flattenDiagnosticMessageText(d.messageText, ' '),
  };
}

function declarationWriter(options, declarations) {
  return (path, text, _bom, _error, inputs) => {
    const name = relativeModule(options.outDir, path);
    if (
      !name.endsWith('.d.ts') ||
      name.startsWith('..') ||
      inputs?.length !== 1
    )
      throw Error('unexpected declaration ' + name);
    const input = relativeModule(repo, inputs[0].fileName);
    if (!(input.startsWith(simRoot) || input.startsWith('packages/core/src/')))
      throw Error('unexpected type source ' + input);
    declarations.set(name, { input, text });
  };
}

function declare(program, options, types, violations) {
  const declarations = new Map();
  if (!types || violations.length) return declarations;
  const checked = [
    ...program.getOptionsDiagnostics(),
    ...program.getSyntacticDiagnostics(),
    ...program.getSemanticDiagnostics(),
  ];
  const emitted = program.emit(
    undefined,
    declarationWriter(options, declarations),
    undefined,
    true,
  );
  violations.push(...[...checked, ...emitted.diagnostics].map(diagnostic));
  if (emitted.emitSkipped || !declarations.size)
    violations.push({ problem: 'declaration emit skipped' });
  return declarations;
}

function isRuntime(to) {
  return to && (to.startsWith(simRoot) || coreRuntime.test(to));
}

function followImport(chain, queue, edges, fail) {
  const name = chain.at(-1);
  return (node, to, symbol) => {
    if (!isRuntime(to)) {
      fail(node, 'unapproved target ' + String(to) + '#' + symbol);
      return;
    }
    const statement = ts.findAncestor(
      node,
      (n) => ts.isImportDeclaration(n) || ts.isExportDeclaration(n),
    );
    edges.push({
      from: name,
      to,
      symbol,
      local: node.text,
      spec: statement.moduleSpecifier.text,
    });
    queue.push([...chain, to]);
  };
}

/** Check every transitive import, preserving type and value ownership. */
export function sourceGraph(overlays = {}, types = false) {
  const { source, resolve, checker, program, options } = compiler(
    overlays,
    types,
  );
  const coreValues = new Set(),
    coreMembers = new Set(),
    typeOnly = [],
    runtime = new Set(),
    edges = [],
    violations = [],
    streams = [],
    risks = [];
  const queue = [[entry]];
  const sim = requireFury(source, checker);
  while (queue.length) {
    const chain = queue.shift();
    const name = chain.at(-1);
    if (runtime.has(name)) continue;
    runtime.add(name);
    const sf = source(name);
    if (!sf) throw new Error('missing source ' + name);
    const fail = (node, problem) =>
      violations.push({
        ...location(node),
        symbol: owner(node),
        problem,
        chain,
      });
    const coreAliases = new Map();
    const drawAliases = new Set();
    const follow = followImport(chain, queue, edges, fail);
    importsOf(sf, {
      name,
      fail,
      resolve,
      checker,
      typeOnly,
      drawAliases,
      coreValues,
      coreAliases,
      follow,
    });
    inspectOperations(sf, {
      checker,
      fail,
      drawAliases,
      coreAliases,
      streams,
      coreMembers,
      risks,
    });
  }
  const order = (items) => [...items].sort(compareText);
  const declarations = declare(program, options, types, violations);
  const eventVariants = eventsOf(source(simRoot + 'types/types.ts'), checker);
  return {
    declarations,
    entry: entry + '#furySim',
    compiler: ts.version,
    events: [...new Set(eventVariants.map((row) => row.type))].sort(
      compareText,
    ),
    eventVariants,
    actions: actionsOf(sim, checker),
    streams,
    runtime: order(runtime),
    edges,
    typeOnly,
    coreValues: order(coreValues),
    coreMembers: order(coreMembers),
    risks,
    violations,
  };
}

function requireFury(source, checker) {
  const sim = source(entry);
  const root = checker
    .getExportsOfModule(checker.getSymbolAtLocation(sim))
    .find((sym) => sym.name === 'furySim');
  if (!root?.valueDeclaration) throw new Error('missing executable furySim');
  return sim;
}
