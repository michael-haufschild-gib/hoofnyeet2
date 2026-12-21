import { webEntry } from '../../gates/roots.mjs';

/**
 * Attach observations only to the private benchmark build. Each anchor is
 * counted so changing a producer cannot silently zero out one of the columns.
 */
const M = 'globalThis.__furyBench';
const GAME = 'games/fury/src/';
const PACKAGES = 'packages/';
const edits = [
  [webEntry(), 'const element =', M + '.mark("app");\n$&'],
  [
    GAME + 'ui/fury-app.tsx',
    'const options = optionsFor(plan, save, FURY_BOOT.seed);',
    M +
      '.mark("play");\nconst options = ' +
      M +
      '.options(optionsFor(plan, save, FURY_BOOT.seed),plan.free);',
  ],
  [
    GAME + 'ui/title-plan.ts',
    'export const FURY_BOOT = readBoot();',
    'export const FURY_BOOT = {...readBoot(),...' + M + '.boot};',
  ],
  [
    GAME + 'ui/title-plan.ts',
    'const options = optionsFor(plan, save, FURY_BOOT.seed);',
    'const options = ' +
      M +
      '.preview(mode,optionsFor(plan, save, FURY_BOOT.seed));',
  ],
  [
    PACKAGES + 'host/src/level.ts',
    'const created: E[] = [];',
    'log = ' +
      M +
      '.firstLog(log); if(log) assertReplays(sim, options, log); $&',
  ],
  [
    PACKAGES + 'core/src/inputs.ts',
    'this.due[i] = due;',
    M + '.eligible(this.actions[i], tick, due, this.eventMs[i]); $&',
  ],
  [
    GAME + 'ui/fury-app.tsx',
    "show({ kind: 'failed', plan, reloadHost: stuck ? host : null });",
    M + '.mark("failed");$&',
  ],
  [
    GAME + 'ui/fury-app.tsx',
    "const ticket = loadingTicket(plan.resume?.stop ?? 0, 'launch');",
    // Bind the prefix when the ticket opens. Old downloads can settle after Retry.
    '$&\nconst progress = ' +
      M +
      '.marks.failed === undefined ? "mediaSet" : "retrySet";\n' +
      'ticket.ready.subscribe(count => ' +
      M +
      '.mark(progress + count));',
  ],
  [GAME + 'view/context.ts', 'keepArt();', '$&' + M + '.mark("kit");'],
  [
    GAME + 'ui/fury-app.tsx',
    "show({ kind: 'run', plan, match, ticket });",
    M + '.mark("run");$&',
  ],
  [
    GAME + 'view/pony-view.ts',
    'this.plant(time - winningDelay(s));',
    '$&' + M + '.pose(this.pose.world, this.facing, s.pony.lastKick.at);',
  ],
  [
    GAME + 'sim/def.ts',
    'step(s, actions, out) {',
    '$&' + M + '.action(s,actions);',
  ],
  [
    GAME + 'view/scene.ts',
    'this.cues.at(t.tick, s);',
    '$&' + M + '.tick(t.tick,live,events);',
  ],
  [
    GAME + 'audio/music.ts',
    'if (Math.abs(ahead) > slack)',
    M +
      '.music(this.seen,this.cued!==null,Math.abs(ahead)>slack,this.clock.source); $&',
  ],
  [
    GAME + 'audio/music.ts',
    'this.planned = sounding ? this.clock.device(0) : null;',
    '$&' + M + '.track(cued.track,how,outcome,this.clock);',
  ],
  [
    GAME + 'view/art.ts',
    'return this.loaded.get(path) ?? Texture.EMPTY;',
    M + '.picture(path, this.loaded.has(path));$&',
  ],
  [
    GAME + 'view/art.ts',
    'const sheet = this.loaded.get(path);',
    '$&' + M + '.picture(path,!!sheet);',
    2,
  ],
  [
    GAME + 'audio/audio.ts',
    'const decoded = await this.engine.sounds.decode(id, bytes, {',
    'const decoding = performance.now();$&',
  ],
  [
    GAME + 'audio/audio.ts',
    'if (this.retired(id, theme)) this.retiring.add(id);',
    'if(decoded.ok) ' + M + '.decoded("/audio/"+id+".mp3",decoding); $&',
  ],
  [
    PACKAGES + 'assets/src/fetch-entry.ts',
    'const bitmap = await decoded(media, entry, bytes, work.signal, images);',
    'const decoding=performance.now();$& if(bitmap)' +
      M +
      '.decoded(entry.url,decoding);',
  ],
  [
    PACKAGES + 'render/src/pictures.ts',
    'glUploadImageResource.upload(',
    'const uploading=performance.now();$&',
  ],
  [
    PACKAGES + 'render/src/pictures.ts',
    'if (source instanceof FileImage) source.uploaded?.();',
    M + '.upload(source.label,uploading);$&',
  ],
  [
    PACKAGES + 'audio/src/applier.ts',
    'const buffer = this.buffers(plan.sound);',
    '$& if(!buffer)' + M + '.miss(plan.sound);',
  ],
  [
    PACKAGES + 'audio/src/applier.ts',
    'source.start(startS, offset);',
    '$& if(!("startRendering" in this.context))' +
      M +
      '.voice(plan,startS-now,this.mixer.latencyS);',
  ],
  [
    PACKAGES + 'assets/src/loader.ts',
    "slot.bytes = slot.entry.kind === 'font' ? null : result.bytes;",
    M + '.charge(slot,result);$&',
  ],
  [
    PACKAGES + 'assets/src/loader.ts',
    'slot.bitmap?.close();',
    M + '.charge(slot);$&',
  ],
  [
    PACKAGES + 'assets/src/fetch-entry.ts',
    'slot.bitmap = bitmap;',
    M + '.bitmap(bitmap,1);$&',
  ],
  [
    PACKAGES + 'render/src/pictures.ts',
    'bitmap.close();',
    '{' + M + '.bitmap(bitmap,-1);$&}',
    3,
  ],
  [
    PACKAGES + 'assets/src/fetch-entry.ts',
    'const bitmap = await picture(media, slot.entry, bytes, hold?.signal);',
    'const decoding=performance.now();$&' +
      M +
      '.decoded(slot.entry.url,decoding);',
  ],
  [
    PACKAGES + 'render/src/host.ts',
    'this.attach(gpu.canvas);',
    '$&' + M + '.watch(this.scopes.page,meter.pooledBytes);',
  ],
  [
    PACKAGES + 'core/src/budget.ts',
    'this.caps = Object.freeze({ ...caps });',
    '$&' + M + '.budget(caps);',
  ],
  [
    PACKAGES + 'core/src/budget.ts',
    'this.holding(group).bytes[line] = bytes;',
    M + '.hold(line, bytes-this.holding(group).bytes[line],group);$&',
  ],
  [
    PACKAGES + 'core/src/budget.ts',
    'this.groups.delete(group);',
    M + '.release(this.groups.get(group)?.bytes,group);$&',
  ],
  [
    PACKAGES + 'host/src/run.ts',
    'return this.level?.runner.pause(effect.reason);',
    M + '.pause();$&',
  ],
  [
    PACKAGES + 'host/src/level.ts',
    'if (this.live) this.runner.input(action, eventMs);',
    M + '.input(action,eventMs,!this.live);$&',
  ],
  [
    PACKAGES + 'host/src/pump.ts',
    'this.level = level;',
    '$&' + M + '.level(level.view);',
  ],
  [
    PACKAGES + 'host/src/pump.ts',
    'const result = level.runner.frame(this.onTick);',
    'const started = performance.now();$& const stepped = performance.now();',
  ],
  [
    PACKAGES + 'host/src/pump.ts',
    'scene.frame(s, result.ctx, tier, paused, level.runner.preview, present);',
    'const governed=performance.now();$& const drawn=performance.now();',
  ],
  [
    PACKAGES + 'host/src/pump.ts',
    'render.render();\n    return result.stepped;',
    'const submitted = performance.now();render.render();' +
      M +
      '.frame(ms,started,stepped,governed,drawn,submitted,performance.now(),result.ctx.tick,paused,level.runner.dropped,tier,present,presented);return result.stepped;',
  ],
];

function transformModule(raw, id, found) {
  let code = raw;
  const moduleId = id.replaceAll('\\', '/');
  for (const edit of edits) {
    const [path, needle, replace, count = 1] = edit;
    if (!moduleId.endsWith('/' + path)) continue;
    if (code.split(needle).length !== count + 1)
      throw new Error('Benchmark hook moved in ' + path + ' at ' + needle);
    code = code.replaceAll(needle, replace);
    found.add(edit);
  }
  if (code !== raw) return { code, map: null };
}

/** Production plugin set and chunking with private probes injected before TypeScript lowering. */
export function furyProfilePlugin() {
  const found = new Set();
  return {
    name: 'fury-benchmark',
    enforce: 'pre',
    transform(raw, id) {
      return transformModule(raw, id, found);
    },
    buildEnd(error) {
      if (error) return;
      for (const item of edits)
        if (!found.has(item))
          throw new Error('Missing benchmark module ' + item[0]);
    },
  };
}
