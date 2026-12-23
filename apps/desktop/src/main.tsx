import type { KvPort } from '@kiln/core';
import { type KeyboardEvent, useEffect } from 'react';
import {
  type ProfileMirror,
  holdShellControls,
  prefersReducedData,
  webPlatform,
} from '@kiln/platform';
import { createRoot } from 'react-dom/client';
import {
  exitLifecycle,
  inspectDesktopSave,
  keepOpening,
  type DesktopProfile,
} from './bootstrap.ts';
import '../../../player.css';
import '../../../installed.css';
import './opening.css';

declare global {
  interface Window {
    readonly furyProfile: DesktopProfile;
  }
}
const element = document.getElementById('root');
if (!element) throw new Error('The game root is missing.');
const opening = document.getElementById('desktop-opening');
if (opening) keepOpening(element, opening);
const root = createRoot(element);
const bridge = window.furyProfile;

function blockRepeat(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.repeat && (event.key === 'Enter' || event.key === ' '))
    event.preventDefault();
}

function offerBackup(level: number) {
  return new Promise<boolean>((choose) => {
    root.render(
      <main className="profile-unavailable" role="alert">
        <h1>Can’t read this save</h1>
        <p id="backup-record">
          Your <strong>Level {level} backup</strong> may be missing recent
          progress.
        </p>
        <p id="backup-terms">
          If you use it, changes last until you quit or reload. Nothing will be
          saved or synced. Both files stay unchanged.
        </p>
        <button
          type="button"
          aria-describedby="backup-record"
          ref={(button) => button?.focus()}
          onKeyDown={blockRepeat}
          onClick={() => choose(false)}
        >
          Reload game
        </button>
        <button
          type="button"
          className="backup-choice"
          aria-describedby="backup-record backup-terms"
          onKeyDown={blockRepeat}
          onClick={() => choose(true)}
        >
          Use backup without saving
        </button>
      </main>,
    );
  });
}

async function start() {
  const [profile, game] = await Promise.all([
    bridge.load(),
    import('@game/fury'),
  ]);
  const plan = await inspectDesktopSave(game.FURY_SAVE, bridge, profile);
  if (plan.kind === 'backup') {
    if (!(await offerBackup(plan.level))) return bridge.retry();
    const session = await plan.accept();
    return play(game, session);
  }
  const mirror = game.openFuryProfile(bridge, plan.records);
  play(game, mirror, mirror);
}

// Mount after FuryApp, which sets the normal window title in its own effect.
function BackupNotice() {
  useEffect(() => {
    document.title = 'Hoof & Yeet · Backup · Not saving';
  }, []);
  return (
    <output className="desktop-backup">Backup session · Not saving</output>
  );
}

function play(
  game: typeof import('@game/fury'),
  kv: KvPort,
  mirror?: ProfileMirror,
) {
  const lifecycle = exitLifecycle(bridge, mirror);
  // A covered dialog regains focus on return. Only ask for a keyboard when
  // the user taps the number, never when the gamepad opens the level dial.
  const digits = bridge.digits;
  if (digits && element)
    element.addEventListener('click', (event) => {
      const input = event.target;
      if (
        !event.isTrusted ||
        !(input instanceof HTMLInputElement) ||
        input.type !== 'number' ||
        input.inputMode !== 'numeric' ||
        input.disabled ||
        input.readOnly ||
        !input.matches(':focus') ||
        lifecycle.visibility !== 'visible'
      )
        return;
      const rect = input.getBoundingClientRect();
      const scale = window.devicePixelRatio;
      const x = Math.floor(rect.left * scale);
      const y = Math.floor(rect.top * scale);
      digits(
        x,
        y,
        Math.ceil(rect.right * scale) - x,
        Math.ceil(rect.bottom * scale) - y,
      );
    });
  // The window can stay visible and focused under the Steam overlay.
  holdShellControls(lifecycle);
  const createPlatform = (container: HTMLElement) =>
    webPlatform(container, { kv, lifecycle });
  root.render(
    <>
      <game.FuryApp
        createPlatform={createPlatform}
        onActivity={mirror ? bridge.activity : undefined}
        prepareRenderer={() => import('./view/shaders.ts')}
        prefersReducedData={prefersReducedData}
      />
      {mirror ? <game.SaveIssue mirror={mirror} /> : <BackupNotice />}
    </>,
  );
}

void start().catch(() => {
  root.render(
    <main className="profile-unavailable" role="alert">
      <h1>Couldn’t open the game</h1>
      <p id="startup-help">
        Check the installed files and your save folder, then try again.
      </p>
      <button
        type="button"
        aria-describedby="startup-help"
        ref={(button) => button?.focus()}
        onKeyDown={blockRepeat}
        onClick={() => bridge.retry()}
      >
        Reload game
      </button>
    </main>,
  );
});
