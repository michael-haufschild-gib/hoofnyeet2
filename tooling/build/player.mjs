import { join } from 'node:path';
import { build } from 'vite';
import { playablesPage } from './playables.mjs';
import { readManifest, webEntry } from '../gates/roots.mjs';

const root = join(import.meta.dirname, '..', '..');

function select(args) {
  if (args.length === 1 && args[0].startsWith('--target='))
    return args[0].slice('--target='.length);
  if (args.length === 2 && args[0] === '--target') return args[1];
}

// Static srcset candidates skip Vite's public URL hook and get rejected
// by the installed origin. One high-resolution src keeps the logo local.
function desktopOpening(html) {
  const boot =
    /<div id="root">\s*<main class="boot-trouble boot-start">[\s\S]*?<\/main>\s*<\/div>/;
  if (!boot.test(html))
    throw new Error('Missing player opening in index.html.');
  return html.replace(
    boot,
    `<div id="root"></div>
    <div id="desktop-opening" role="status" aria-label="Opening Hoof &amp; Yeet">
      <img alt="Hoof &amp; Yeet" width="1088" height="837"
        src="/arcade/wordmark-1088.webp" decoding="sync" />
      <svg viewBox="0 0 320 226" aria-hidden="true">
        <g fill="#3a122a" opacity=".45">
          <ellipse cx="199" cy="211" rx="70" ry="7" />
          <ellipse class="lamb-shadow" cx="88" cy="211" rx="35" ry="5" />
        </g>
        <g transform="translate(88 165)">
          <g class="lob">
            <image decoding="sync" class="lamb" href="/art/sprites/sheep.webp" x="-36" y="-39.5" width="72" height="79" />
          </g>
        </g>
        <g transform="translate(230 211)">
          <g class="buck">
            <g transform="translate(-36 -57)">
              <g transform="translate(-49 -20)">
                <image decoding="sync" class="swish" href="/art/sprites/tail.webp" x="-35.5" y="-13.5" width="43" height="65" />
              </g>
              <g transform="translate(-31 5)">
                <image decoding="sync" class="tuck" href="/art/sprites/bentLeg.webp" x="-11.5" y="-5.3" width="23" height="53" />
              </g>
              <g transform="translate(27 5) rotate(18)">
                <image decoding="sync" href="/art/sprites/straightLeg.webp" x="-11.5" y="-5.8" width="23" height="58" />
              </g>
              <image decoding="sync" href="/art/sprites/torso.webp" x="-54" y="-37.5" width="108" height="75" />
              <g transform="translate(-40 5)">
                <image decoding="sync" class="punt" href="/art/sprites/straightLeg.webp" x="-11.5" y="-5.8" width="23" height="58" />
              </g>
              <image decoding="sync" href="/art/sprites/straightLeg.webp" x="24.5" y="-.8" width="23" height="58" />
              <g transform="translate(47 -27)">
                <image decoding="sync" class="nod" href="/art/sprites/head.webp" x="-35.5" y="-43.5" width="71" height="87" />
              </g>
            </g>
          </g>
        </g>
      </svg>
    </div>`,
  );
}

function enter(target) {
  const entry =
    target === 'youtube'
      ? '/apps/web/src/playables/main.tsx'
      : '/apps/' + target + '/' + readManifest(root).apps[target].entry;
  const old = 'src="/' + webEntry(root) + '"';
  return {
    name: 'kiln:installed-player',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (html.split(old).length !== 2)
          throw new Error('Expected a single web entry in index.html.');
        const installed = html.replace(old, 'src="' + entry + '"');
        if (target === 'youtube') return playablesPage(installed);
        return target === 'mobile'
          ? installed.replace(' Play free.', '')
          : desktopOpening(installed);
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
  if (target === 'desktop' || target === 'mobile' || target === 'youtube')
    return {
      ...common,
      envFile: false,
      ...(target === 'youtube' ? { base: './' } : {}),
      plugins: [enter(target)],
      build: {
        outDir: join(root, 'output', target, 'app/player'),
        write: false,
        copyPublicDir: false,
      },
    };
  throw new Error(
    '[AGENT FIX]: Use pnpm build:player --target web, --target desktop, --target mobile or --target youtube. The web player writes to dist/.',
  );
}

async function run(args) {
  const audit = args[0] === 'audit';
  const given = audit ? args.slice(1) : args;
  const config = playerBuild(given);
  if (config.build.write === false) {
    const { buildInstalledPlayer } = await import('./installed.mjs');
    await buildInstalledPlayer(select(given), config, audit);
  } else if (audit)
    throw new Error('Use node tooling/build/check-dist.mjs for web.');
  else await build(config);
}

if (import.meta.main) await run(process.argv.slice(2));
