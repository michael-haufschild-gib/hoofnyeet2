import { extname } from 'node:path';

function kindOf(url) {
  const ext = extname(url);
  if (ext === '.js' || ext === '.css') return 'code';
  if (ext === '.mp3') return 'audio';
  if (['.webp', '.png', '.svg'].includes(ext)) return 'image';
  if (ext === '.wasm') return 'wasm';
  if (ext.startsWith('.woff')) return 'font';
  return 'other';
}

/** Match the release bundle size to the uninstrumented build. Byte totals include lazy chunks. */
export function installedFiles(inventory) {
  const sizes = {};
  for (const { name, bytes, wire } of inventory) {
    const kind = kindOf(name);
    const type = (sizes[kind] ??= { files: 0, bytes: 0, gzip: 0 });
    type.files++;
    type.bytes += bytes;
    type.gzip += wire;
  }
  return sizes;
}

function totals() {
  return {
    body: 0,
    shippingBody: 0,
    transferSize: 0,
    cachedBody: 0,
    decodedBody: 0,
    complete: 0,
    unconfirmed: 0,
    unconfirmedBody: 0,
  };
}

function add(t, entry) {
  if (entry.unconfirmed) {
    t.unconfirmed++;
    if (!entry.cached) t.unconfirmedBody += entry.bytes;
  } else t.complete++;
  t.transferSize += entry.transferSize;
  t.decodedBody += entry.decodedBody;
  if (entry.cached) t.cachedBody += entry.bytes;
  else {
    t.body += entry.bytes;
    if (entry.shippingBody === null) t.shippingBody = null;
    else if (t.shippingBody !== null) t.shippingBody += entry.shippingBody;
  }
}

// A cached DOM lookup and a loader read can share a single upload.
function milestones(sizes, assets, at) {
  const complete = (time) => Number.isFinite(time) && time <= at;
  for (const item of assets) {
    const type = sizes[item.kind];
    if (!type) continue;
    if (complete(item.used)) type.firstUse++;
    if (complete(item.decodedAt)) type.decodedFiles++;
    if (complete(item.uploadedAt)) type.uploadedFiles++;
  }
}

// Even an aborted fetch can have a response end and paid bytes.
// transferSize includes the browser's estimate for response headers.
function snapshot(records, assets, at) {
  if (!Number.isFinite(at)) return null;
  const sizes = {};
  const total = totals();
  const unmatched = new Set();
  let inFlight = 0;
  for (const entry of records) {
    if (entry.start > at) continue;
    const type = (sizes[entry.kind] ??= {
      requests: 0,
      firstUse: 0,
      decodedFiles: 0,
      uploadedFiles: 0,
      ...totals(),
    });
    type.requests++;
    if (entry.end > at || !entry.end) {
      inFlight++;
      continue;
    }
    if (entry.shippingBody === null) unmatched.add(entry.name);
    add(type, entry);
    add(total, entry);
  }
  milestones(sizes, assets, at);
  return { ...total, inFlight, unmatched: [...unmatched], sizes };
}

function file(url) {
  const name = url.startsWith('http')
    ? new URL(url).pathname
    : url.split('?')[0];
  return name === '/' ? '/index.html' : name;
}

// Changing probe code changes chunk hashes. Accept only a unique matching role.
function shipping(inventory) {
  const exact = new Map();
  const roles = new Map();
  const role = (name) => name.replace(/-[A-Za-z0-9_-]{8}\.(js|css)$/, '.$1');
  for (const item of inventory) {
    const { name } = item;
    exact.set(name, item);
    const key = role(name);
    roles.set(key, roles.has(key) ? null : item);
  }
  return (name) => exact.get(name) ?? roles.get(role(name)) ?? null;
}

function usesOf(samples) {
  const files = new Map();
  for (const [op, url, t, done] of samples) {
    if (!url) continue;
    const key = file(url);
    let stats = files.get(key);
    if (!stats) {
      stats = {
        name: key,
        kind: kindOf(key),
        used: null,
        decodeStart: null,
        decodedAt: null,
        uploadStart: null,
        uploadedAt: null,
        firstOp: null,
        decodes: 0,
        uploads: 0,
      };
      files.set(key, stats);
    }
    if (op === 'read' || op === 'play') {
      stats.used ??= t;
      stats.firstOp ??= op;
    } else if (op === 'decode') {
      stats.decodes++;
      stats.decodeStart ??= t;
      stats.decodedAt ??= done;
    } else if (op === 'upload') {
      stats.uploadStart ??= t;
      stats.uploadedAt ??= done;
      stats.uploads++;
    }
  }
  return [...files.values()];
}

function phaseAt(ordered, at) {
  if (!Number.isFinite(at)) return null;
  return ordered.findLast((row) => row[0] <= at)?.[1] ?? null;
}

// Attribute the first event of each kind independently. An arena can borrow
// the next backdrop during its pick, bind it in transit and draw it on entry.
function agenda({ marks, levels, events }) {
  let n = (levels?.[0]?.stop ?? 0) + 1;
  const points = [
    [0, 'title'],
    [marks.play, n + '.setup'],
    [marks.control0Draw, n + '.frame'],
  ];
  for (const [tick, type, phase, at] of events ?? []) {
    if (type !== 'phase' || tick === 0) continue;
    if (phase === 'intro') n++;
    points.push([at, n + '.' + phase]);
  }
  const ordered = points
    .filter(([at]) => Number.isFinite(at))
    .sort((a, b) => a[0] - b[0]);
  return (at) => phaseAt(ordered, at);
}

function schedule(data, entries, assets, project) {
  const rows = new Map();
  const when = agenda(data);
  function line(name) {
    const release = project(name);
    const row = {
      name,
      release: release?.name ?? null,
      bytes: release?.bytes ?? null,
      wire: release?.wire ?? null,
      requests: 0,
      fetched: null,
      decoded: null,
      uploaded: null,
      used: null,
    };
    rows.set(name, row);
    return row;
  }
  for (const entry of entries) {
    const row = rows.get(entry.name) ?? line(entry.name);
    row.requests++;
    row.fetched ??= when(entry.start);
  }
  for (const asset of assets) {
    const row = rows.get(asset.name) ?? line(asset.name);
    row.decoded = when(asset.decodedAt);
    row.uploaded = when(asset.uploadedAt);
    row.used = when(asset.used);
  }
  return [...rows.values()];
}

// Only a full response can stand in for the release file. Keep the
// observed wire bytes of aborted requests, failures and partial reads.
function shippedBody(cached, partial, bytes, release) {
  if (cached) return 0;
  if (partial) return bytes;
  return release?.wire ?? null;
}

/** Network completion, first application use, decode completion and GL submission are independent facts. */
export function profileFiles(data, inventory) {
  const assets = usesOf(data.assets);
  const project = shipping(inventory);
  const entries = data.resources.map(
    ([url, start, end, transferSize, bytes, decodedBody, via, status]) => {
      const name = file(url);
      const release = project(name);
      // A title music request can be stopped after its 200 headers, before a
      // single byte of the song arrives. A 304 can also have an empty body.
      const headersOnly =
        status === 200 &&
        transferSize > 0 &&
        bytes === 0 &&
        decodedBody === 0 &&
        release?.wire > 0;
      const unconfirmed = status === 0 || status >= 400 || headersOnly;
      // Revalidation can report the cached body's original size plus a
      // headers-only 300 byte transfer, even with a reported status of 200.
      const cached =
        (transferSize === 0 && !unconfirmed) ||
        status === 304 ||
        (transferSize === 300 && bytes > 0);
      return {
        url,
        name,
        kind: kindOf(name),
        start,
        end,
        transferSize,
        bytes,
        decodedBody,
        via,
        status,
        cached,
        unconfirmed,
        shippingBody: shippedBody(
          cached,
          unconfirmed || status === 206,
          bytes,
          release,
        ),
      };
    },
  );
  const m = data.marks;
  const stage = (at) => snapshot(entries, assets, at);
  const finish = Math.max(
    data.rows.at(-1)?.[7] ?? 0,
    data.maintenance?.at(-1)?.[7] ?? 0,
  );
  const album = {
    firstCode: stage(m.app),
    title: stage(m.title),
    press: stage(m.start),
    play: stage(m.play),
    kit: stage(m.kit),
    firstDraw: stage(m.control0Draw),
    control: stage(m.control0Presented),
    wave: stage(m.wave),
    hit: stage(m.hitPresented),
    boss: stage(m.boss),
    again: stage(m.control1Presented),
    cancelled: stage(m.cancelled),
    failure: stage(m.failed),
    retry: stage(m.retry),
    finish: stage(finish || m.failed),
  };
  entries.sort((a, b) => a.start - b.start);
  return {
    album,
    assets,
    entries,
    dependencies: schedule(data, entries, assets, project),
  };
}
