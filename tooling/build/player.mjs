import { join } from 'node:path';
import { build } from 'vite';
import { readManifest, webEntry } from '../gates/roots.mjs';

const root = join(import.meta.dirname, '..', '..');

function select(args) {
  if (args.length === 1 && args[0].startsWith('--target='))
    return args[0].slice('--target='.length);
  if (args.length === 2 && args[0] === '--target') return args[1];
}

function enter(target) {
  const entry = '/apps/' + target + '/' + readManifest(root).apps[target].entry;
  const old = 'src="/' + webEntry(root) + '"';
  return {
    name: 'kiln:installed-player',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (html.split(old).length !== 2)
          throw new Error('Expected a single web entry in index.html.');
        return html.replace(old, 'src="' + entry + '"');
      },
    },
  };
}

/** Keep the site root and output independent of the invoking workspace. */
export function playerBuild(args) {
  const target = select(args);
  const common = {
    root,
    configFile: join(root, 'vite.config.ts'),
    publicDir: join(root, 'public'),
  };
  if (target === 'web')
    return { ...common, build: { outDir: join(root, 'dist') } };
  if (target === 'desktop')
    return {
      ...common,
      envFile: false,
      plugins: [enter(target)],
      build: {
        outDir: join(root, 'output/desktop/app/player'),
        write: false,
        copyPublicDir: false,
      },
    };
  throw new Error(
    '[AGENT FIX]: Use pnpm build:player --target web or --target desktop. The web player writes to dist/.',
  );
}

async function run(args) {
  const audit = args[0] === 'audit';
  const config = playerBuild(audit ? args.slice(1) : args);
  if (config.build.write === false) {
    const { desktopPlayer } = await import('./desktop.mjs');
    await desktopPlayer(config, audit);
  } else if (audit)
    throw new Error('Use node tooling/build/check-dist.mjs for web.');
  else await build(config);
}

if (import.meta.main) await run(process.argv.slice(2));
