import { declNames, links, switchCases } from './bindings.mjs';
import { Expressions } from './expressions.mjs';
import {
  ts,
  K,
  generator,
  localName,
  location,
  names,
  refuse,
} from './names.mjs';

const erased = new Set([
  K.TypeAliasDeclaration,
  K.InterfaceDeclaration,
  K.ImportDeclaration,
  K.ExportDeclaration,
  K.EmptyStatement,
]);
const clean = (rows) => rows.filter(Boolean).join('\n');
/** Lower the checked declarations and control flow of one source file. */
export class Module extends Expressions {
  constructor(path, text, graph) {
    super();
    this.file = ts.createSourceFile(
      path,
      text,
      ts.ScriptTarget.ESNext,
      true,
      path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    );
    this.edges = graph.edges.filter((row) => row.from === path);
    this.sourceMap = [];
    this.orderedBindings = new Set();
    const visit = (n) => {
      if (
        ts.isCallExpression(n) &&
        ['Object.values', 'Object.keys'].includes(n.expression.getText())
      ) {
        if (!ts.isIdentifier(n.arguments[0]))
          refuse(n, 'enumerated object must have a binding');
        this.orderedBindings.add(n.arguments[0].text);
      }
      ts.forEachChild(n, visit);
    };
    visit(this.file);
  }
  assign(n) {
    const op = n.operatorToken.getText(),
      left = this.expr(n.left),
      right = this.expr(n.right);
    if (op === '=') return this.write(n.left, right);
    if (op === '+=')
      return this.write(n.left, 'J.add(' + left + ',' + right + ')');
    if (op === '*=' || op === '-=')
      return this.write(n.left, left + ' ' + op[0] + ' (' + right + ')');
    if (op === '^=')
      return this.write(
        n.left,
        'J.signed(bit32.bxor(' + left + ',' + right + '))',
      );
    if (op === '||=' || op === '??=')
      return (
        'if ' +
        (op === '||=' ? 'not J.truth(' : 'J.nilish(') +
        left +
        ') then ' +
        this.write(n.left, right) +
        ' end'
      );
    refuse(n, 'unsupported assignment');
  }
  write(target, value) {
    if (ts.isElementAccessExpression(target))
      return (
        'J.set(' +
        this.expr(target.expression) +
        ',' +
        this.expr(target.argumentExpression) +
        ',' +
        value +
        ')'
      );
    if (ts.isPropertyAccessExpression(target) && target.name.text === 'length')
      return 'J.resize(' + this.expr(target.expression) + ',' + value + ')';
    if (ts.isIdentifier(target) || ts.isPropertyAccessExpression(target))
      return this.expr(target) + ' = ' + value;
    refuse(target, 'unsupported assignment target');
  }
  expressionStatement(n) {
    if (
      ts.isBinaryExpression(n) &&
      ['=', '+=', '-=', '*=', '||=', '??=', '^='].includes(
        n.operatorToken.getText(),
      )
    )
      return this.assign(n);
    if (ts.isDeleteExpression(n)) return this.write(n.expression, 'nil');
    if (ts.isPostfixUnaryExpression(n))
      return this.write(
        n.operand,
        this.expr(n.operand) +
          (n.operator === K.PlusPlusToken ? ' + 1' : ' - 1'),
      );
    if (ts.isCallExpression(n) && !ts.isOptionalChain(n)) return this.expr(n);
    return 'do local discarded = ' + this.expr(n) + ' end';
  }
  bindingKey(pattern, node, idx) {
    return ts.isArrayBindingPattern(pattern)
      ? String(idx)
      : this.key(node.propertyName ?? node.name);
  }
  bind(pattern, value) {
    if (ts.isIdentifier(pattern))
      return localName(pattern.text) + ' = ' + value;
    const tmp = this.tmp(),
      result = ['local ' + tmp + ' = ' + value];
    for (const [idx, node] of pattern.elements.entries()) {
      if (ts.isOmittedExpression(node)) continue;
      if (node.dotDotDotToken) refuse(node, 'rest binding');
      const key = this.bindingKey(pattern, node, idx);
      const expression = tmp + '[' + key + ']';
      result.push(this.bind(node.name, expression));
      if (node.initializer)
        result.push(this.fallback(this.expr(node.name), node.initializer));
    }
    return clean(result);
  }
  fallback(name, initializer) {
    return (
      'if ' +
      name +
      ' == nil then ' +
      name +
      ' = ' +
      this.expr(initializer) +
      ' end'
    );
  }
  parameter(p, params, prefix) {
    if (p.dotDotDotToken) {
      params.push('...');
      prefix.push('local ' + localName(p.name.text) + ' = J.args(...)');
      return;
    }
    const name = ts.isIdentifier(p.name) ? localName(p.name.text) : this.tmp();
    params.push(name);
    if (p.initializer) prefix.push(this.fallback(name, p.initializer));
    if (!ts.isIdentifier(p.name)) prefix.push(this.bind(p.name, name));
  }
  initialize(n, prefix) {
    prefix.push('local self = {}');
    for (const member of n.parent.members) {
      if (ts.isPropertyDeclaration(member) && member.initializer)
        prefix.push(
          'self[' +
            this.key(member.name) +
            '] = ' +
            this.expr(member.initializer),
        );
      if (ts.isMethodDeclaration(member))
        prefix.push('self[' + this.key(member.name) + '] = ' + this.fn(member));
    }
  }
  fn(n, asConstructor = false) {
    const params = [],
      prefix = [];
    const detected = n.parameters.flatMap((p) =>
      ts.isIdentifier(p.name) ? [] : names(p.name),
    );
    if (detected.length)
      prefix.push('local ' + detected.map(localName).join(','));
    for (const p of n.parameters) this.parameter(p, params, prefix);
    if (asConstructor) this.initialize(n, prefix);
    if (!n.body) refuse(n, 'missing implementation');
    const body = ts.isBlock(n.body)
      ? this.block(n.body.statements)
      : 'return ' + this.expr(n.body);
    return clean([
      'function(' + params.join(',') + ')',
      ...prefix,
      body,
      asConstructor ? 'return self' : '',
      'end',
    ]);
  }
  decl(list) {
    return clean(
      list.declarations.map((n) =>
        n.initializer ? this.bind(n.name, this.expr(n.initializer)) : '',
      ),
    );
  }
  block(statements, increment = '', moduleTop = false) {
    const declared = [...new Set([...statements].flatMap(declNames))];
    const hoisted = statements.filter((s) => ts.isFunctionDeclaration(s));
    const result = declared.length
      ? ['local ' + declared.map(localName).join(',')]
      : [];
    for (const n of [
      ...hoisted,
      ...statements.filter((s) => !ts.isFunctionDeclaration(s)),
    ]) {
      const generated = this.statement(n, increment);
      if (generated) {
        if (moduleTop) result.push('-- ' + location(n));
        result.push(generated);
      }
    }
    return clean(result);
  }
  body(node, inc = '') {
    return ts.isBlock(node)
      ? this.block(node.statements, inc)
      : this.statement(node, inc);
  }
  statement(n, inc = '') {
    if (erased.has(n.kind)) return '';
    if (ts.isVariableStatement(n)) return this.decl(n.declarationList);
    if (ts.isFunctionDeclaration(n))
      return localName(n.name.text) + ' = ' + this.fn(n);
    if (ts.isClassDeclaration(n)) {
      const ctor = n.members.find(ts.isConstructorDeclaration);
      if (!ctor) refuse(n, 'no constructor');
      return localName(n.name.text) + ' = ' + this.fn(ctor, true);
    }
    return this.action(n, inc);
  }
  action(n, inc) {
    if (ts.isBlock(n))
      return clean(['do', this.block(n.statements, inc), 'end']);
    if (ts.isExpressionStatement(n))
      return this.expressionStatement(n.expression);
    if (ts.isReturnStatement(n)) return 'return ' + this.expr(n.expression);
    if (ts.isThrowStatement(n)) return 'error(' + this.expr(n.expression) + ')';
    if (ts.isIfStatement(n)) {
      return clean([
        'if J.truth(' + this.expr(n.expression) + ') then',
        this.body(n.thenStatement, inc),
        n.elseStatement ? 'else' : '',
        n.elseStatement ? this.body(n.elseStatement, inc) : '',
        'end',
      ]);
    }
    return this.controlFlow(n, inc);
  }
  iterate(n) {
    const initial = n.initializer.declarations[0].name;
    const iterator = ts.isIdentifier(initial)
      ? localName(initial.text)
      : this.tmp();
    const begin = ts.isIdentifier(initial)
      ? ''
      : clean([
          'local ' + names(initial).map(localName).join(','),
          this.bind(initial, iterator),
        ]);
    return clean([
      'for _, ' + iterator + ' in J.iter(' + this.expr(n.expression) + ') do',
      begin,
      this.body(n.statement),
      'end',
    ]);
  }
  head(pre) {
    if (!pre) return '';
    if (!ts.isVariableDeclarationList(pre))
      return this.expressionStatement(pre);
    const ids = pre.declarations.flatMap((d) => names(d.name)).map(localName);
    return 'local ' + ids.join(',') + '\n' + this.decl(pre);
  }
  loop(n) {
    const head = this.head(n.initializer);
    const next = n.incrementor ? this.expressionStatement(n.incrementor) : '';
    const condition = n.condition
      ? 'J.truth(' + this.expr(n.condition) + ')'
      : 'true';
    return clean([
      'do',
      head,
      'while ' + condition + ' do',
      'do',
      this.body(n.statement, next),
      'end',
      next,
      'end',
      'end',
    ]);
  }
  controlFlow(n, inc) {
    if (ts.isForOfStatement(n)) return this.iterate(n);
    if (ts.isForStatement(n)) return this.loop(n);
    if (ts.isSwitchStatement(n)) return this.selection(n, inc);
    if (ts.isWhileStatement(n))
      return clean([
        'while J.truth(' + this.expr(n.expression) + ') do',
        this.body(n.statement),
        'end',
      ]);
    if (ts.isContinueStatement(n)) return clean([inc, 'continue']);
    if (ts.isBreakStatement(n)) return 'break';
    refuse(n, 'unsupported statement');
  }
  selection(n, inc) {
    const t = this.tmp(),
      pieces = ['do', 'local ' + t + ' = ' + this.expr(n.expression)];
    for (const [i, { labels, body }] of switchCases(n).entries()) {
      const tests = labels.map((label) => t + ' == ' + this.expr(label));
      pieces.push(
        tests.length
          ? (i ? 'elseif ' : 'if ') + tests.join(' or ') + ' then'
          : 'else',
      );
      pieces.push(this.block(body, inc));
    }
    return clean([...pieces, 'end', 'end']);
  }
  generate() {
    const statements = this.file.statements;
    const { imports, exposed } = links(statements, this.edges);
    const script = clean([
      '-- Generated by ' + generator + ' from ' + this.file.fileName + '.',
      ...imports,
      this.block(statements, '', true),
      'return {' + exposed.join(',') + '}',
      '\n',
    ]);
    for (const [idx, line] of script.split('\n').entries()) {
      if (line.startsWith('-- ' + this.file.fileName + ':'))
        this.sourceMap.push([idx + 2, Number(line.split(':').at(-1))]);
    }
    return script;
  }
}
