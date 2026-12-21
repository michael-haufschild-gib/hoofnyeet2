import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { playerReply } from '../../apps/desktop/main/origin.mjs';
import { repo } from '../portable/source.mjs';
import { compilePreload } from './preload.mjs';

const launcher = 'apps/desktop/main/';

function launchFiles(files) {
  for (const name of [
    'package.json',
    'index.mjs',
    'origin.mjs',
    'profile.mjs',
    'window.mjs',
    'files.mjs',
  ])
    files.set('app/' + name, readFileSync(join(repo, launcher, name)));
  const preload = readFileSync(join(repo, launcher, 'preload.mjs'), 'utf8');
  files.set('app/preload.cjs', Buffer.from(compilePreload(preload)));
  const manifest = JSON.parse(files.get('app/package.json').toString('utf8'));
  assert.ok(files.has('app/' + manifest.main), 'Missing launcher');
  assert.match(manifest.engines.electron, /^\d+\.\d+\.\d+$/);
  return manifest.engines.electron;
}

/** Run the actual local-origin validator before assembling the privileged desktop launcher. */
export function desktopHost(files, records) {
  playerReply(repo, records);
  return { electron: launchFiles(files) };
}
