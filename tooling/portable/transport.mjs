import { compareText } from './source.mjs';

function numberOf(bits) {
  if (typeof bits !== 'string' || !/^[0-9a-f]{16}$/.test(bits))
    throw new Error('invalid double');
  const number = Buffer.from(bits, 'hex').readDoubleBE(0);
  if (!Number.isFinite(number)) throw new Error('non-finite double');
  return number;
}

function objectOf(entries) {
  const seen = new Set();
  const fields = [];
  for (const entry of entries) {
    if (
      !Array.isArray(entry) ||
      entry.length !== 2 ||
      typeof entry[0] !== 'string'
    )
      throw new Error('invalid record field');
    const [key, field] = entry;
    if (seen.has(key)) throw new Error('duplicate key ' + key);
    seen.add(key);
    fields.push([key, decode(field)]);
  }
  return Object.fromEntries(fields);
}

function record(value) {
  if (typeof value !== 'object') throw new Error('invalid ' + typeof value);
  const proto = Object.getPrototypeOf(value);
  if (proto !== null && proto !== Object.prototype)
    throw new Error('expected plain record');
  const keys = Object.keys(value)
    .sort(compareText)
    .filter((key) => value[key] !== undefined);
  return ['record', keys.map((key) => [key, encode(value[key])])];
}

function array(value) {
  return [
    'list',
    Array.from({ length: value.length }, (_, i) => {
      if (!Object.hasOwn(value, i)) throw new Error('array hole');
      return encode(value[i]);
    }),
  ];
}

/** Carry doubles, code units and container identity across the test-only wire. */
export function encode(value) {
  if (value === null) return ['null', false];
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string')
    return ['utf16le', Buffer.from(value, 'utf16le').toString('hex')];
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('non-finite value');
    const bytes = Buffer.alloc(8);
    bytes.writeDoubleBE(value);
    return ['f64', bytes.toString('hex')];
  }
  return Array.isArray(value) ? array(value) : record(value);
}

function text(content) {
  if (typeof content !== 'string' || !/^(?:[0-9a-f]{4})*$/.test(content))
    throw new Error('invalid transport tag or data');
  return Buffer.from(content, 'hex').toString('utf16le');
}

/** Reject ambiguous containers and restore exact JS state for Kiln hashing. */
export function decode(value) {
  if (typeof value === 'boolean') return value;
  if (!Array.isArray(value) || value.length !== 2)
    throw new Error('invalid wire value');
  const [tag, content] = value;
  if (tag === 'null' && content === false) return null;
  if (tag === 'f64') return numberOf(content);
  if (tag === 'utf16le') return text(content);
  if (!Array.isArray(content)) throw new Error('invalid transport tag or data');
  if (tag === 'list') return content.map(decode);
  if (tag === 'record') return objectOf(content);
  throw new Error('invalid transport tag or data');
}
