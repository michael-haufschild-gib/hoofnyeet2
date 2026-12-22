/**
 * Loaded by Playwright before navigation. All event and frame rows stay in
 * this tab until collection. No message, console write or IPC per frame.
 */
const config = globalThis.__profilePlan;
const now = () => performance.now();
const marks = {};
const visuals = new Set();
const resources = [];
const peak = {};
const levels = [];
const failures = [];
const starts = [];
const heard = [];
const actions = [];
const physical = [];
const due = [];
const events = [];
const presented = [];
const pressures = [];
const assets = [];
let fight = -1;
let selection = null;
let segment = 0;
const clock = { corrections: 0, rebases: 0, missingFrames: 0, uncuedFrames: 0 };

let rendered = 0;
let callbacks = 0;
let lost = 0;
let previousLost = 0;
let last = 0;
let lastPose;
let posed = 0;
let gestures = 0;
const poses = [];
const stance = {};
function pose(world, facing, kickAt) {
  if (fight !== 0 || poses.length > 80) return;
  if (gestures && gestures <= posed) return;
  stance.world = world;
  stance.facing = facing;
  stance.kickAt = kickAt;
  if (gestures) stance.at = now();
}

// A presenter may update its pose behind the perk tray without submitting it.
function recordPose(tickNo) {
  const { world, facing, kickAt, at } = stance;
  if (!world) return;
  if (gestures) {
    posed = gestures;
    const moved = lastPose?.some((x, i) => world[i] !== x) ?? false;
    poses.push([tickNo, at, facing, kickAt, moved]);
    if (moved) marks.pose ??= at;
  }
  lastPose ??= world.slice();
  lastPose.set(world);
}
const portions = 12;
const frames = new Float64Array(portions * config.frames);
const reasons = Array.from({ length: config.frames });
performance.setResourceTimingBufferSize(8192);

function mark(id) {
  marks[id] ??= now();
}

function picture(raw, exists) {
  if (!exists) {
    if (!visuals.has('missing:' + raw)) failures.push(['picture', raw, now()]);
    visuals.add('missing:' + raw);
    return;
  }
  if (visuals.has(raw)) return;
  visuals.add(raw);
  assets.push(['read', raw, now()]);
}

let gpu;
let resident = 0;
function meter(line, bytes) {
  const p = peak[line];
  p.bytes = bytes;
  if (bytes <= p.peak) return;
  p.peak = bytes;
  if (bytes > p.cap) pressures.push([line, bytes, now()]);
}

// A fit predates scene construction. Read live owners and idle targets
// independently so observation never mutates a tier or admission decision.
function measure() {
  if (gpu) meter('gpu', resident + gpu());
}

function hold(line, delta, group) {
  // Image and MP3 slots already report their exact contents through charge().
  const inSlots = line === 'imageCopies' || line === 'encodedAudio';
  if (!delta || (inSlots && group !== undefined)) return;
  if (line !== 'gpu') return meter(line, peak[line].bytes + delta);
  if (group.startsWith('render:') && group !== 'render:files') return;
  // Another owner can be in the middle of disposal. Walk the tree only
  // between frames. Track transient texture residency here as a floor.
  resident += delta;
  meter('gpu', resident);
}

function bitmap(image, sign) {
  if (image) hold('imageCopies', sign * image.width * image.height * 4);
}

function charge(slot, result) {
  if (slot.entry.kind === 'font') return;
  const delta = (result?.bytes.byteLength ?? 0) - (slot.bytes?.byteLength ?? 0);
  hold(slot.entry.kind === 'audio' ? 'encodedAudio' : 'imageCopies', delta);
  bitmap(slot.bitmap, -1);
  bitmap(result?.bitmap, 1);
}

function release(bytes, group) {
  if (bytes)
    for (const key of Object.keys(bytes)) hold(key, -bytes[key], group);
}

function level(state) {
  fight++;
  previousLost = lost;
  levels.push({
    at: now(),
    seed: state.seed,
    stop: state.stop,
    checkpoint: structuredClone(state.checkpoint),
    route: [...state.route],
    phase: state.phase,
    score: state.tally.score,
    perks: [...state.perks],
  });
  mark('entry' + fight);
}

function tick(t, state, batch) {
  last = t;
  if (t === config.reachable) mark('reachable');
  if (t === config.end) mark('end');
  for (const e of batch) noteEvent(e, t);
}

function noteEvent(e, t) {
  if (e.type === 'wave' || e.type === 'phase')
    events.push([t, e.type, e.phase ?? e.wave, now()]);
  if (e.type === 'dead') mark('death');
  if (e.type === 'wave') mark('wave');
  if (e.type === 'phase' && e.phase === 'boss') mark('boss');
  if (e.type === 'kick' || e.type === 'hit') impact(e, t);
}

function impact(e, t) {
  if (fight !== 0 || marks[e.type] !== undefined) return;
  mark(e.type);
  events.push([t, e.type, e.side, now()]);
}

function action(s, batch) {
  if (!batch.length) return;
  const at = now();
  for (const press of batch) {
    actions.push([s.step + 1, press, at, fight]);
    // The runner clears held chords on resume. No finger or leg moved.
    if (config.replay || press !== 'cancel') gestures++;
  }
}

function input(value, ms, replay) {
  physical.push([last + 1, value, ms, now(), replay, fight]);
}

function voice(plan, ahead, mixer) {
  const at = now();
  const file = '/audio/' + plan.sound + '.mp3';
  if (plan.bus === 'music')
    starts.push([file, at, at + ahead * 1000, plan.rate, mixer * 1000]);
  if (visuals.has(file)) return;
  visuals.add(file);
  assets.push(['play', file, at]);
}

function music(drift, cued, rebased, source) {
  if (rebased) clock.rebases++;
  if (drift === null || source === 'wall') {
    if (cued) clock.missingFrames++;
    else clock.uncuedFrames++;
  } else if (heard.length < config.frames) heard.push(Math.abs(drift) * 1000);
}

function track(id, how, outcome, device) {
  events.push([last, how, id, now(), outcome]);
  if (outcome !== 'started' && outcome !== 'scheduled') return;
  if (how === 'reseek') clock.corrections++;
  starts.at(-1).push(device.latencyS * 1000, device.source);
}

function options(selected, free) {
  if (marks.play !== undefined && selection === null)
    selection = structuredClone({ ...selected, free });
  if (config.freeLevel && config.options.seed !== selected.seed)
    failures.push(['free', selected.seed, now()]);
  if (
    selected.resume?.stop !== config.options.resume?.stop ||
    selected.resume?.seed !== config.options.resume?.seed
  )
    failures.push(['checkpoint', selected.resume?.stop ?? -1, now()]);
  return (
    config.replay?.header.options ?? { ...selected, seed: config.options.seed }
  );
}

function seen(name, at, tickNo) {
  const id = name + 'Draw';
  if (marks[id] !== undefined) return;
  marks[id] = at;
  presented.push([name, tickNo, at]);
  requestAnimationFrame(() => mark(name + 'Presented'));
}

function present(at, tickNo) {
  if (
    marks['control' + fight + 'Draw'] === undefined &&
    document.querySelector('.fury-pause') &&
    document.querySelector('.fury-arena canvas')
  )
    seen('control' + fight, at, tickNo);
  if (marks.kick) seen('kick', at, tickNo);
  if (marks.hit) seen('hit', at, tickNo);
  if (marks.resume && !marks.resumeDraw) seen('resume', at, tickNo);
}

function skipReason(paused, allowed, painted) {
  if (paused) return painted ? 'pausedDraw' : 'paused';
  if (painted) return null;
  return allowed ? 'covered' : 'capped';
}

function frame(
  ms,
  start,
  step,
  govern,
  draw,
  submit,
  done,
  tickNo,
  paused,
  dropped,
  tier,
  allowed,
  painted,
) {
  measure();
  lost = previousLost + dropped;
  const reason = skipReason(paused, allowed, painted);
  if (!reason) {
    recordPose(tickNo);
    present(done, tickNo);
    rendered++;
    if (fight === 0 && start >= marks.control0Presented + 10000)
      marks.tenSeconds ??= start;
  }
  stance.world = null;
  const n = callbacks++;
  let i = n * portions;
  if (i >= frames.length) return;
  if (reason === 'covered' && reasons[n - 1] !== reason) segment++;
  reasons[n] = reason;
  frames[i++] = ms;
  frames[i++] = start;
  frames[i++] = step - start;
  frames[i++] = govern - step;
  frames[i++] = draw - govern;
  frames[i++] = submit - draw;
  frames[i++] = done - submit;
  frames[i++] = done;
  frames[i++] = tickNo;
  frames[i++] = fight;
  frames[i++] = tier;
  frames[i] = segment;
}

function resource(r) {
  if (!r.name.startsWith(location.origin + '/')) return;
  resources.push([
    r.name.slice(location.origin.length),
    r.startTime,
    r.responseEnd,
    r.transferSize,
    r.encodedBodySize,
    r.decodedBodySize,
    r.initiatorType,
    r.responseStatus ?? null,
  ]);
}

function collect() {
  measure();
  for (const item of performance.getEntriesByType('resource')) resource(item);
  for (const item of performance.getEntriesByType('navigation')) resource(item);
  const rows = [];
  const maintenance = [];
  for (let i = 0; i < Math.min(callbacks, config.frames); i++) {
    const row = Array.from(frames.subarray(i * portions, (i + 1) * portions));
    if (reasons[i]) {
      row.push(reasons[i], rows.length);
      maintenance.push(row);
    } else rows.push(row);
  }
  return {
    startedAt: performance.timeOrigin,
    marks,
    rows,
    maintenance,
    callbacks,
    resources,
    levels,
    assets,
    heard,
    peak,
    failures,
    starts,
    actions,
    events,
    physical,
    due,
    poses,
    presented,
    pressures,
    rendered,
    clock,
    selection,
    lost,
    last,
    visibility: document.visibilityState,
  };
}

const probe = {
  boot: config.freeLevel ? { seed: config.options.seed } : {},
  options,
  level,
  track,
  pause: () => segment++,
  budget(caps) {
    for (const [key, cap] of Object.entries(caps))
      peak[key] = { bytes: 0, cap, peak: 0 };
  },
  charge,
  bitmap,
  watch(page, pool) {
    gpu = () => page.bytes() + pool();
  },
  frame,
  music,
  mark,
  pose,
  hold,
  release,
  action,
  tick,
  input,
  picture,
  voice,
  collect,
  marks,
  preview(mode, selected) {
    const tour = config.options.resume ? 'continue' : 'fresh';
    const target = config.freeLevel ?? tour;
    return (mode.freeLevel ?? mode) === target ? options(selected) : selected;
  },
  firstLog: (log) => (fight < 0 ? (config.replay ?? log) : log),
  eligible(value, tick, when, stamp) {
    due.push([tick, value, when, now(), fight, stamp]);
  },
  get tickNo() {
    return last;
  },
  decoded: (url, start) => assets.push(['decode', url, start, now()]),
  upload: (url, start) => assets.push(['upload', url, start, now()]),
  miss: (id) => failures.push(['missing', id, now()]),
};
globalThis.__furyBench = probe;
