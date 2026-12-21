import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { KvPort } from '@kiln/core';
import type { FuryServices } from '@game/fury';
import { readPlayablesCloud } from './cloud';
import { connectPlayables, type PlayablesSdk } from './environment';
import '../shell.css';
import '../../../../installed.css';
import './playables.css';

declare const ytgame: PlayablesSdk | undefined;
type Session = ReturnType<typeof connectPlayables>;
type Slot = Awaited<ReturnType<typeof readPlayablesCloud>>;

function holdDialog(modal: HTMLDialogElement) {
  const before = modal.getAttribute('closedby');
  const inert = modal.inert;
  modal.inert = true;
  modal.setAttribute('closedby', 'none');
  return () => {
    modal.inert = inert;
    if (before === null) modal.removeAttribute('closedby');
    else modal.setAttribute('closedby', before);
  };
}

// A modal window escapes its inert ancestors and can open during a device hold.
function coverDialogs(
  root: HTMLElement,
  dialogs: Map<HTMLDialogElement, () => void>,
) {
  for (const modal of root.querySelectorAll('dialog[open]')) {
    if (modal instanceof HTMLDialogElement && !dialogs.has(modal))
      dialogs.set(modal, holdDialog(modal));
  }
}

function holdOpen() {
  const root = document.body;
  const dialogs = new Map<HTMLDialogElement, () => void>();
  const active = document.activeElement;
  // A number field still consumes a native arrow until the next style update.
  if (active instanceof HTMLElement) active.blur();
  const hold = () => coverDialogs(root, dialogs);
  const monitor = new MutationObserver(hold);
  const cancel = (event: Event) => {
    // Older webviews can still request modal dismissal while the app is covered.
    if (!(event.target instanceof HTMLDialogElement)) return;
    event.stopImmediatePropagation();
    event.preventDefault();
  };
  root.addEventListener('cancel', cancel, true);
  monitor.observe(root, {
    childList: true,
    subtree: true,
    attributeFilter: ['open'],
  });
  hold();
  root.inert = true;
  return () => {
    monitor.disconnect();
    root.removeEventListener('cancel', cancel, true);
    for (const unlock of dialogs.values()) unlock();
    root.inert = false;
    if (active instanceof HTMLElement && active.isConnected)
      active.focus({ preventScroll: true });
  };
}

// The first commit can be an empty game shell. A cloud retry, a recovery
// action or an interactive title can each be the first working control.
function suspend(root: HTMLElement, session: Session) {
  const monitor = new MutationObserver(() => {
    if (!root.querySelector(':scope > main button:enabled')) return;
    monitor.disconnect();
    document.getElementById('saddling')?.remove();
    session.interactive();
  });
  monitor.observe(root, { childList: true, subtree: true });
  let unlock: (() => void) | undefined;
  const sync = () => {
    if (session.lifecycle.visibility === 'hidden') unlock ??= holdOpen();
    else {
      unlock?.();
      unlock = undefined;
    }
  };
  const off = session.lifecycle.on(sync);
  sync();
  return () => {
    monitor.disconnect();
    off();
    unlock?.();
    session.close();
  };
}

// This store exists only after the player explicitly accepts losing this session on exit.
function unsaved(): KvPort {
  const memory = new Map<string, string>();
  return {
    get: (key) => memory.get(key) ?? null,
    set(key, text) {
      memory.set(key, text);
      return 'ok';
    },
    remove(key) {
      memory.delete(key);
      return 'ok';
    },
    watch: () => () => undefined,
  };
}

async function load(session: Session) {
  const [game, platform, slot] = await Promise.all([
    import('@game/fury'),
    import('@kiln/platform'),
    readPlayablesCloud(session.cloud),
  ]);
  return { game, platform, slot };
}

type Player = Awaited<ReturnType<typeof load>>;

function start({ game, platform, slot }: Player, session: Session) {
  const profile =
    slot.status === 'ready'
      ? game.openFuryProfile(slot.writer, slot.records)
      : null;
  const kv = profile ?? unsaved();
  const services: FuryServices = {
    createPlatform: (container) =>
      platform.webPlatform(container, {
        embedded: true,
        kv,
        lifecycle: session.lifecycle,
      }),
    prefersReducedData: () => true,
    sound: session.sound,
  };
  return (
    <>
      <game.FuryApp {...services} />
      {profile ? (
        <game.SaveIssue mirror={profile} />
      ) : (
        <p className="playables-memory">Unsaved play</p>
      )}
    </>
  );
}

function ReadIssue({
  status,
  retry,
  proceed,
}: {
  status: Slot['status'];
  retry: () => void;
  proceed: () => void;
}) {
  return (
    <main className="boot-trouble">
      <div>
        <h1>Save stuck in the clouds</h1>
        <p role="alert">
          {status === 'protected'
            ? 'This version can’t read your save. We’ll keep it safe.'
            : 'Couldn’t reach your save. Your last run is safe.'}
        </p>
        <button type="button" onClick={retry}>
          Try again
        </button>
        <p>Unsaved progress lasts until you leave.</p>
        <button type="button" onClick={proceed}>
          Play without saving
        </button>
      </div>
    </main>
  );
}

function Problem() {
  return (
    <main className="boot-trouble">
      <div>
        <h1>The stable door jammed</h1>
        <p role="alert">Couldn’t open the game. Your save is safe.</p>
        <button type="button" onClick={() => globalThis.location.reload()}>
          Reload game
        </button>
      </div>
    </main>
  );
}

type SlotResult = Player | 'loading' | 'error';

function Play({ player, session }: { player: Player; session: Session }) {
  const [game] = useState(() => start(player, session));
  return game;
}

function Checking({ retry }: { retry: boolean }) {
  if (!retry) return null;
  return (
    <main className="boot-trouble">
      <div>
        <h1>Hoof &amp; Yeet</h1>
        <p>
          <output>Checking your save…</output>
        </p>
      </div>
    </main>
  );
}

function Boot({ session, close }: { session: Session; close: () => void }) {
  const [screen, show] = useState<SlotResult>('loading');
  const [accept, proceed] = useState(false);
  const [attempt, again] = useState(0);
  useEffect(() => close, [close]);
  useEffect(() => {
    let mounted = true;
    void session
      .active(() => load(session))
      .then(
        (player) => {
          if (mounted) show(player);
        },
        () => {
          if (mounted) show('error');
        },
      );
    return () => {
      mounted = false;
    };
  }, [session, attempt]);
  if (screen === 'error') return <Problem />;
  if (screen === 'loading') return <Checking retry={attempt > 0} />;
  if (screen.slot.status === 'ready' || accept)
    return <Play session={session} player={screen} />;
  function retry() {
    show('loading');
    again((n) => n + 1);
  }
  return (
    <ReadIssue
      status={screen.slot.status}
      retry={retry}
      proceed={() => proceed(true)}
    />
  );
}

const element = document.getElementById('root');
if (!element) throw new Error('Missing Playables root');
const root = createRoot(element);
function boot(container: HTMLElement) {
  if (typeof ytgame === 'undefined')
    throw new Error('Missing YouTube Playables SDK.');
  const session = connectPlayables(ytgame);
  root.render(<Boot session={session} close={suspend(container, session)} />);
}
try {
  boot(element);
} catch {
  document.getElementById('saddling')?.remove();
  root.render(
    <main className="boot-trouble">
      <div>
        <h1>Hoof &amp; Yeet</h1>
        <p role="alert">Open this edition inside YouTube Playables.</p>
      </div>
    </main>,
  );
}
