import { ts, K, localName, quote, keyLiteral, refuse } from './names.mjs';

import { builtins, methods } from './primitives.mjs';
const primitive = new Map([
  [K.TrueKeyword, 'true'],
  [K.FalseKeyword, 'false'],
  [K.NullKeyword, 'J.null'],
  [K.ThisKeyword, 'self'],
]);

const lazy = new Map([
  ['&&', 'andThen'],
  ['||', 'orElse'],
  ['??', 'fallback'],
]);
const infix = new Map([
  ['===', '=='],
  ['!==', '~='],
  ...['<', '<=', '>', '>=', '-', '*', '/'].map((op) => [op, op]),
]);
const arithmetic = new Map([
  ['+', 'J.add'],
  ['%', 'math.fmod'],
  ['>>>', 'bit32.rshift'],
]);
const bits = new Map([
  ['^', 'bxor'],
  ['|', 'bor'],
]);
function methodName(name) {
  if (name === 'charAt') return 'J.text.charAt';
  if (name === 'charCodeAt') return 'J.text.unit';
  if (name === 'codePointAt') return 'J.text.point';
  return methods.has(name) ? 'J.' + name : null;
}
function identifier(text) {
  if (text === 'undefined') return 'nil';
  return Object.hasOwn(builtins, text) ? builtins[text] : localName(text);
}
function pattern(n) {
  const raw = n.getText();
  if (!/^\/\^[\s\S]+\/$/.test(raw)) refuse(n, 'unsupported pattern');
  const pattern = raw.slice(1, -1).replaceAll('\\d', '%d');
  if (
    !/^\^(?:\(\[%d\.\]\+\)\(\[AB\]\)\(\[a-z\]\?\)\$|[a-zA-Z ]+)$/.test(pattern)
  )
    refuse(n, 'unreviewed pattern');
  return '{pattern=' + quote(pattern) + '}';
}

/** Emit only expressions whose JS semantics have a reviewed binding. */
export class Expressions {
  counter = 0;
  tmp() {
    return 'tmp' + ++this.counter;
  }
  key(n) {
    if (ts.isComputedPropertyName(n)) return this.expr(n.expression);
    if (ts.isIdentifier(n) || ts.isStringLiteral(n) || ts.isNumericLiteral(n))
      return keyLiteral(n.text);
    refuse(n, 'unknown property');
  }
  expr(n) {
    if (!n) return 'nil';
    const value = primitive.get(n.kind);
    if (value) return value;
    if (ts.isIdentifier(n)) return identifier(n.text);
    if (ts.isStringLiteralLike(n)) return quote(n.text);
    if (ts.isNumericLiteral(n)) return n.text;
    if (ts.isParenthesizedExpression(n))
      return '(' + this.expr(n.expression) + ')';
    if (
      ts.isAsExpression(n) ||
      ts.isSatisfiesExpression(n) ||
      ts.isNonNullExpression(n)
    )
      return this.expr(n.expression);
    if (ts.isPrefixUnaryExpression(n)) return this.prefix(n);
    return this.value(n);
  }
  prefix(n) {
    const operand = this.expr(n.operand);
    if (n.operator === K.ExclamationToken)
      return '(not J.truth(' + operand + '))';
    if (n.operator === K.MinusToken) return '(-(' + operand + '))';
    if (n.operator === K.PlusToken) return 'J.num(' + operand + ')';
    if (n.operator === K.PlusPlusToken || n.operator === K.MinusMinusToken) {
      const delta = n.operator === K.PlusPlusToken ? ' + 1' : ' - 1';
      return (
        '((function() ' +
        this.write(n.operand, operand + delta) +
        ' return ' +
        operand +
        ' end)())'
      );
    }
    refuse(n, 'unsupported prefix');
  }
  value(n) {
    if (ts.isTypeOfExpression(n))
      return 'J.typeof(' + this.expr(n.expression) + ')';
    if (ts.isBinaryExpression(n)) return this.binary(n);
    if (ts.isPostfixUnaryExpression(n)) return this.postfix(n);
    if (ts.isConditionalExpression(n))
      return (
        '(if J.truth(' +
        this.expr(n.condition) +
        ') then ' +
        this.expr(n.whenTrue) +
        ' else ' +
        this.expr(n.whenFalse) +
        ')'
      );
    if (ts.isArrayLiteralExpression(n)) return this.array(n.elements);
    if (ts.isObjectLiteralExpression(n)) return this.record(n);
    if (ts.isArrowFunction(n) || ts.isFunctionExpression(n)) return this.fn(n);
    if (ts.isCallExpression(n)) return this.call(n);
    return this.access(n);
  }
  constructValue(n) {
    const which = n.expression.getText();
    if (which === 'Set') return 'J.unique(' + this.arguments(n.arguments) + ')';
    if (which === 'Error' || which === 'RangeError')
      return this.expr(n.arguments[0]);
    return (
      this.expr(n.expression) + '(' + this.arguments(n.arguments ?? []) + ')'
    );
  }
  property(n) {
    const text = n.getText();
    if (Object.hasOwn(builtins, text)) return builtins[text];
    if (
      ts.isIdentifier(n.expression) &&
      [
        'Math',
        'Number',
        'String',
        'Array',
        'JSON',
        'Object',
        'Reflect',
      ].includes(n.expression.text)
    )
      refuse(n, 'unsupported primitive');
    const value = this.expr(n.expression),
      key = quote(n.name.text);
    if (ts.isOptionalChain(n)) return 'J.opt(' + value + ',' + key + ')';
    if (n.name.text === 'length') return 'J.len(' + value + ')';
    return value + '[' + key + ']';
  }
  access(n) {
    if (ts.isNewExpression(n)) return this.constructValue(n);
    if (ts.isPropertyAccessExpression(n)) return this.property(n);
    if (ts.isElementAccessExpression(n)) {
      const op = ts.isOptionalChain(n) ? 'J.opt' : 'J.get';
      return (
        op +
        '(' +
        this.expr(n.expression) +
        ',' +
        this.expr(n.argumentExpression) +
        ')'
      );
    }
    if (ts.isTemplateExpression(n)) {
      return (
        '(' +
        [
          quote(n.head.text),
          ...n.templateSpans.flatMap((part) => [
            'J.str(' + this.expr(part.expression) + ')',
            quote(part.literal.text),
          ]),
        ].join(' .. ') +
        ')'
      );
    }
    if (ts.isRegularExpressionLiteral(n)) return pattern(n);
    refuse(n);
  }
  arguments(nodes) {
    const spread = nodes.findIndex(ts.isSpreadElement);
    if (spread >= 0 && spread !== nodes.length - 1)
      return 'J.unpack(' + this.array(nodes) + ')';
    return nodes
      .map((item) =>
        ts.isSpreadElement(item)
          ? 'J.unpack(' + this.expr(item.expression) + ')'
          : this.expr(item),
      )
      .join(',');
  }
  call(n) {
    const f = n.expression;
    const args = this.arguments(n.arguments);
    const operation =
      ts.isPropertyAccessExpression(f) && methodName(f.name.text);
    const base = this.expr(operation ? f.expression : f);
    const target = operation || base;
    const values = operation ? base + (args ? ',' + args : '') : args;
    const invoke = target + '(' + values + ')';
    if (ts.isOptionalChain(n))
      return '(if J.nilish(' + base + ') then nil else ' + invoke + ')';
    return invoke;
  }
  array(elements) {
    const batches = [];
    let fields = [];
    let count = 0;
    const flush = () => {
      if (count)
        batches.push('J.new(' + count + ',{' + fields.join(',') + '})');
      fields = [];
      count = 0;
    };
    for (const elem of elements) {
      if (ts.isSpreadElement(elem)) {
        flush();
        batches.push(this.expr(elem.expression));
        continue;
      }
      if (!ts.isOmittedExpression(elem))
        fields.push('[' + count + ']=' + this.expr(elem));
      count++;
    }
    flush();
    if (!batches.length) return 'J.new(0)';
    return batches.length === 1 && !elements.some(ts.isSpreadElement)
      ? batches[0]
      : 'J.concat(' + batches.join(',') + ')';
  }
  enumerated(n) {
    let parent = n.parent;
    while (
      ts.isAsExpression(parent) ||
      ts.isSatisfiesExpression(parent) ||
      ts.isParenthesizedExpression(parent)
    )
      parent = parent.parent;
    return (
      ts.isVariableDeclaration(parent) &&
      this.orderedBindings.has(parent.name.getText())
    );
  }
  member(member) {
    if (ts.isPropertyAssignment(member)) return this.expr(member.initializer);
    if (ts.isShorthandPropertyAssignment(member)) return this.expr(member.name);
    if (ts.isMethodDeclaration(member)) return this.fn(member);
    refuse(member);
  }
  record(n) {
    const batches = [];
    let fields = [],
      order = [];
    const ordered = this.enumerated(n);
    const flush = () => {
      if (!fields.length) return;
      const obj = '{' + fields.join(',') + '}';
      batches.push(
        ordered ? 'J.ordered(' + obj + ',{' + order.join(',') + '})' : obj,
      );
      fields = [];
      order = [];
    };
    for (const member of n.properties) {
      if (ts.isSpreadAssignment(member)) {
        flush();
        batches.push(this.expr(member.expression));
        continue;
      }
      const key = this.key(member.name);
      const value = this.member(member);
      fields.push('[' + key + ']=' + value);
      order.push(key);
    }
    flush();
    if (!batches.length) return '{}';
    if (n.properties.some(ts.isSpreadAssignment))
      return 'J.assign({},' + batches.join(',') + ')';
    return batches[0];
  }
  binary(n) {
    const op = n.operatorToken.getText();
    const left = this.expr(n.left),
      right = this.expr(n.right);
    if (lazy.has(op))
      return (
        'J.' +
        lazy.get(op) +
        '(' +
        left +
        ',function() return ' +
        right +
        ' end)'
      );
    if (op === 'in') return 'J.hasOwn(' + right + ',' + left + ')';
    if (infix.has(op))
      return '(' + left + ' ' + infix.get(op) + ' ' + right + ')';
    if (arithmetic.has(op))
      return arithmetic.get(op) + '(' + left + ',' + right + ')';
    if (bits.has(op))
      return 'J.signed(bit32.' + bits.get(op) + '(' + left + ',' + right + '))';
    if (['=', '+=', '-=', '*=', '||=', '??=', '^='].includes(op))
      return '((function() ' + this.assign(n) + ' return ' + left + ' end)())';
    refuse(n, 'unsupported operator ' + op);
  }
  postfix(n) {
    const slot = this.expr(n.operand);
    const op = n.operator === K.PlusPlusToken ? ' + 1' : ' - 1';
    return (
      '((function() local old = ' +
      slot +
      ' ' +
      this.write(n.operand, 'old' + op) +
      ' return old end)())'
    );
  }
}
