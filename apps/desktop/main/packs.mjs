import { isAbsolute, join } from 'node:path';
import {
  desktopFileReply,
  sourceOrigin,
  verifiedDesktopFile,
} from './origin.mjs';
import { decodePackData, packCatalog } from './pack-data.mjs';
import { desktopPackProgress } from './pack-progress.mjs';

const base = Object.freeze({ id: 'base' });

function identity(account) {
  try {
    const id = account?.();
    if (typeof id !== 'string' || !/^[1-9]\d{0,19}$/.test(id)) return null;
    return BigInt(id) <= 0xffff_ffff_ffff_ffffn ? id : null;
  } catch {
    return null;
  }
}

function installation(pack, apps) {
  if (pack.delivery === 'bundled') return 'ready';
  const installed = apps.isDlcInstalled(pack.appId);
  if (installed !== true)
    return installed === false ? 'waiting' : 'unavailable';
  return pack.directory ? 'ready' : 'waiting';
}

function permission(pack, owner, account, apps) {
  if (!owner || identity(account) !== owner) return 'unavailable';
  try {
    const owned = apps.isSubscribedApp(pack.appId);
    if (owned !== true) return owned === false ? 'locked' : 'unavailable';
    if (!pack.supported) return 'incompatible';
    return installation(pack, apps);
  } catch {
    return 'unavailable';
  }
}

function packDirectory(pack, root, depotRoot) {
  if (pack.delivery === 'depot' && depotRoot === undefined) return;
  const dir = pack.delivery === 'bundled' ? root : depotRoot;
  if (typeof dir !== 'string' || !isAbsolute(dir))
    throw new Error('Expected absolute packs folder.');
  return join(dir, pack.id);
}

// No renderer path, local manifest or extension search can introduce a URL.
function routes(packs, root, depotRoot) {
  const pages = new Map();
  for (const pack of packs) {
    pack.directory = packDirectory(pack, root, depotRoot);
    pack.verified = new Map();
    for (const file of pack.files) {
      file.url = sourceOrigin + '/packs/' + pack.id + '/' + file.path;
      pages.set(file.url, { pack, file });
    }
  }
  return pages;
}

// A generation is per pack. A refund invalidates pending replies and write
// permits immediately, without invalidating another pack's active session.
function revoke(pack, batch, state) {
  if (batch !== pack.verified) return 'unavailable';
  pack.verified = new Map();
  return state;
}

function check(pack, batch) {
  if (batch !== pack.verified) return 'unavailable';
  const state = pack.permission();
  return state === 'ready' ? state : revoke(pack, batch, state);
}

async function verify(pack, batch, wanted) {
  let body;
  for (const file of [pack.manifest, ...pack.files]) {
    if (pack.verified !== batch) return;
    const prior = file === wanted ? '' : (batch.get(file)?.stamp ?? '');
    const data = await verifiedDesktopFile(pack.directory, file, prior);
    if (!data.body) continue;
    const text = decodePackData(pack, file, data.body);
    batch.set(file, { stamp: data.stamp, text });
    if (file === wanted) body = data.body;
  }
  return body;
}

async function inspect(pack, batch, wanted) {
  const state = check(pack, batch);
  if (state !== 'ready') return { state };
  try {
    const body = await verify(pack, batch, wanted);
    return { state: check(pack, batch), body };
  } catch (error) {
    const failure = error.code === 'ENOENT' ? 'waiting' : 'invalid';
    return { state: revoke(pack, batch, failure) };
  }
}

function authorize(pack) {
  const batch = pack.verified;
  return {
    live: () => check(pack, batch) === 'ready',
    async ready() {
      return (await inspect(pack, batch)).state === 'ready';
    },
  };
}

async function availability(packs, mode) {
  const results = [];
  for (const pack of packs) {
    const batch = pack.verified;
    // A complete generation only needs its rights checked on an idle poll.
    // Installation changes clear that generation, forcing the next full read.
    const known = mode === 'licenses' && batch.size === pack.files.length + 1;
    const state = known ? 'ready' : (await inspect(pack, batch)).state;
    results.push({ pack, state, batch });
  }
  return results.map(({ pack, state, batch }) => ({
    id: pack.id,
    version: pack.version,
    state: state === 'ready' ? check(pack, batch) : state,
  }));
}

function language(pack, requested) {
  const options = pack.files.filter((file) => file.kind === 'strings');
  const locale = typeof requested === 'string' ? requested.toLowerCase() : 'en';
  for (const name of [locale, locale.split('-')[0], 'en']) {
    const file = options.find((row) => row.name === name);
    if (file) return file;
  }
}

async function selection(pack, requested) {
  if (!pack) return base;
  const batch = pack.verified;
  const { state } = await inspect(pack, batch);
  if (state !== 'ready' || check(pack, batch) !== 'ready') return base;
  const locale = language(pack, requested);
  const { text } = batch.get(locale);
  const assets = [];
  for (const file of pack.files) {
    if (file.kind === 'strings') continue;
    const id = pack.id + ':' + file.name;
    assets.push({ id, label: text[id], type: file.kind, url: file.url });
  }
  return {
    id: pack.id,
    version: pack.version,
    title: text[pack.id + ':title'],
    locale: locale.name,
    assets,
  };
}

async function deliver(request, route) {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    headers.set('Allow', 'GET, HEAD');
    return new Response(null, { status: 405, headers });
  }
  if (!route) return new Response(null, { status: 404, headers });
  const { pack, file } = route;
  const batch = pack.verified;
  const result = await inspect(pack, batch, file);
  if (
    !result.body ||
    result.state !== 'ready' ||
    check(pack, batch) !== 'ready'
  )
    return new Response(null, { status: 404, headers });
  return desktopFileReply(pack.directory, file, request, result.body);
}

/**
 * Bind a trusted base catalog to one main-process account and its private
 * profile. Recreate on account switch. Only progress touches save files.
 */
export function desktopPacks({
  root,
  depotRoot,
  profile,
  account,
  apps,
  gameVersion,
  baseAppId,
  catalog = [],
} = {}) {
  const packs = packCatalog(catalog, gameVersion, baseAppId);
  const pages = routes(packs, root, depotRoot);
  const owner = packs.length ? identity(account) : null;
  for (const pack of packs)
    pack.permission = () => permission(pack, owner, account, apps);
  const byId = new Map(packs.map((pack) => [pack.id, pack]));
  return {
    list: () => availability(packs),
    refresh: (mode) => availability(packs, mode),
    invalidate() {
      for (const pack of packs) pack.verified = new Map();
    },
    reply: (request) => deliver(request, pages.get(request.url)),
    select: (id, locale) => selection(byId.get(id), locale),
    progress: desktopPackProgress(profile, owner, packs, authorize),
  };
}
