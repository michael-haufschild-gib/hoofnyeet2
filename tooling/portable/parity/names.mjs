import { local } from '../source.mjs';
import { owner } from '../operations.mjs';
/** The exact compiler used to classify each input expression. */
export const ts = local('typescript');
/** Syntax tags from the workspace TypeScript version. */
export const K = ts.SyntaxKind;
/** Stable repository provenance for the output and its maps. */
export const generator = 'tooling/portable/parity/project.mjs';
/** Keep generated identifiers distinct from Luau keywords and runtime bindings. */
export const localName = (text) => 'v_' + text.replaceAll('$', '_dollar_');
/** Give each selected source a stable, path-derived Studio module name. */
export const moduleName = (path) =>
  path
    .replace(/^games\/fury\/src\/sim\//, 'game_')
    .replace(/^packages\/core\/src\//, 'core_')
    .replace(/\.tsx?$/, '')
    .replaceAll('/', '_');
/** Represent arbitrary UTF-16 code units in a Luau source literal. */
export function quote(value) {
  let result = '"';
  const append = (byte) => {
    result += '\\' + String(byte).padStart(3, '0');
  };
  for (let idx = 0; idx < value.length; idx++) {
    const unit = value.charCodeAt(idx);
    if (unit === 34 || unit === 92) result += '\\' + value[idx];
    else if (unit >= 32 && unit < 127) result += value[idx];
    else if (unit < 128) append(unit);
    else if (unit < 2048) {
      append(192 + (unit >> 6));
      append(128 + (unit & 63));
    } else {
      append(224 + (unit >> 12));
      append(128 + ((unit >> 6) & 63));
      append(128 + (unit & 63));
    }
  }
  return result + '"';
}
function numberLiteral(value) {
  if (
    !Number.isFinite(value) ||
    Object.is(value, -0) ||
    !Number.isSafeInteger(value)
  ) {
    const buffer = Buffer.alloc(8);
    buffer.writeDoubleBE(value);
    return (
      'J.fromBits(' +
      quote(Number.isNaN(value) ? 'nan' : buffer.toString('hex')) +
      ')'
    );
  }
  return String(value);
}
/** Emit data while preserving bit patterns and zero-based array positions. */
export function literal(value) {
  if (value === null) return 'J.null';
  if (typeof value === 'string') return quote(value);
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'number') return numberLiteral(value);
  if (Array.isArray(value))
    return (
      'J.new(' +
      value.length +
      ',{' +
      value.map((item, i) => '[' + i + ']=' + literal(item)).join(',') +
      '})'
    );
  if (value && typeof value === 'object') {
    const fields = Object.entries(value).map(
      ([key, v]) => '[' + keyLiteral(key) + ']=' + literal(v),
    );
    return '{' + fields.join(',') + '}';
  }
  throw Error('Cannot project a non-data input');
}
/** Keep numeric dictionary keys numeric across the runtime boundary. */
export const keyLiteral = (key) =>
  /^-?(?:0|[1-9][0-9]*)$/.test(key) && Number.isSafeInteger(Number(key))
    ? key
    : quote(key);
/** Select named value bindings exposed by the original module. */
export const isExported = (n) =>
  n.modifiers?.some((t) => t.kind === K.ExportKeyword);
/** Point projection errors back to the authored source. */
export function location(node) {
  const sf = node.getSourceFile();
  return (
    sf.fileName +
    ':' +
    (sf.getLineAndCharacterOfPosition(node.getStart()).line + 1)
  );
}
/** Reject unsupported syntax with its source owner and operation. */
export function refuse(n, why) {
  throw Error(
    location(n) +
      '#' +
      owner(n) +
      ' ' +
      (why ?? ts.SyntaxKind[n.kind]) +
      ' ' +
      n.getText().replace(/\s+/g, ' ').slice(0, 132),
  );
}
/** Collect all identifiers introduced by a binding pattern. */
export function names(pattern) {
  if (ts.isIdentifier(pattern)) return [pattern.text];
  return pattern.elements.flatMap((e) =>
    ts.isOmittedExpression(e) ? [] : names(e.name),
  );
}
