import { relativeModule, local, repo } from './source.mjs';
const ts = local('typescript');
/** Name the top-level declaration containing the reported operation. */
export function owner(node) {
  let name = '<module>';
  for (let item = node; item && !ts.isSourceFile(item); item = item.parent) {
    if (
      (ts.isFunctionDeclaration(item) ||
        ts.isVariableDeclaration(item) ||
        ts.isClassDeclaration(item)) &&
      item.name
    )
      name = item.name.getText();
  }
  return name;
}

/** Point projection errors back to the authored source. */
export function location(node) {
  const sf = node.getSourceFile();
  const { line, character } = sf.getLineAndCharacterOfPosition(node.getStart());
  return {
    file: relativeModule(repo, sf.fileName),
    line: line + 1,
    column: character + 1,
  };
}

const forbidden = new Set([
  'window',
  'document',
  'globalThis',
  'navigator',
  'Date',
  'performance',
  'crypto',
  'fetch',
  'setTimeout',
  'setInterval',
  'requestAnimationFrame',
  'require',
  'process',
  'Buffer',
  'eval',
  'Function',
  'WebAssembly',
]);
const builtins = new Set([
  'Object',
  'Math',
  'Number',
  'String',
  'Array',
  'JSON',
  'Reflect',
]);
const methods = new Set([
  'sort',
  'indexOf',
  'includes',
  'flatMap',
  'splice',
  'shift',
  'unshift',
  'slice',
  'at',
  'some',
  'every',
  'find',
  'findIndex',
  'charCodeAt',
  'codePointAt',
  'split',
  'exec',
  'replace',
  'match',
  'reduce',
  'push',
  'pop',
  'map',
  'filter',
  'forEach',
  'toString',
  'padStart',
  'join',
]);
const binary = new Set(['%', '%=', '>>>', '=', '^', '^=', '|', '&', '??']);
const mathAllowed = new Set([
  'abs',
  'ceil',
  'floor',
  'round',
  'trunc',
  'sign',
  'sqrt',
  'min',
  'max',
  'imul',
  'fround',
  'clz32',
  'PI',
]);

function callName(callee) {
  if (ts.isPropertyAccessExpression(callee)) {
    const receiver = callee.expression.getText();
    if (builtins.has(receiver)) return receiver + '.' + callee.name.text;
    if (methods.has(callee.name.text)) return '.' + callee.name.text;
  }
  if (ts.isIdentifier(callee) && builtins.has(callee.text))
    return callee.text + '()';
  return null;
}
function operator(node) {
  if (ts.isRegularExpressionLiteral(node)) return 'RegExp';
  if (ts.isDeleteExpression(node)) return 'delete';
  if (ts.isNewExpression(node)) return 'new ' + node.expression.getText();
  if (ts.isSpreadAssignment(node)) return 'object spread';
  if (ts.isSpreadElement(node)) return 'list spread';
  if (ts.isCallExpression(node)) return callName(node.expression);
  return ts.isBinaryExpression(node) ? binaryOperator(node) : null;
}

function binaryOperator(node) {
  const op = node.operatorToken.getText();
  if (op !== '=') return binary.has(op) ? op : null;
  return ts.isPropertyAccessExpression(node.left) &&
    node.left.name.text === 'length'
    ? 'length assignment'
    : null;
}

function checkGlobal(node, { checker, fail }) {
  const symbol = checker.getSymbolAtLocation(node);
  if (
    forbidden.has(node.text) &&
    (!symbol || symbol.valueDeclaration?.getSourceFile().isDeclarationFile)
  )
    fail(node, 'forbidden global ' + node.text);
  if (!builtins.has(node.text)) return;
  if (ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)
    return;
  if (symbol?.declarations?.some((d) => !d.getSourceFile().isDeclarationFile))
    fail(node, 'shadowed primitive ' + node.text);
}

function checkMethod(node, { checker, fail }) {
  const member = node.expression.name;
  if (!methods.has(member.text) && member.text !== 'entries') return;
  const selected = checker.getResolvedSignature(node)?.declaration;
  if (selected && !selected.getSourceFile().isDeclarationFile)
    fail(member, 'custom method is not a primitive ' + member.text);
}

function checkCall(node, ctx) {
  const { checker, fail, drawAliases, streams } = ctx;
  if (node.expression.kind === ts.SyntaxKind.ImportKeyword)
    fail(node, 'dynamic import');
  if (ts.isPropertyAccessExpression(node.expression)) checkMethod(node, ctx);
  if (
    !ts.isIdentifier(node.expression) ||
    !drawAliases.has(checker.getSymbolAtLocation(node.expression))
  )
    return;
  const [seed, label, ...keys] = node.arguments;
  if (!seed || !label || !ts.isStringLiteral(label))
    return fail(node, 'unregistered stream key');
  streams.push({
    ...location(node),
    symbol: owner(node),
    label: label.text,
    seed: seed.getText(),
    keys: keys.map((k) => k.getText()),
  });
}

function checkMember(node, { checker, fail, coreAliases, coreMembers }) {
  const base = checker.getSymbolAtLocation(node.expression);
  if (
    base?.name === 'Math' &&
    base.valueDeclaration?.getSourceFile().isDeclarationFile &&
    !mathAllowed.has(node.name.text)
  )
    fail(node, 'forbidden Math.' + node.name.text);
  if (coreAliases.has(base))
    coreMembers.add(coreAliases.get(base) + '.' + node.name.text);
}
function skip(node) {
  return (
    ts.isTypeNode(node) ||
    ts.isInterfaceDeclaration(node) ||
    ts.isImportDeclaration(node) ||
    ts.isExportDeclaration(node)
  );
}
function inspect(node, ctx) {
  if (ts.isIdentifier(node)) checkGlobal(node, ctx);
  if (ts.isCallExpression(node)) checkCall(node, ctx);
  if (ts.isPropertyAccessExpression(node)) checkMember(node, ctx);
  const op = operator(node);
  if (op) ctx.risks.push({ ...location(node), symbol: owner(node), op });
}

/** Record stream keys and reject operations outside the portable subset. */
export function inspectOperations(sf, ctx) {
  function walk(node) {
    if (skip(node)) return;
    inspect(node, ctx);
    ts.forEachChild(node, walk);
  }
  walk(sf);
}
