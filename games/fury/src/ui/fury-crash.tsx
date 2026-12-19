import { MenuButton } from './paper/button';
import {
  Component,
  Fragment,
  type ReactNode,
  useLayoutEffect,
  useRef,
} from 'react';
import { TitleGlyph } from './fury-title-art';
import './paper/repair.css';

/** A single strike marks the wait. There is no reliable download percentage. */
export const FURY_LOADING = (
  <output className="fury-loading">
    <svg viewBox="0 0 280 154" aria-hidden="true">
      <g stroke="var(--ink)" strokeWidth="6" strokeLinejoin="round">
        <path
          d="M45 119H229L222 134H206L196 152H92L81 133H68Z"
          fill="#7e5685"
        />
        <path d="M44 116H230L227 126H52Z" fill="#d3b6ff" />
        <g className="fury-shoe">
          <path
            d="M87 24L116 14L123 32Q103 58 128 80Q157 99 176 69Q184 56 168 33L173 14L205 23Q228 62 201 97Q163 136 113 105Q70 77 87 24Z"
            fill="#db6d1f"
          />
          <path
            d="M87 19L113 11L123 24Q98 61 132 74Q158 83 173 62Q181 45 166 25L174 8L201 17Q223 53 200 86Q161 128 109 98Q72 73 87 19Z"
            fill="#ffcb2e"
          />
          <path
            d="M90 47Q94 88 140 96"
            fill="none"
            stroke="#fffaab"
            strokeLinecap="round"
            strokeWidth="7"
          />
        </g>
      </g>
      <g className="fury-sparks" fill="#ffdf72">
        <path d="M43 78L15 44L61 72L43 68L76 105L17 68ZM225 97L239 48L243 67L262 35L255 77L248 71ZM236 106L272 80L265 99Z" />
        <path
          d="M57 20L63 37L79 42L63 48L57 64L51 48L34 42L51 37Z"
          fill="#fff9de"
        />
      </g>
      <path
        d="M98 29L105 25L109 32L102 36ZM106 66L112 62L118 69L112 73ZM153 92H162V101H153ZM184 72L191 65L196 72L190 79ZM187 27L195 30L192 39L184 36Z"
        fill="var(--ink)"
        className="fury-shoe"
      />
    </svg>
    Sharpening hooves…
  </output>
);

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
  onRetry: () => void;
  onQuit: () => void;
}

/** Failed to load the opening brawl or the next stop on the trip. */
export function FuryLoadError({ onRetry, onQuit }: LoadErrorProps) {
  const retry = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => retry.current?.focus(), []);
  return (
    <section className="fury-crash" role="alert">
      <Cable />
      <h1>The pony ate the cable</h1>
      <p>Couldn’t load the brawl. Your last save is safe.</p>
      <div className="fury-salvage">
        <MenuButton
          ref={retry}
          className="fury-button fury-play"
          onKeyDown={(event) => {
            if (event.key === 'Enter' && event.repeat) event.preventDefault();
          }}
          onClick={onRetry}
        >
          Try again
        </MenuButton>
        <MenuButton className="fury-button" onClick={onQuit}>
          Title
        </MenuButton>
      </div>
    </section>
  );
}
