import { core, game, root, selected, imports } from './projected.mjs';
import { compareText } from '../../../tooling/portable/source.mjs';
import { posix } from 'node:path';
import assert from 'node:assert/strict';
import { digest, source } from './sources.mjs';
import { Module } from '../../../tooling/portable/parity/module.mjs';
import {
  ts,
  localName,
  quote,
  moduleName,
  refuse,
} from '../../../tooling/portable/parity/names.mjs';
import { declNames } from '../../../tooling/portable/parity/bindings.mjs';
function fromCore(file, name) {
  if (['hashSeed', 'random', 'stream'].includes(name))
    return core + 'random.ts';
  if (name === 'ease') return core + 'ease.ts';
  if (name === 'stateHash' && file === game + 'progress.ts') return 'Native';
  return core + 'index.ts';
}

function resolveImport(file, spec, name) {
  if (spec === '@kiln/core' && name === 'nextRandom') return core + 'random.ts';
  let path = posix.join(posix.dirname(file), spec);
  if (!path.endsWith('.ts')) path += '.ts';
  if (path === core + 'index.ts') return fromCore(file, name);
  if (
    path === 'packages/platform/src/index.ts' &&
    ['ControllerMirrors', 'InputChords'].includes(name)
  )
    return 'packages/platform/src/chords.ts';
  return path;
}

const primitives = new Map([
  ['Number.MAX_SAFE_INTEGER', String(Number.MAX_SAFE_INTEGER)],
  ['Number.EPSILON', '2.220446049250313e-16'],
  ['Reflect.get', 'J.get'],
  ['Array.isArray', 'J.is'],
]);
const viewMath = new Map([
  [game + 'view/demolition/panels.ts', new Set(['Math.exp', 'Math.cos'])],
  [game + 'view/demolition/flights.ts', new Set(['Math.exp', 'Math.sign'])],
  [game + 'view/players/motion.ts', new Set(['Math.sin', 'Math.sign'])],
]);
class NativeModule extends Module {
  constructor(file, modules) {
    const text = source(file);
    super(file, text, { edges: [] });
    this.modules = modules;
    this.deps = [];
    this.name = file;
    this.origin = digest(text);
  }
  expr(node) {
    if (node && ts.isPropertyAccessExpression(node)) {
      const primitive = this.primitive(node.getText());
      if (primitive) return primitive;
    }
    if (node && ts.isNewExpression(node)) return this.allocate(node);
    return super.expr(node);
  }
  primitive(name) {
    if (viewMath.get(this.name)?.has(name)) return name.toLowerCase();
    return primitives.get(name);
  }
  binary(node) {
    if (this.name === game + 'input.ts') {
      const op = node.operatorToken.getText();
      if (
        op === '<<' &&
        ts.isNumericLiteral(node.left) &&
        ts.isNumericLiteral(node.right)
      )
        return String(Number(node.left.text) << Number(node.right.text));
      if (op === '&')
        return (
          'J.signed(bit32.band(' +
          this.expr(node.left) +
          ',' +
          this.expr(node.right) +
          '))'
        );
    }
    return super.binary(node);
  }
  allocate(node) {
    const what = node.expression.getText();
    // ARRIVING queries a populated set. A projected spread like [...new Set(ids)]
    // still wants the portable array representation.
    if (
      what === 'Map' ||
      (what === 'Set' && !ts.isSpreadElement(node.parent))
    ) {
      const args = [quote(what), this.arguments(node.arguments ?? [])];
      return 'N.collection(' + args.filter(Boolean).join(',') + ')';
    }
    if (what === 'Float64Array' || what === 'Uint8Array')
      return 'N.zeros(' + this.arguments(node.arguments) + ')';
    return super.expr(node);
  }
  call(node) {
    const name = node.expression.getText();
    const arg = () => this.arguments(node.arguments);
    if (
      ['this.push', 'this.queue.push', 'this.clock.at', 'clock.at'].includes(
        name,
      )
    )
      return this.expr(node.expression) + '(' + arg() + ')';
    const native = this.overrideCall(name, arg);
    if (native) return native;
    const method = node.expression;
    if (name === 'Object.entries') return 'N.entries(' + arg() + ')';
    if (
      ts.isPropertyAccessExpression(method) &&
      ['findIndex', 'join', 'padStart'].includes(method.name.text)
    ) {
      const args = [this.expr(method.expression), arg()].filter(Boolean);
      return 'N.' + method.name.text + '(' + args.join(',') + ')';
    }
    return super.call(node);
  }
  overrideCall(name, arg) {
    if (this.name === game + 'save/save.ts') {
      if (['JSON.parse', 'JSON.stringify'].includes(name))
        return 'N.object(' + arg() + ')';
      if (name === '/^\\d{4}-\\d{2}-\\d{2}$/.test')
        return 'N.day(' + arg() + ')';
    }
    if (
      this.name === game + 'ui/selection.ts' &&
      ['performance.now', 'Date.now'].includes(name)
    )
      return 'error("A server seed is required")';
    return undefined;
  }
  statement(node, inc) {
    if (ts.isClassDeclaration(node)) return this.construct(node);
    if (ts.isTryStatement(node)) {
      if (
        this.name !== game + 'save/save.ts' ||
        node.finallyBlock ||
        !node.catchClause ||
        node.tryBlock.statements.length !== 1 ||
        node.tryBlock.statements[0].getText() !== 'parsed = JSON.parse(text);'
      )
        refuse(node, 'unexpected parser');
      return (
        'if type(v_text)~="table" then\n' +
        this.body(node.catchClause.block) +
        '\nend\n' +
        this.block(node.tryBlock.statements)
      );
    }
    return super.statement(node, inc);
  }
  write(target, value) {
    if (!ts.isArrayLiteralExpression(target)) return super.write(target, value);
    const tmp = this.tmp();
    const assignments = target.elements.map((field, index) => {
      if (
        !ts.isPropertyAccessExpression(field) ||
        field.expression.kind !== ts.SyntaxKind.ThisKeyword
      )
        refuse(field, 'expected a direct tuple of instance properties');
      return super.write(field, tmp + '[' + index + ']');
    });
    return ['do', 'local ' + tmp + ' = ' + value, ...assignments, 'end'].join(
      '\n',
    );
  }
  field(field, lines, getters) {
    if (ts.isConstructorDeclaration(field)) return;
    const key = this.key(field.name);
    if (ts.isPropertyDeclaration(field)) {
      if (field.initializer)
        lines.push('self[' + key + '] = ' + this.expr(field.initializer));
    } else if (ts.isMethodDeclaration(field))
      lines.push('self[' + key + '] = ' + this.fn(field));
    else if (ts.isGetAccessorDeclaration(field))
      getters.push(
        'if k==' +
          key +
          ' then\n' +
          this.block(field.body.statements) +
          '\nend',
      );
    else refuse(field, 'unsupported class element');
  }
  construct(node) {
    assert.ok(!node.heritageClauses);
    const ctor = node.members.find(ts.isConstructorDeclaration);
    const params = ctor
      ? ctor.parameters.map((p) => localName(p.name.getText()))
      : [];
    const lines = [
      localName(node.name.text) + ' = function(' + params.join(',') + ')',
      'local self={}',
    ];
    const getters = [];
    for (const field of node.members) {
      this.field(field, lines, getters);
    }
    if (getters.length)
      lines.push(
        'setmetatable(self,{__index=function(_,k)',
        ...getters,
        'return nil end})',
      );
    if (ctor) lines.push(this.block(ctor.body.statements));
    return [...lines, 'return self', 'end'].join('\n');
  }
  link(spec, alias) {
    const name = (alias.propertyName ?? alias.name).text;
    if (imports[this.name] && !imports[this.name].has(name)) return '';
    const file = resolveImport(this.name, spec, name);
    const module = moduleName(file);
    if (!this.modules.has(module + '.luau'))
      refuse(alias, 'unexpected runtime import ' + module);
    this.deps.push({ source: file, name });
    const rhs =
      file === 'Native'
        ? 'N.key'
        : 'require("./' + module + '")[' + quote(name) + ']';
    return 'local ' + localName(alias.name.text) + ' = ' + rhs;
  }
  importNames(statement, links) {
    if (statement.importClause?.isTypeOnly || imports[this.name]?.size === 0)
      return;
    const bindings = statement.importClause?.namedBindings;
    if (!bindings || !ts.isNamedImports(bindings))
      refuse(statement, 'expected named imports');
    for (const alias of bindings.elements)
      if (!alias.isTypeOnly)
        links.push(this.link(statement.moduleSpecifier.text, alias));
  }
  orderRecords(node) {
    if (
      ts.isCallExpression(node) &&
      node.expression.getText() === 'Object.entries'
    ) {
      const [record] = node.arguments;
      if (!ts.isIdentifier(record)) refuse(node, 'expected a record binding');
      this.orderedBindings.add(record.text);
    }
    ts.forEachChild(node, (child) => this.orderRecords(child));
  }
  collect(statement, body, out, pick) {
    const names = declNames(statement);
    if (pick && !names.some((name) => pick.includes(name))) return;
    this.orderRecords(statement);
    body.push(statement);
    if (
      !pick &&
      !statement.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    )
      return;
    for (const name of names)
      out.push('[' + quote(name) + ']=' + localName(name));
  }
  generate() {
    const body = [],
      links = [],
      out = [];
    const pick = selected[this.name];
    for (const statement of this.file.statements) {
      if (ts.isImportDeclaration(statement)) this.importNames(statement, links);
      else this.collect(statement, body, out, pick);
    }
    if (pick)
      assert.deepEqual(
        body.flatMap(declNames).sort(compareText),
        [...pick].sort(compareText),
      );
    const text = [
      '-- Generated by scripts/lower.mjs from ' + this.name + '.',
      'local J=require("./js")',
      'local N=require("./Native")',
      ...links.filter(Boolean),
      this.block(body, '', true),
      'return {' + out.join(',') + '}',
      '',
    ].join('\n');
    const map = [];
    for (const [index, line] of text.split('\n').entries()) {
      if (line.startsWith('-- ' + this.name + ':'))
        map.push([index + 2, Number(line.split(':').at(-1))]);
    }
    return {
      name: moduleName(this.name),
      source: this.name,
      digest: this.origin,
      outputDigest: digest(text),
      text,
      map,
      deps: this.deps,
    };
  }
}

/** Project checked game, progression, action and view declarations for the native runner. */
export function compile(files) {
  const modules = new Set([
    ...files.keys(),
    ...root.map((f) => moduleName(f) + '.luau'),
    'Native.luau',
  ]);
  const entries = root.map((path) =>
    new NativeModule(path, modules).generate(),
  );
  for (const item of entries)
    assert.ok(!files.has(item.name + '.luau'), 'module shadow ' + item.name);
  return { entries };
}
