import { join } from 'node:path';
import { build } from 'vite';

const root = join(import.meta.dirname, '..', '..');

/** Keep the site root and output independent of the invoking workspace. */
export function playerBuild(args) {
  const single = args.length === 1 && args[0] === '--target=web';
  const pair = args.length === 2 && args[0] === '--target' && args[1] === 'web';
  if (!single && !pair)
    throw new Error(
      '[AGENT FIX]: Use pnpm build:player --target web. The web player writes to dist/.',
    );
  return {
    root,
    configFile: join(root, 'vite.config.ts'),
    publicDir: join(root, 'public'),
    build: { outDir: join(root, 'dist') },
  };
}

if (import.meta.main) await build(playerBuild(process.argv.slice(2)));
