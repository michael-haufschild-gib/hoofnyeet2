import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { isAbsolute, join } from 'node:path';
import { writeSummary } from '../portable/source.mjs';
import { stageRuntime } from './stage.mjs';

// https://github.com/electron/electron/releases/download/v45.8.2/SHASUMS256.txt
const archives = {
  'darwin-arm64':
    '4b70082b29acbb746d1a0d4f20290ca7f988f2c07a29a2082b2b3b88bac79b1e',
  'darwin-x64':
    '5f24b6b10fdc4c40ca1ff4927cc4f7f29a3743f63230a4970d10c282f5b8ab2f',
  'win32-x64':
    '995589212d0daceb6e37e828dcc565765c343aba9bf2b7acbc4f912c8b1be3b3',
};

/** Only the archive location is configurable. Output, release and digest are pinned. */
export function runtimeRequest(args, zip) {
  const [action, option, target] = args;
  assert.ok(
    args.length === 3 &&
      ['build', 'audit', 'clean'].includes(action) &&
      option === '--target' &&
      Object.hasOwn(archives, target),
    'Use node tooling/desktop/cli.mjs build|audit|clean --target darwin-arm64|darwin-x64|win32-x64',
  );
  if (action !== 'clean')
    assert.ok(
      zip && isAbsolute(zip),
      'Set FURY_ELECTRON_ZIP to an absolute path to the official Electron ZIP.',
    );
  return { action, target, zip, electron: '45.8.2', sha256: archives[target] };
}

if (import.meta.main) {
  const root = join(import.meta.dirname, '../..');
  const request = runtimeRequest(
    process.argv.slice(2),
    process.env.FURY_ELECTRON_ZIP,
  );
  await stageRuntime(join(root, 'output'), request, () => {
    execFileSync(
      process.execPath,
      ['tooling/build/player.mjs', 'audit', '--target', 'desktop'],
      {
        cwd: root,
        stdio: 'inherit',
      },
    );
  });
  writeSummary(
    '%s completed for output/desktop-dev/%s. Private development only. Stock Electron %s, no game signing, notarization, store SDK or device certification.',
    request.action,
    request.target,
    request.electron,
  );
}
