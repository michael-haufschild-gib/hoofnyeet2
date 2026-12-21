import { writeSummary } from '../../../../tooling/portable/source.mjs';
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { join } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { local, home, repo, pretty, digest } from '../sources.mjs';
import { bill, sources } from './props.mjs';
import { draw } from './pose.mjs';
import { lua, textModule } from './media.mjs';
import { importGameSource } from '../../../../tooling/portable/runtime.mjs';
const { FakeBitmap } = await importGameSource('packages/testkit/src/index.ts');
const { FuryArt } = await importGameSource('games/fury/src/view/art.ts');
const { FootworkShow, bookTour } = await importGameSource(
  'games/fury/src/view/footwork/performance.ts',
);
const { FOOTWORK } = await importGameSource('games/fury/src/sim/footwork.ts');
const { commandShow } = await importGameSource(
  'games/fury/src/sim/types/command.ts',
);
const { STEP } = await importGameSource('games/fury/src/sim/tuning.ts');
const sharp = local('sharp');
sharp.concurrency(1);
sharp.cache(false);
const destination = join(home, 'work/local/Shows');
mkdirSync(destination, { recursive: true });
const stats = {
  clips: 0,
  frames: 0,
  nodes: 0,
  peak: 0,
  meshes: 0,
  crops: 0,
  contacts: 0,
  visuals: 0,
  cleanCuts: 0,
};
const clips = {};
const seen = new Set();

function contact(book, entry, art, show, textures, strike, order) {
  const { spec, figure } = entry;
  const blow = spec.strikes[strike];
  const direction = -blow.side * figure.side || (order % 2) * 2 - 1;
  const x = 300 + (95 + order * 21) * direction;
  const y = 342 - (order % 3) * 14;
  const h = 72;
  const base = art.actor('sheep');
  const portrait = new base.constructor({
    source: base.source,
    frame: base.frame.clone(),
  });
  const id = 'guest/' + strike + '/' + order;
  textures.set(portrait, id);
  book[id] = [strike, order, blow.tick, x, y, h, direction];
  show.hit(x, y, h, portrait, strike);
  stats.contacts++;
  return portrait;
}
function moments(score) {
  const points = new Set();
  for (let i = 0; i < score.ticks + 500; i += 4) points.add(i);
  for (const blow of score.strikes) {
    for (const shift of [-1, 0, 1, 3])
      if (blow.tick + shift >= 0) points.add(blow.tick + shift);
  }
  return Array.from(points).sort((a, b) => a - b);
}
function medal(gold) {
  const { tx, ty, a, b, c, d } = gold.getGlobalTransform();
  const width = gold.getLocalBounds().width * Math.hypot(a, b);
  const sign = a * d - b * c < 0 ? -1 : 1;
  const turn = (Math.atan2(sign * b, sign * a) * 180) / Math.PI;
  const pose = [tx, ty, width, turn].map((value) => Math.round(value * 4));
  assert.ok(pose.every(Number.isFinite));
  return pose;
}

// A miss can have an independent follow-through. Replay every empty lane from source.
function emptyLane(figure, show, textures, labels, frames) {
  show.start(figure.code, figure.side);
  const gold =
    figure.code === 'LLRLR.LRL' && show.view.getChildByLabel('gold', true);
  for (const frame of frames) {
    assert.ok(show.draw(frame[0] * STEP, 600, 500));
    if (gold) assert.equal(gold.visible, false);
    const empty = draw(show.view, textures, labels, stats);
    const unseated = frame[1].filter(
      ([key]) => !/^~?guest[/]/.test(labels[key - 1]),
    );
    if (isDeepStrictEqual(empty, unseated)) continue;
    const variant = (frame[2] ??= {});
    variant.empty = empty;
    stats.cleanCuts++;
    stats.peak = Math.max(stats.peak, empty.length);
  }
  show.stop();
  if (gold) {
    assert.ok(frames.some((row) => row[2]?.gold));
    assert.ok(frames.some((row) => row[2]?.empty));
  }
}
function sample(figure, art, show, textures) {
  const spec = commandShow(figure.code);
  const seats = {},
    frames = [],
    labels = [],
    guests = [];
  let peak = 0;
  let end = 0;
  show.start(figure.code, figure.side);
  const alley = figure.code === 'LLRLR.LRL';
  const gold = alley && show.view.getChildByLabel('gold', true);
  if (alley) assert.ok(gold);
  for (const time of moments(spec)) {
    addGuests({ spec, time, figure, art, show, textures, seats, guests });
    if (!show.draw(time * STEP, 600, 500)) {
      end = time;
      break;
    }
    const items = draw(show.view, textures, labels, stats);
    peak = Math.max(peak, items.length);
    const row = [time, items];
    if (gold && gold.visible) row.push({ gold: medal(gold) });
    frames.push(row);
  }
  assert.ok(
    peak > 0 && end >= spec.ticks,
    'missing performance ' + figure.code + ' ' + peak + ' ' + end,
  );
  finishSample({ spec, frames, figure, labels, seats, show, guests, textures });
  emptyLane(figure, show, textures, labels, frames);
  stats.peak = Math.max(stats.peak, peak);
  stats.frames += frames.length;
  stats.clips++;
  return { side: figure.side, frames, seats, labels, finish: end, peak };
}
const seenIn = (labels, id) => labels.includes(id) || labels.includes('~' + id);
function deliver(figure, take) {
  const id = figure.code.replace('.', '_');
  const origin = 'choreography.mjs from FootworkShow ' + figure.code;
  const labels = take.labels.map((key) => {
    const seat = key.replace(/^~/, '');
    return seat.startsWith('guest/')
      ? { seat, flip: key.startsWith('~') ? '~' : '' }
      : { key };
  });
  const seats = Object.fromEntries(
    Object.entries(take.seats).filter(([key]) => seenIn(take.labels, key)),
  );
  const leads = Object.values(seats).filter((s) => !s[1]);
  for (const [i, point] of leads.entries()) assert.equal(point[0], i);
  const peak = Math.max(
    take.peak,
    ...take.frames.map((r) => r[2]?.empty?.length || 0),
  );
  const full = { ...take, seats, labels, leads, peak };
  let data = lua(full);
  let extra;
  // Preserve both scored and empty descents, split oversized tracks between frames.
  if (Buffer.byteLength(data) >= 179000) {
    const half = Math.ceil(take.frames.length / 2);
    const name = id + '_end';
    textModule(destination, name, origin, lua(take.frames.slice(half)));
    extra = {
      id: name,
      digest: digest(readFileSync(join(destination, name + '.luau'))),
    };
    const head = lua({ ...full, frames: take.frames.slice(0, half) });
    data =
      '(function() local clip=' +
      head +
      '\n' +
      'for _,frame in ipairs(require("./' +
      name +
      '")) do table.insert(clip.frames,frame) end\nreturn clip end)()';
  }
  textModule(destination, id, origin, data);
  const digestFile = digest(readFileSync(join(destination, id + '.luau')));
  clips[figure.code] = {
    id,
    digest: digestFile,
    extra,
    peak,
    frames: take.frames.length,
    finish: take.finish,
    seats: Object.keys(take.seats).length,
    portraits: Object.keys(take.seats).filter((k) => seenIn(take.labels, k))
      .length,
    keys: take.labels.filter((k) => !k.replace(/^~/, '').startsWith('guest/')),
  };
}

await bookTour(FOOTWORK.length);
const art = new FuryArt();
const show = new FootworkShow(art);
const oldFetch = globalThis.fetch;
const oldImage = Object.getOwnPropertyDescriptor(
  globalThis,
  'createImageBitmap',
);
const owners = [];
const { shaderCanvas } = await importGameSource(
  'games/fury/tests/support/shader-canvas.ts',
);
const releaseProbe = [];
shaderCanvas({ after: (fn) => releaseProbe.push(fn) });
try {
  globalThis.fetch = async (input) => {
    const path = new URL(
      input instanceof Request ? input.url : input,
      'https://local.invalid',
    ).pathname;
    assert.ok(sources.includes(path), path);
    return new Response(readFileSync(join(repo, 'public', path)), {
      headers: { 'Content-Type': 'image/webp' },
    });
  };
  // CPU metadata only. The actual cutouts have independent pixel and digest checks in media.mjs.
  globalThis.createImageBitmap = async (blob) => {
    const raw = Buffer.from(await blob.arrayBuffer());
    const { width, height } = await sharp(raw).metadata();
    const bitmap = new FakeBitmap(width, height);
    owners.push(bitmap);
    return bitmap;
  };
  for (const path of sources) await art.load(path);
  const mappings = new Map([[art.actor('sheep'), 'a/sheep']]);
  for (const item of await bill()) {
    const texture = item.texture(art);
    assert.ok(texture.width > 1 && texture.height > 1, item.id);
    assert.ok(!mappings.has(texture), 'ambiguous cell ' + item.id);
    mappings.set(texture, item.id);
  }
  for (const figure of FOOTWORK)
    deliver(figure, sample(figure, art, show, mappings));
} finally {
  show.dispose();
  art.dispose();
  for (const fn of releaseProbe) fn();
  globalThis.fetch = oldFetch;
  if (oldImage)
    Object.defineProperty(globalThis, 'createImageBitmap', oldImage);
  else delete globalThis.createImageBitmap;
}
assert.ok(owners.length > 0 && owners.every((b) => !b.open));
assert.equal(stats.clips, FOOTWORK.length);
const coverage = { ...stats, textures: seen.size, clips };
writeFileSync(join(home, 'work/shows.json'), pretty(coverage));
writeSummary(stats);

const imports = Object.entries(clips).map(
  ([code, c]) =>
    ' [' + JSON.stringify(code) + ']=require("./local/Shows/' + c.id + '"),',
);
writeFileSync(
  join(home, 'work/performances.luau'),
  'return {\n' + imports.join('\n') + '\n}\n',
);

function addGuests({ spec, time, figure, art, show, textures, seats, guests }) {
  for (const [index, strike] of spec.strikes.entries()) {
    if (time !== strike.tick) continue;
    const count = strike.count === 'all' ? 8 : strike.count;
    for (let position = 0; position < count; position++) {
      guests.push(
        contact(seats, { spec, figure }, art, show, textures, index, position),
      );
    }
  }
}
function finishSample({
  spec,
  frames,
  figure,
  labels,
  seats,
  show,
  guests,
  textures,
}) {
  for (const blow of spec.strikes)
    assert.ok(
      frames.some((r) => r[0] === blow.tick),
      'missing impact ' + figure.code,
    );
  for (const text of labels) seen.add(text.replace(/^~/, ''));
  for (const id of Object.keys(seats)) if (seenIn(labels, id)) stats.visuals++;
  show.stop();
  for (const portrait of guests) {
    textures.delete(portrait);
    portrait.destroy(false);
  }
}
