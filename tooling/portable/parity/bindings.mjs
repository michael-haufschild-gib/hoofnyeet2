import {
  ts,
  localName,
  quote,
  moduleName,
  names,
  isExported,
  refuse,
} from './names.mjs';

/** Top-level locals that need hoisting before functions are lowered. */
export const declNames = (s) =>
  ts.isVariableStatement(s)
    ? s.declarationList.declarations.flatMap((d) => names(d.name))
    : ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s)
      ? [s.name.text]
      : [];

function edgeFor(statement, item, edges) {
  const symbol = (item.propertyName ?? item.name).text;
  return edges.find(
    (e) =>
      e.symbol === symbol &&
      e.local === item.name.text &&
      e.spec === statement.moduleSpecifier.text,
  );
}

function binding(statement, item, edges) {
  const name = (item.propertyName ?? item.name).text;
  if (!statement.moduleSpecifier) return localName(name);
  const edge = edgeFor(statement, item, edges);
  if (!edge)
    refuse(
      item,
      ts.isImportDeclaration(statement)
        ? 'missing runtime import'
        : 'missing runtime re-export',
    );
  return 'require("./' + moduleName(edge.to) + '")[' + quote(name) + ']';
}

function importBindings(statement, edges, imports) {
  const bindings = statement.importClause?.namedBindings;
  if (!bindings || !ts.isNamedImports(bindings))
    refuse(statement, 'expected named imports');
  for (const item of bindings.elements) {
    if (item.isTypeOnly) continue;
    imports.push(
      'local ' +
        localName(item.name.text) +
        ' = ' +
        binding(statement, item, edges),
    );
  }
}

function exportBindings(statement, exposed, edges) {
  if (!statement.exportClause || !ts.isNamedExports(statement.exportClause))
    refuse(statement, 'expected named exports');
  for (const item of statement.exportClause.elements) {
    if (item.isTypeOnly) continue;
    exposed.push(
      '[' + quote(item.name.text) + ']=' + binding(statement, item, edges),
    );
  }
}

function exportBinding(name) {
  return '[' + quote(name) + ']=' + localName(name);
}

/** Each require must have one checked value edge. Preserve alias direction. */
export function links(statements, edges) {
  const imports = ['local J = require("./js")'];
  const exposed = [];
  for (const n of statements) {
    if (ts.isImportDeclaration(n) && !n.importClause?.isTypeOnly)
      importBindings(n, edges, imports);
    if (isExported(n)) exposed.push(...declNames(n).map(exportBinding));
    if (ts.isExportDeclaration(n) && !n.isTypeOnly)
      exportBindings(n, exposed, edges);
  }
  return { imports, exposed };
}

function returns(node) {
  if (!node) return false;
  if (ts.isBlock(node)) return returns(node.statements.at(-1));
  return ts.isReturnStatement(node) || ts.isThrowStatement(node);
}

function checkBreak(node) {
  if (ts.isBreakStatement(node))
    refuse(node, 'conditional or labelled switch break');
  if (
    ts.isIterationStatement(node, false) ||
    ts.isSwitchStatement(node) ||
    ts.isFunctionLike(node)
  )
    return;
  ts.forEachChild(node, checkBreak);
}

function switchBody(clause, last) {
  const body = clause.statements.slice();
  const tail = body.at(-1);
  if (tail && ts.isBreakStatement(tail) && !tail.label) body.pop();
  else if (!last && !returns(tail))
    refuse(clause, 'nonempty switch fallthrough');
  for (const item of body) checkBreak(item);
  return body;
}

function takeLabel(clause, labels, last, groupCount) {
  if (ts.isCaseClause(clause)) labels.push(clause.expression);
  else if (!last || !groupCount || labels.length)
    refuse(clause, 'ambiguous switch default');
}

/** Group adjacent case labels and consume only the switch's own terminal break. */
export function switchCases(node) {
  const cases = node.caseBlock.clauses;
  const labels = [];
  const groups = [];
  for (const [i, clause] of cases.entries()) {
    const last = i === cases.length - 1;
    takeLabel(clause, labels, last, groups.length);
    if (!clause.statements.length && !last) continue;
    groups.push({ labels: labels.splice(0), body: switchBody(clause, last) });
  }
  if (!groups.length) refuse(node, 'empty switch');
  return groups;
}
