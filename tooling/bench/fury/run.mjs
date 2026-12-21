import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { platform, release, arch } from 'node:os';
import { join } from 'node:path';
import { benchDirectory, writeBench } from './output.mjs';
import { chromium, firefox, webkit } from '@playwright/test';
import { installedFiles, profileFiles } from './files.mjs';
import { launchSample } from './metrics.mjs';
import { benchHelp, profileOptions } from './options.mjs';
import { recordProfile } from './pilot.mjs';
import { profilePlayer, serveProfile } from './player.mjs';
import { profileSummary } from './report.mjs';
import { profileScenario, checkProfileReference } from './scenario.mjs';

function note(...args) {
  process.stdout.write(args.join(' ') + '\n');
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

function metadata(options, scenario) {
  return {
    created: new Date().toISOString(),
    revision: git('rev-parse', 'HEAD'),
    dirty: git('status', '--porcelain').length > 0,
    target: 'web',
    platform: platform(),
    os: release(),
    arch: arch(),
    node: process.version,
    simHz: scenario.hz,
    rules: scenario.rules,
    options,
    note: 'Headless browser. Display cadence, CPU throttling and touch are test settings. No hardware qualification.',
  };
}

function captureOptions(options, scenario) {
  const through =
    options.seconds === null
      ? scenario.end
      : Math.round(options.seconds * scenario.hz);
  const min =
    scenario.name === 'death-stop08' ? scenario.end : scenario.impact + 4;
  const ticks = Math.min(scenario.end, Math.max(through, min));
  return {
    ...options,
    ticks,
    timeoutMs: Math.max(60000, Math.ceil((ticks / scenario.hz) * 3000)),
  };
}

function recordResult(session, id, cache, scenario, data, options) {
  const { dir, inventory } = session;
  const { album, entries, assets, dependencies } = profileFiles(
    data,
    inventory,
  );
  const sample = launchSample(data, scenario, options.hz, options.ticks);
  const report = {
    id,
    cache,
    simHz: scenario.hz,
    agent: data.agent,
    last: data.last,
    selection: data.selection,
    targetTicks: options.ticks,
    ...sample,
    album,
  };
  writeBench(dir, id, { ...report, entries, assets, dependencies });
  if (options.trace) writeBench(dir, id + '.trace', data);
  const m = sample.ms;
  note(
    id,
    'control',
    m.control,
    'ms · hit tick',
    sample.firstHitTick,
    '·',
    sample.frames.all.frames,
    'frames ·',
    sample.errors.length,
    'errors',
  );
  return report;
}

async function pair(session, scenario, repetition) {
  const { browser, dir, options, server, rows } = session;
  const ctx = await browser.newContext(options.context);
  const opts = captureOptions(options, scenario);
  try {
    const caches = options.cache === 'cold' ? ['cold'] : ['cold', 'warm'];
    for (const cache of caches) {
      const id = [scenario.name, repetition, cache].join('-');
      try {
        const data = await recordProfile(ctx, server, scenario, opts);
        const report = recordResult(session, id, cache, scenario, data, opts);
        if (
          options.cache !== 'warm' ||
          cache === 'warm' ||
          report.errors.length
        )
          rows.push(report);
        if (report.errors.length) break;
      } catch (error) {
        const failed = {
          id,
          cache,
          name: scenario.name,
          errors: [String(error)],
        };
        rows.push(failed);
        writeBench(dir, id + '.error', failed);
        process.stderr.write(id + ' ' + String(error) + '\n');
        break;
      }
    }
  } finally {
    await ctx.close();
  }
}

async function recoveryTrial(session, scenario, kind) {
  const { browser, options } = session;
  const context = await browser.newContext(options.context);
  const opts = {
    ...captureOptions(options, scenario),
    ticks: scenario.impact + 4,
    interruption: kind,
  };
  const id = 'recovery-' + kind;
  try {
    const data = await recordProfile(context, session.server, scenario, opts);
    return recordResult(session, id, 'cold', scenario, data, opts);
  } catch (error) {
    return { id, errors: [String(error)] };
  } finally {
    await context.close();
  }
}

async function checkRecoveryPaths(session) {
  const scenario = profileScenario('resume-stop08');
  const records = [];
  for (const kind of ['cancel', 'retry']) {
    const report = await recoveryTrial(session, scenario, kind);
    records.push(report);
    if (report.errors.length || !report.recovery || report.missing.length)
      process.exitCode = 1;
  }
  writeBench(session.dir, 'recovery', { scenario, records });
}

async function collect(dir, meta, paths, player) {
  const { options } = meta;
  const rows = [];
  const server = await serveProfile(player.files);
  let browser;
  try {
    const args =
      options.graphics === 'metal' ? ['--use-angle=metal', '--enable-gpu'] : [];
    browser = await { chromium, firefox, webkit }[options.engine].launch({
      args,
    });
    writeBench(dir, 'environment', { ...meta, browser: browser.version() });
    const session = {
      browser,
      dir,
      server,
      options,
      rows,
      inventory: player.inventory,
    };
    for (let i = 1; i <= options.runs; i++)
      for (const scenario of paths) await pair(session, scenario, i);
    if (options.recovery) await checkRecoveryPaths(session);
  } finally {
    try {
      await browser?.close();
    } finally {
      server.close();
      summarize(dir, rows, options);
    }
  }
}

function summarize(dir, rows, options) {
  const summary = profileSummary(rows, options);
  writeBench(dir, 'summary', summary);
  for (const [key, group] of Object.entries(summary)) {
    note(
      key,
      'samples',
      group.samples,
      'failed',
      group.errors.length,
      'missing',
      group.missing,
      'above',
      group.above.join(', ') || 'none',
    );
    for (const name of group.stretch) {
      const { max, budget } = group.checks[name];
      note(key, name, max, 'bytes, above stretch goal of', budget, 'bytes');
    }
    if (
      group.errors.length ||
      group.absent ||
      (options.check && (group.above.length || group.missing))
    )
      process.exitCode = 1;
  }
}

async function main(mode, argv) {
  if (argv.includes('--help')) {
    note(benchHelp(mode));
    return;
  }
  const options = profileOptions(mode, argv);
  const paths = options.names.map((name) => profileScenario(name));
  if (options.reference) {
    const verified = checkProfileReference(
      paths,
      JSON.parse(readFileSync(options.reference, 'utf8')),
    );
    note('Matched reference', verified.join(', '));
  }
  const meta = metadata(options, paths[0]);
  const dir = benchDirectory('web-' + mode, meta.created);
  note('Fury web', dir);
  const work = mkdtempSync(join(dir, 'build-'));
  try {
    const { inventory, privateFiles, files } = await profilePlayer(work);
    writeBench(dir, 'build', {
      totals: installedFiles(inventory),
      inventory,
      privateFiles,
    });
    writeBench(dir, 'scenarios', paths);
    await collect(dir, meta, paths, { files, inventory });
  } catch (error) {
    writeBench(dir, 'failure', { ...meta, error: String(error) });
    throw error;
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

await main(process.argv[2], process.argv.slice(3));
