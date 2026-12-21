import { refreshModulePreloads } from '../../../../packages/assets/src/index';
import type { Host } from '../../../../packages/host/src/index';
import { MenuButton } from './paper/button';
import {
  Component,
  Fragment,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { TitleGlyph } from './fury-title-art';
import './paper/repair.css';

function Cable() {
  return (
    <svg className="fury-wire" viewBox="0 0 308 133" aria-hidden="true">
      <g strokeLinecap="round" fill="none" strokeLinejoin="round">
        <g className="fury-plug">
          <path
            d="M17 106Q50 131 59 70Q70 21 111 48"
            stroke="var(--ink)"
            strokeWidth="28"
          />
          <path
            d="M17 106Q50 131 59 70Q70 21 111 48"
            stroke="#f72559"
            strokeWidth="17"
          />
          <path
            d="M20 102Q43 119 52 73Q60 24 102 39"
            stroke="#ff9a97"
            strokeWidth="4"
          />
          <path
            d="M112 47L127 41L137 45M109 51L122 62L133 60"
            stroke="#ffad34"
            strokeWidth="5"
          />
          <path
            d="M94 58L104 29L114 32L106 64Z"
            stroke="var(--ink)"
            strokeWidth="5"
            fill="#ffeac5"
          />
        </g>
        <g className="fury-socket">
          <path
            d="M291 35Q270 116 227 93L203 83"
            stroke="var(--ink)"
            strokeWidth="28"
          />
          <path
            d="M291 35Q270 116 227 93L203 83"
            stroke="#4ebee9"
            strokeWidth="17"
          />
          <path
            d="M286 35Q261 108 229 88L205 78"
            stroke="#d0fff7"
            strokeWidth="4"
          />
          <path
            d="M206 79L187 75L177 80M200 88L193 101L177 100"
            stroke="#ffad34"
            strokeWidth="5"
          />
          <path
            d="M193 95L203 66L214 69L206 99Z"
            stroke="var(--ink)"
            strokeWidth="5"
            fill="#ffeac5"
          />
        </g>
        <path
          d="M161 2L143 26L159 25L150 53L177 17L164 18L178 4ZM150 84L127 111L143 109L130 132L169 96L150 101Z"
          fill="#ffe655"
          stroke="#863235"
          strokeWidth="2"
        />
      </g>
    </svg>
  );
}

interface CrashProps {
  children: ReactNode;
}

interface CrashState {
  broken: boolean;
  /** Times the game has been dug up again, which remounts it from scratch. */
  lives: number;
}

/**
 * Catches whatever the brawl throws while React is drawing or tidying up, so
 * that a fault costs the player a trip to the title and not the whole page.
 */
export class FuryCrash extends Component<CrashProps, CrashState> {
  override state: CrashState = { broken: false, lives: 0 };

  /** Any error below here swaps the game for the apology. */
  static getDerivedStateFromError(): Partial<CrashState> {
    return { broken: true };
  }

  private readonly revive = () => {
    this.setState((old) => ({ broken: false, lives: old.lives + 1 }));
  };

  override render() {
    if (!this.state.broken)
      return <Fragment key={this.state.lives}>{this.props.children}</Fragment>;
    return (
      <main className="fury">
        <section className="fury-crash" role="alert">
          <TitleGlyph name="skull" />
          <h1>The game has died</h1>
          <p>
            Natural causes. Probably. Every level you cleared is still cleared.
          </p>
          <MenuButton
            className="fury-button fury-play"
            ref={(button) => button?.focus()}
            onClick={this.revive}
          >
            Dig it up
          </MenuButton>
        </section>
      </main>
    );
  }
}

interface LoadErrorProps {
  /** Only an unopened fight may leave the page to recover a cached module failure. */
  reloadHost?: Host | null;
  onRetry: () => void;
  onQuit: () => void;
}

/** After a second failure a shared module may stay rejected for the life of the page. */
export function reloadNeeded(error: unknown) {
  return error instanceof Error && error.name === 'ChunkLoadError';
}

/** Keep keyboard focus while checking a cold start. A paused run only offers a retry in place. */
export function useLoadRetry(
  reloadHost: LoadErrorProps['reloadHost'],
  onRetry: () => void,
) {
  const [status, setStatus] = useState<'ready' | 'checking' | 'offline'>(
    'ready',
  );
  const retry = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => retry.current?.focus(), []);
  async function reload() {
    if (!reloadHost || status === 'checking') return;
    retry.current?.focus();
    setStatus('checking');
    const ready = await refreshModulePreloads();
    // Title can win while a connection check is in flight.
    if (!retry.current?.isConnected) return;
    if (!ready) {
      setStatus('offline');
      return;
    }
    reloadHost.dispose();
    globalThis.location.reload();
  }
  const busy = status === 'checking';
  const label = reloadHost ? 'Reload game' : 'Try again';
  return {
    offline: status === 'offline',
    label: busy ? 'Checking…' : label,
    button: {
      ref: retry,
      'aria-busy': busy,
      'aria-disabled': busy,
      onClick: reloadHost ? () => void reload() : onRetry,
    },
  };
}

/** Failed to load the opening brawl or the next stop on the trip. */
export function FuryLoadError({ reloadHost, onRetry, onQuit }: LoadErrorProps) {
  const { offline, label, button } = useLoadRetry(reloadHost, onRetry);
  return (
    <section className="fury-crash" role="alert" data-kiln-arrows="">
      <Cable />
      <h1>The pony ate the cable</h1>
      <p>
        {offline
          ? 'Still offline? Check your connection. Your save is safe.'
          : 'Couldn’t load the brawl. Your last save is safe.'}
      </p>
      <div className="fury-salvage">
        <MenuButton className="fury-button fury-play" {...button}>
          {label}
        </MenuButton>
        <MenuButton className="fury-button" onClick={onQuit}>
          Title
        </MenuButton>
      </div>
    </section>
  );
}
