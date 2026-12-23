const formats = new Map([
  ['levels.json', ['level', 'application/json']],
  ['strings.json', ['strings', 'application/json']],
  ['art.webp', ['art', 'image/webp']],
  ['audio.mp3', ['audio', 'audio/mpeg']],
]);
const device = /^(?:con|prn|aux|nul|com\d|lpt\d)$/;
const locale = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/;
const positive = (n) => Number.isSafeInteger(n) && n > 0;
const application = (n) => positive(n) && n <= 0xffff_ffff;
const header = [
  'format',
  'id',
  'appId',
  'version',
  'delivery',
  'minGameVersion',
];
const decoder = new TextDecoder('utf-8', { fatal: true });

/** Records at the content and save boundaries reject unknown fields. */
export function exactPackFields(value, names) {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === names.length &&
    names.every((name) => Object.hasOwn(value, name))
  );
}

function version(value) {
  if (typeof value !== 'string' || !/^\d{1,9}\.\d{1,9}\.\d{1,9}$/.test(value))
    throw new Error('Invalid pack compatibility version.');
  const parts = value.split('.').map(Number);
  if (parts.join('.') !== value) throw new Error('Invalid pack version.');
  return parts;
}

function compatible(current, minimum) {
  const game = version(current);
  const pack = version(minimum);
  for (const i of [0, 1, 2]) {
    if (game[i] !== pack[i]) return game[i] > pack[i];
  }
  return true;
}

function fileName(path) {
  const parts = /^([a-z]+)\/([a-z0-9][a-z0-9_-]{0,62})\.([a-z0-9]+)$/.exec(
    path,
  );
  const format = parts && formats.get(parts[1] + '.' + parts[3]);
  if (typeof path !== 'string' || !format || device.test(parts[2]))
    throw new Error('Invalid pack file.');
  const name = parts[2];
  const [kind, type] = format;
  if (name === 'title' || (kind === 'strings' && !locale.test(name)))
    throw new Error('Invalid pack name or language.');
  return { path, name, kind, type };
}

function contents(row, names) {
  if (
    row.format !== 1 ||
    !application(row.appId) ||
    !positive(row.version) ||
    !['bundled', 'depot'].includes(row.delivery)
  )
    throw new Error('Invalid pack format, App ID, version or delivery.');
  if (
    typeof row.id !== 'string' ||
    !/^[a-z][a-z0-9_-]{0,62}$/.test(row.id) ||
    device.test(row.id) ||
    row.id === 'base'
  )
    throw new Error('Invalid pack ID.');
  const files = names.map(fileName);
  if (new Set(files.map((file) => file.name)).size !== files.length)
    throw new Error('Duplicate pack name.');
  if (
    !names.includes('strings/en.json') ||
    !files.some((file) => file.kind !== 'strings')
  )
    throw new Error('Invalid pack inventory.');
  return files;
}

/** Parse private author input before any child path is used. */
export function readPackManifest(data) {
  const row = JSON.parse(decoder.decode(data));
  if (!exactPackFields(row, [...header, 'files']) || !Array.isArray(row.files))
    throw new Error('Invalid pack manifest.');
  version(row.minGameVersion);
  contents(row, row.files);
  return row;
}

function checkPin(record, names) {
  if (
    !exactPackFields(record, names) ||
    !positive(record.bytes) ||
    typeof record.digest !== 'string' ||
    !/^[a-f0-9]{64}$/.test(record.digest)
  )
    throw new Error('Invalid pack digest or size.');
}

function entry(row, gameVersion) {
  if (
    !exactPackFields(row, [...header, 'files', 'manifest']) ||
    !Array.isArray(row.files)
  )
    throw new Error('Invalid pack catalog.');
  checkPin(row.manifest, ['bytes', 'digest']);
  const manifest = { path: 'pack.json', ...row.manifest };
  for (const file of row.files) checkPin(file, ['path', 'bytes', 'digest']);
  const names = contents(
    row,
    row.files.map((file) => file.path),
  );
  const files = row.files.map((file, i) => ({ ...file, ...names[i] }));
  const supported = compatible(gameVersion, row.minGameVersion);
  const labels = [row.id + ':title'];
  for (const file of files)
    if (file.kind !== 'strings') labels.push(row.id + ':' + file.name);
  return { ...row, manifest, files, supported, labels };
}

/** Only the trusted player inventory introduces IDs, routes and file hashes. */
export function packCatalog(catalog, gameVersion, baseAppId) {
  if (!Array.isArray(catalog) || (catalog.length && !application(baseAppId)))
    throw new Error('Invalid pack catalog or base App ID.');
  const ids = new Set();
  const apps = new Set();
  return catalog.map((row) => {
    const pack = entry(row, gameVersion);
    if (pack.appId === baseAppId) throw new Error('Invalid pack App ID.');
    if (ids.has(pack.id) || apps.has(pack.appId))
      throw new Error('Duplicate pack.');
    ids.add(pack.id);
    apps.add(pack.appId);
    return pack;
  });
}

function checkManifest(pack, data) {
  const row = readPackManifest(data);
  if (
    !header.every((name) => row[name] === pack[name]) ||
    row.files.length !== pack.files.length ||
    row.files.some((name, i) => name !== pack.files[i].path)
  )
    throw new Error('Mismatched pack manifest.');
}

function textOnly(value) {
  return (
    typeof value === 'string' &&
    value.trim().length > 0 &&
    !/[<>\p{Cc}]/u.test(value)
  );
}

function translations(pack, row) {
  if (
    !exactPackFields(row, ['id', 'text']) ||
    !exactPackFields(row.text, pack.labels) ||
    !Object.values(row.text).every(textOnly)
  )
    throw new Error('Invalid pack translations.');
  return row.text;
}

// Gate container signatures in addition to pins and fixed media types.
// Only the normal image and audio decoders interpret compressed payloads.
function image(data) {
  return (
    data.length >= 25 &&
    data.toString('latin1', 0, 4) === 'RIFF' &&
    data.readUInt32LE(4) === data.length - 8 &&
    data.toString('latin1', 8, 12) === 'WEBP' &&
    ['VP8 ', 'VP8L', 'VP8X'].includes(data.toString('latin1', 12, 16)) &&
    data.readUInt32LE(16) <= data.length - 20
  );
}

function frameOffset(data) {
  if (data.toString('latin1', 0, 3) !== 'ID3') return 0;
  if (data.length < 10) return data.length;
  let size = 0;
  for (const byte of data.subarray(6, 10)) {
    if (byte > 127) return data.length;
    size = size * 128 + byte;
  }
  const footer = data[3] === 4 && (data[5] & 16) !== 0;
  return size + (footer ? 20 : 10);
}

function audio(data) {
  const offset = frameOffset(data);
  return (
    data.length > offset + 4 &&
    data[offset] === 255 &&
    (data[offset + 1] & 0xe6) === 0xe2 &&
    (data[offset + 2] & 0x0c) !== 0x0c
  );
}

function checkMedia(file, data) {
  const valid = file.kind === 'audio' ? audio(data) : image(data);
  if (!valid) throw new Error('Invalid pack media.');
}

/** Staging and runtime share the exact data grammar. Only translations stay resident. */
export function decodePackData(pack, file, data) {
  if (file.path === 'pack.json') return checkManifest(pack, data);
  if (file.kind === 'audio' || file.kind === 'art')
    return checkMedia(file, data);
  const value = JSON.parse(decoder.decode(data));
  if (value?.id !== pack.id + ':' + file.name)
    throw new Error('Invalid pack namespace.');
  if (file.kind === 'strings') return translations(pack, value);
  if (!exactPackFields(value, ['id', 'order']) || !positive(value.order))
    throw new Error('Invalid pack level.');
}
