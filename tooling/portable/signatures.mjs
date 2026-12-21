import { compareText, local } from './source.mjs';
const ts = local('typescript');

function unionOf(source, checker, name) {
  const alias = source.statements.find(
    (node) => ts.isTypeAliasDeclaration(node) && node.name.text === name,
  );
  if (!alias) throw new Error('Missing ' + name);
  const union = checker.getTypeAtLocation(alias);
  if (!union.isUnion()) throw new Error(name + ' must be a closed union');
  return { alias, variants: union.types };
}

function markedField(member, checker, alias) {
  const value = checker.getTypeOfSymbolAtLocation(member, alias);
  const marked =
    member.name + (member.flags & ts.SymbolFlags.Optional ? '?' : '');
  return value.isStringLiteral() ? marked + '=' + value.value : marked;
}

function event(type, checker, alias) {
  const field = type.getProperty('type');
  if (!field) throw new Error('event missing type');
  const literal = checker.getTypeOfSymbolAtLocation(field, alias);
  if (!literal.isStringLiteral())
    throw new Error('expected a string event discriminant');
  const fields = type
    .getProperties()
    .map((member) => markedField(member, checker, alias))
    .sort(compareText);
  return { type: literal.value, fields };
}

/** Preserve optional fields and string discriminants, including multiple variants of one event. */
export function eventsOf(source, checker) {
  const { alias, variants } = unionOf(source, checker, 'FuryEvent');
  return variants
    .map((type) => event(type, checker, alias))
    .sort((a, b) => compareText(JSON.stringify(a), JSON.stringify(b)));
}

function inputField(member, checker, alias) {
  if (member.flags & ts.SymbolFlags.Optional)
    throw new Error('Unexpected optional input');
  const input = checker.getTypeOfSymbolAtLocation(member, alias);
  if (input.flags & ts.TypeFlags.Number) return 'number';
  if (input.isUnion() && input.types.every((v) => v.isStringLiteral()))
    return input.types.map((v) => v.value).sort(compareText);
  throw new Error('Unsupported input ' + member.name);
}

/** Derive action codes and held-edge shapes from the gameplay declaration. */
export function actionsOf(sim, checker) {
  const { alias, variants } = unionOf(sim, checker, 'FuryAction');
  const literals = [];
  const records = {};
  for (const variant of variants) {
    if (variant.isStringLiteral()) {
      literals.push(variant.value);
      continue;
    }
    const fields = {};
    for (const member of variant.getProperties()) {
      fields[member.name] = inputField(member, checker, alias);
    }
    const key = Object.keys(fields).sort(compareText).join(',');
    if (!key || Object.hasOwn(records, key))
      throw new Error('Cannot distinguish input ' + key);
    records[key] = fields;
  }
  return { literals: literals.sort(compareText), records };
}
