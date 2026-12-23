import { useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import {
  holdShellControls,
  type ProfileMirror,
  webPlatform,
} from '@kiln/platform';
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
  const release = holdShellControls(session.lifecycle);
  return () => {
    monitor.disconnect();
    release();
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
  const [game, slot] = await Promise.all([
    import('@game/fury'),
    readPlayablesCloud(session.cloud),
  ]);
  return { game, slot };
}

type Player = Awaited<ReturnType<typeof load>>;

function SaveStatus({
  game,
  slot,
  profile,
}: Player & { profile: ProfileMirror }) {
  const recovered = useSyncExternalStore(profile.observe, slot.recovered);
  if (!recovered) return <game.SaveIssue mirror={profile} />;
  return (
    <p className="playables-memory playables-recovered" role="alert">
      Saved game found. Reopen to load it. This session won’t save.
    </p>
  );
}

function start({ game, slot }: Player, session: Session) {
  const profile =
    slot.status === 'ready'
      ? game.openFuryProfile(slot.writer, slot.records)
      : null;
  const kv = profile ?? unsaved();
  const services: FuryServices = {
    createPlatform: (container) =>
      webPlatform(container, {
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
        <SaveStatus game={game} slot={slot} profile={profile} />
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
