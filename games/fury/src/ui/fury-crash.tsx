import {
  Component,
  Fragment,
  type ReactNode,
  useLayoutEffect,
  useRef,
} from 'react';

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
          <h1>The game has died</h1>
          <p>
            Natural causes. Probably. Every level you cleared is still cleared.
          </p>
          <button
            type="button"
            className="fury-button fury-play"
            onClick={this.revive}
          >
            Dig it up
          </button>
        </section>
      </main>
    );
  }
}

interface LoadErrorProps {
  onRetry: () => void;
  onQuit: () => void;
}

/** A launch can fail before React has a run to watch or its boundary can catch an error. */
export function FuryLoadError({ onRetry, onQuit }: LoadErrorProps) {
  const retry = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => retry.current?.focus(), []);
  return (
    <main className="fury">
      <section className="fury-crash" role="alert">
        <h1>The pony ate the cable</h1>
        <p>Couldn’t load the brawl. Your last save is safe.</p>
        <button
          ref={retry}
          type="button"
          className="fury-button fury-play"
          onClick={onRetry}
        >
          Try again
        </button>
        <button type="button" className="fury-button" onClick={onQuit}>
          Title
        </button>
      </section>
    </main>
  );
}
