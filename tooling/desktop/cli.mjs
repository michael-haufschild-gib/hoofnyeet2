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

function requireZip(zip, key) {
  assert.ok(
    zip && isAbsolute(zip),
    'Set ' + key + ' to an absolute path to the official Electron ZIP.',
  );
}

/** Only the archive location is configurable. Output, release and digest are pinned. */
export function runtimeRequest(args, zip, pair) {
  const [action, option, target] = args;
  const universal = target === 'darwin-universal';
  assert.ok(
    args.length === 3 &&
      ['build', 'audit', 'clean'].includes(action) &&
      option === '--target' &&
      (universal || Object.hasOwn(archives, target)),
    'Use node tooling/desktop/cli.mjs build|audit|clean --target darwin-arm64|darwin-x64|darwin-universal|win32-x64',
  );
  const request = { action, target, electron: '45.8.2' };
  if (universal) {
    if (action !== 'clean') {
      requireZip(pair?.arm64, 'FURY_ELECTRON_ARM64_ZIP');
      requireZip(pair?.x64, 'FURY_ELECTRON_X64_ZIP');
    }
    const sha256 = {
      arm64: archives['darwin-arm64'],
      x64: archives['darwin-x64'],
    };
    return { ...request, zip: pair, sha256 };
  }
  if (action !== 'clean') requireZip(zip, 'FURY_ELECTRON_ZIP');
  return { ...request, zip, sha256: archives[target] };
}

/** The Steam edition is explicit even for cleanup, with separate ownership receipts. */
export function depotRequest(args, env) {
  const steam = args[1] === '--steam';
  const request = runtimeRequest(
    steam ? [args[0], ...args.slice(2)] : args,
    env.FURY_ELECTRON_ZIP,
    {
      arm64: env.FURY_ELECTRON_ARM64_ZIP,
      x64: env.FURY_ELECTRON_X64_ZIP,
    },
  );
  if (!steam) return request;
  assert.ok(
    ['darwin-universal', 'win32-x64'].includes(request.target),
    'Steam requires Windows x64 or universal macOS.',
  );
  const config = env.FURY_STEAM_CONFIG;
  if (request.action !== 'clean')
    assert.ok(
      config && isAbsolute(config),
      'Set FURY_STEAM_CONFIG to your private release settings.',
    );
  return { ...request, steam: true, config };
}

if (import.meta.main) {
  const root = join(import.meta.dirname, '../..');
  const [action, ...args] = process.argv.slice(2);
  const handoff = action === 'handoff' || action === 'check-handoff';
  const request = depotRequest(
    [handoff ? 'audit' : action, ...args],
    process.env,
  );
  const stock = await stageRuntime(join(root, 'output'), request, () => {
    execFileSync(
      process.execPath,
      ['tooling/build/player.mjs', 'audit', '--target', 'desktop'],
      {
        cwd: root,
        stdio: 'inherit',
      },
    );
  });
  if (handoff) {
    const { desktopHandoff } = await import('./handoff.mjs');
    const stamp = await desktopHandoff(
      request,
      stock,
      process.env.FURY_DESKTOP_IDENTITY,
      action,
    );
    writeSummary(
      '%s completed for %s. Private pre-sign only. %s Handoff receipt SHA-256 %s.',
      action,
      request.target,
      stamp.next,
      stamp.digest,
    );
  } else
    writeSummary(
      request.steam
        ? '%s completed for output/desktop-steam/%s. Private integration only. Stock Electron %s, no game signing, notarization or device certification.'
        : '%s completed for output/desktop-dev/%s. Private development only. Stock Electron %s, no game signing, notarization, store SDK or device certification.',
      request.action,
      request.target,
      request.electron,
    );
}
