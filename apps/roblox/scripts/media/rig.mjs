import { writeSummary } from '../../../../tooling/portable/source.mjs';
import { home, repo, json, pretty, digest } from '../sources.mjs';
import { textModule, lua } from './media.mjs';
import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

import {
  importGameSource,
  furySim,
  core,
} from '../../../../tooling/portable/runtime.mjs';
const rigkit = await importGameSource('packages/rig/src/index.ts');
const { PONY, PONY_FRAMES } = await importGameSource(
  'games/fury/src/rigs/pony.ts',
);
const { PONY_LOOPING } = await importGameSource(
  'games/fury/src/rigs/pony-moves.ts',
);
const { ponyPoseLayer } = await importGameSource(
  'games/fury/src/rigs/pony-layer.ts',
);
const { PONIES } = await importGameSource('games/fury/src/content/ponies.ts');
const { SPECIAL_POOL } = await importGameSource(
  'games/fury/src/sim/types/special.ts',
);
const {
  compileRig,
  composeSkin,
  createPose,
  playClip,
  setupPose,
  sample,
  solveWorld,
  solveSocket,
  skinAttachment,
  IDENTITY_AFFINE,
} = rigkit;
const result = compileRig(PONY, PONY_FRAMES);
assert.ok(result.ok, JSON.stringify(result.error));
const r = result.value;
const skin = composeSkin(r, ['buttercup']);
const recordedSkin = composeSkin(r, ['default']);
const names = r.slots;
const layer = ponyPoseLayer(r);
const images = json(join(home, 'work/media-meta.json')).index;
const sockets = ['hoof', 'hats'];
const destination = join(home, 'work/local/Poses');
const labels = [],
  clips = {};
const trim = (x) => Math.round(x * 1000) / 1000;
let maxSkew = 0;
function transform(p, index, printed) {
  const attachment = skinAttachment(r, printed, index, p.attachment[index]);
  assert.equal(attachment?.type, 'region');
  const { frame, x, y, rotation, w, h, pivot } = attachment;
  assert.ok(images[frame] && images['~' + frame], frame);
  const o = r.slotBone[index] * 6;
  const [a, b, c, d, tx, ty] = p.world.slice(o, o + 6);
  const cos = Math.cos(rotation),
    sin = Math.sin(rotation);
  const sx = a * cos + c * sin,
    sy = b * cos + d * sin;
  const ux = c * cos - a * sin,
    uy = d * cos - b * sin;
  const dx = (0.5 - pivot[0]) * w,
    dy = (0.5 - pivot[1]) * h;
  const mx = tx + a * x + c * y + sx * dx + ux * dy,
    my = ty + b * x + d * y + sy * dx + uy * dy;
  const skew = Math.abs(sx * ux + sy * uy);
  maxSkew = Math.max(maxSkew, skew);
  if (!labels.includes(frame)) labels.push(frame);
  return [
    labels.indexOf(frame) + 1,
    trim(mx),
    trim(my),
    trim((Math.atan2(sy, sx) * 180) / Math.PI),
    trim(Math.hypot(sx, sy) * w),
    trim(Math.hypot(ux, uy) * h),
    index + 1,
    p.rgba[index] >>> 8,
  ];
}

function pose(p, printed = skin) {
  const actor = [...p.order].map((id) => transform(p, id, printed));
  for (const id of sockets) {
    const raw = new Float64Array(6);
    solveSocket(r, p, id, raw);
    actor.push([
      trim(raw[4]),
      trim(raw[5]),
      trim((Math.atan2(raw[1], raw[0]) * 180) / Math.PI),
    ]);
  }
  return actor;
}

function compileClip(name, layers) {
  const tracks = [];
  const duration = Math.max(...layers.map((id) => PONY.clips[id].duration));
  const span = Math.max(1, Math.round(duration * furySim.hz));
  const loop = PONY_LOOPING.has(name);
  for (const [n, id] of layers.entries()) playClip(tracks, n, id, { loop });
  const p = createPose(r);
  const frames = [];
  const events = layers.flatMap((id) =>
    (PONY.clips[id].events || []).map(({ name, t }) => [
      Math.round(t * furySim.hz),
      name,
    ]),
  );
  for (let tick = 0; tick <= span; tick += 2) {
    for (const track of tracks) track.time = tick / furySim.hz;
    sample(r, tracks, 0, p);
    solveWorld(r, p, IDENTITY_AFFINE);
    frames.push(pose(p));
  }
  textModule(
    destination,
    name,
    'rig.mjs from PONY ' + layers.join('+'),
    lua(frames),
  );
  clips[name] = { span, loop, events, samples: frames.length };
}

function trace() {
  const reference = json(
    join(repo, 'games/fury/tests/fixtures/pony-pose-trace.json'),
  );
  const errors = [];
  const p = createPose(r);
  let total = 0;
  for (const [i, frame] of reference.frames.entries()) {
    const last = reference.kicks.filter((k) => k.frame <= i).at(-1);
    setupPose(r, p);
    const kick = last
      ? { at: reference.frames[last.frame].t, grade: last.grade, y: last.y }
      : null;
    layer(r, p, {
      time: frame.t,
      kick,
      hitAt: null,
      rampage: false,
      swagger: 0,
      cool: false,
      lastHeart: false,
    });
    solveWorld(r, p, IDENTITY_AFFINE);
    const body = r.boneIndex.get('body') * 6;
    const beats = (frame.t - reference.grid.zero) / reference.grid.beat;
    const lift = core.dmath.exp(-(beats - Math.floor(beats)) * 5) * 3;
    const source = [frame.rig[0], frame.rig[1] - lift, frame.rig[2]];
    for (let c = 0; c < 3; c++)
      assert.ok(Math.abs(source[c] - p.local[body + c]) < 1e-6);
    function framePoint(x, y) {
      const [tx, ty, rotation] = source;
      return [
        tx + Math.cos(rotation) * x - Math.sin(rotation) * y,
        ty + Math.sin(rotation) * x + Math.cos(rotation) * y,
      ];
    }
    const rows = pose(p, recordedSkin);
    for (const [idx, slot] of names.entries()) {
      const [x, y, turn, w, h, attachment] = frame.parts[slot];
      assert.equal(r.attachments[p.attachment[idx]], attachment);
      const image = skinAttachment(r, recordedSkin, idx, p.attachment[idx]);
      const dx = (0.5 - image.pivot[0]) * w,
        dy = (0.5 - image.pivot[1]) * h;
      const [mx, my] = framePoint(
        x + Math.cos(turn) * dx - Math.sin(turn) * dy,
        y + Math.sin(turn) * dx + Math.cos(turn) * dy,
      );
      const drawn = rows.find((row) => row[6] === idx + 1);
      errors.push(Math.hypot(mx - drawn[1], my - drawn[2]));
      total++;
    }
    const head = frame.parts.head,
      shoe = frame.parts.backLeg2;
    const near = (point, slot) =>
      errors.push(
        Math.hypot(point[0] - rows[slot][0], point[1] - rows[slot][1]),
      );
    const [x, y, a] = head;
    near(
      framePoint(
        x - 6 * Math.cos(a) + 30 * Math.sin(a),
        y - 6 * Math.sin(a) - 30 * Math.cos(a),
      ),
      8,
    );
    const length = PONY.sockets.hoof.x;
    const leg = (length * shoe[4]) / PONY.skins.default.backLeg2.straightLeg.h;
    near(
      framePoint(
        shoe[0] - leg * Math.sin(shoe[2]),
        shoe[1] + leg * Math.cos(shoe[2]),
      ),
      7,
    );
    total += 2;
  }
  const max = Math.max(...errors);
  assert.ok(max < 0.001, 'anchor error ' + max);
  return { frames: reference.frames.length, points: total, max };
}
mkdirSync(destination, { recursive: true });
for (const id of Object.keys(PONY.clips)) compileClip(id, [id]);
for (const [body, leg] of [
  ['buck', 'hoof'],
  ['yeetBuck', 'yeet'],
  ['buck', 'hoofHook'],
  ['yeetBuck', 'yeetHook'],
  ['buck', 'hoofMiss'],
  ['yeetBuck', 'yeetMiss'],
  ['skyBuck', 'hoofHigh'],
  ['yeetLift', 'yeetHigh'],
  ['splits', 'scissors'],
  ['flyingHoof', 'hoofHook'],
  ['flyingYeet', 'yeetHook'],
])
  compileClip(body + '_' + leg, [body, leg]);
assert.ok(maxSkew < 0.001, 'requires baking sheared sprite ' + maxSkew);
for (const id of SPECIAL_POOL) assert.ok(clips[id], id);
const anchors = trace();
const faces = PONY.skins.buttercup.head;
const meta = {
  clips,
  labels,
  slots: names,
  sockets,
  bones: r.bones,
  skins: PONIES,
  faces,
  step: 2,
};
textModule(
  join(destination, '..'),
  'Pony',
  'rig.mjs from games/fury/src/rigs/pony.ts',
  lua(meta),
);
const bindings = Object.keys(clips)
  .map((k) => ' [' + JSON.stringify(k) + ']=require("./Poses/' + k + '"),')
  .join('\n');
textModule(
  join(destination, '..'),
  'Resources',
  'rig.mjs from rig clips',
  '{\n' + bindings + '\n}',
);
const receipt = { ...meta, anchors, maxSkew, rig: digest(pretty(PONY)) };
writeFileSync(join(home, 'work/rig.json'), pretty(receipt));
writeSummary({
  anchors,
  maxSkew,
  clips: Object.keys(clips).length,
  frames: Object.values(clips).reduce((n, t) => n + t.samples, 0),
});
