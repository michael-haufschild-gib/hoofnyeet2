import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { build } from 'vite';
import { playerBuild } from './player.mjs';
import { rendererFiles } from './renderer.mjs';
import { webCandidate, webRehearsal } from './web-candidate.mjs';
import { writeSummary } from '../portable/source.mjs';

async function verify() {
  const config = playerBuild(['--target', 'web']);
  const { output } = await build({
    ...config,
    logLevel: 'error',
    build: { ...config.build, write: false, copyPublicDir: false },
  });
  const player = rendererFiles(config.publicDir, output, 'web');
  const release = webCandidate(config.build.outDir, player);
  writeSummary(
    'Verified %d production paths, revision %s.',
    release.routes.size,
    release.id,
  );
  return release;
}

async function preview(first) {
  const player = webRehearsal(first);
  // Only stdin can change the active version, so no page can publish a build.
  const server = createServer((request, response) => {
    const { status, headers, data } = player.serve(request);
    response.writeHead(status, headers);
    response.end(data);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  writeSummary(
    'Local rehearsal http://127.0.0.1:%d/ · stage, activate, rollback or quit.',
    server.address().port,
  );
  const commands = createInterface({ input: process.stdin });
  try {
    for await (const line of commands) {
      const command = line.trim();
      if (command === 'quit') break;
      try {
        if (command === 'stage') {
          player.stage(await verify());
          writeSummary(
            'Second build available. Type activate to switch the HTML.',
          );
        } else if (command === 'activate' || command === 'rollback')
          writeSummary('Active revision %s.', player[command]());
        else writeSummary('Type stage, activate, rollback or quit.');
      } catch (error) {
        process.stderr.write(
          'Keeping the current build. ' + error.message + '\n',
        );
      }
    }
  } finally {
    commands.close();
    server.close();
    server.closeAllConnections();
  }
}

if (import.meta.main) {
  const [command, ...extra] = process.argv.slice(2);
  assert.ok(
    ['audit', 'preview'].includes(command) && extra.length === 0,
    '[AGENT FIX]: Run pnpm build, then node --import tsx tooling/build/web.mjs audit or preview.',
  );
  const release = await verify();
  if (command === 'preview') await preview(release);
}
