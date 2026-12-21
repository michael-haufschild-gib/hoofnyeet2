import { furyClock } from '../sim/clock';
import { FurySplits } from './fury-stats';
import { LOCAL_POWER } from '../local-power';
import { PowerToggle } from './local/power';
import { MenuButton } from './paper/button';
import { useLayoutEffect, useRef, useState } from 'react';
import type { PreparedHost } from '../../../../packages/host/src/index';
import type { FuryKit } from '../game';
import { powerCount } from '../sim/types/footwork';
import { coverGuide } from './moves/cover';
import { FuryMoves } from './moves/book';
import { pauseTip } from '../content/quips';
import { venueAt } from '../sim/content/venues';
import { retryWaiting } from '../sim/retry';
import type { FuryState } from '../sim/types/types';
import { perkLevel, type PerkId } from '../sim/types/perk-ids';
import { fittedSheets } from './paper/pictures';
import { PrizePicture } from './fury-demo';
import { FuryControls, FuryGear, FuryMadness } from './fury-controls';
import { TitleGlyph } from './fury-title-art';

interface PauseProps {
  free: boolean;
  host: PreparedHost;
  kit: Pick<FuryKit, 'art' | 'audio'>;
  state: FuryState;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}

function Gum() {
  return (
    <h2 className="fury-gum">
      <i aria-hidden="true" />
      <span>
        <svg
          viewBox="0 0 260 129"
          aria-hidden="true"
          preserveAspectRatio="none"
        >
          <path
            fill="#a32369"
            stroke="var(--ink)"
            strokeWidth="5"
            strokeLinejoin="round"
            d="M0 66Q25 64 34 37C43 7 63 6 82 10Q103 14 113 9Q137 -1 156 9C179 21 218 -7 240 18Q265 43 248 69Q247 98 219 97Q212 98 212 109C213 128 195 127 199 110Q202 94 189 97C164 104 155 91 136 99Q104 108 84 98C74 94 69 121 58 111Q54 106 57 100Q60 93 31 82Q12 75 0 80Z"
          />
          <path
            fill="#ff71a6"
            d="M23 66Q30 63 38 37C49 8 64 10 83 14Q103 18 116 12Q136 4 153 12C179 26 218 -2 237 21Q259 41 241 68Q233 87 214 84Q201 82 202 94C204 80 150 96 142 88Q102 96 86 88C68 77 65 103 63 91Q63 82 25 72Z"
          />
          <path
            d="M48 33Q56 18 74 22M123 18Q137 13 147 19M216 16Q225 15 230 20"
            fill="none"
            stroke="#ffe2f1"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <circle cx="42" cy="43" r="3" fill="#fff" />
          <circle cx="222" cy="106" r="5" fill="#fc6aa9" />
        </svg>
        Paused
      </span>
    </h2>
  );
}

function BreakTime({
  state,
  tip,
  free,
}: Pick<PauseProps, 'state' | 'free'> & { tip?: string }) {
  return (
    <div className="fury-intermission">
      <Gum />
      <p className="fury-stop">
        {free && 'Free Play · '}Level {state.stop + 1} •{' '}
        {venueAt(state.route, state.stop).title}
      </p>
      <dl className="fury-break-stats">
        <div>
          <dt>Score</dt>
          <dd>{state.tally.score.toLocaleString('en-US')}</dd>
        </div>
        <div>
          <dt>Coins</dt>
          <dd>{state.tally.coins.toLocaleString('en-US')}</dd>
        </div>
      </dl>
      {free && <FurySplits clock={furyClock(state)} />}
      <p className="fury-tip">
        {tip ?? pauseTip(state.tally.kills, state.stop)}
      </p>
    </div>
  );
}

function Pockets({
  items,
  held,
  open,
}: {
  items: readonly PerkId[];
  held: readonly PerkId[];
  open: () => void;
}) {
  if (!items.length) return null;
  return (
    <MenuButton
      className="fury-button fury-pockets"
      aria-haspopup="dialog"
      onClick={open}
    >
      <i aria-hidden="true">
        {items.slice(0, 3).map((id) => (
          <PrizePicture key={id} perk={id} level={perkLevel(held, id)} />
        ))}
      </i>
      Gear ×{items.length}
      <TitleGlyph name="next" />
    </MenuButton>
  );
}

type Guide = 'controls' | 'moves' | 'madness';

function GuideButtons({
  count,
  power,
  show,
}: {
  count: number;
  power: boolean;
  show: (guide: Guide, button: HTMLButtonElement) => void;
}) {
  return (
    <div className="fury-guides">
      <MenuButton
        className="fury-button"
        aria-haspopup="dialog"
        onClick={(event) => show('controls', event.currentTarget)}
      >
        <TitleGlyph name="controls" />
        Controls
      </MenuButton>
      {power && (
        <MenuButton
          className="fury-button fury-move-link"
          aria-haspopup="dialog"
          onClick={(event) => show('moves', event.currentTarget)}
        >
          <TitleGlyph name="next" />
          Moves
        </MenuButton>
      )}
      {count > 0 && (
        <MenuButton
          className="fury-button fury-rules"
          aria-haspopup="dialog"
          onClick={(event) => show('madness', event.currentTarget)}
        >
          <TitleGlyph name="skull" />
          Madness ×{count}
        </MenuButton>
      )}
    </div>
  );
}

function recoverPause(button: HTMLButtonElement | null) {
  if (!button) return;
  const page = button.ownerDocument;
  if (page.activeElement === page.body && page.hasFocus())
    button.focus({ preventScroll: true });
}

function resumeKey(event: KeyboardEvent) {
  return (
    event.key === 'Escape' &&
    !event.repeat &&
    !event.defaultPrevented &&
    !event.isComposing &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey
  );
}

// A second native cancel can be noncancelable. Disable dismissal for the held
// edge only, leaving Escape itself available to the browser or embedding page.
function guardSheet(pause: HTMLDialogElement) {
  let held: HTMLDialogElement | null = null;
  const release = () => {
    held?.removeAttribute('closedby');
    held = null;
  };
  const capture = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    if (!event.repeat) return release();
    if (!(event.target instanceof Element)) return;
    const sheet = event.target.closest('dialog');
    if (!sheet || sheet === pause || sheet.hasAttribute('closedby')) return;
    held = sheet;
    sheet.setAttribute('closedby', 'none');
  };
  pause.addEventListener('keydown', capture, true);
  pause.addEventListener('keyup', release, true);
  pause.addEventListener('focusout', release);
  return () => {
    release();
    pause.removeEventListener('keydown', capture, true);
    pause.removeEventListener('keyup', release, true);
    pause.removeEventListener('focusout', release);
  };
}

function useGuide(host: PreparedHost) {
  const [help, setHelp] = useState<Guide | 'gear' | null>(null);
  const back = () => setHelp(null);
  const resume = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const guide = (next: Guide, button: HTMLButtonElement) => {
    opener.current = button;
    setHelp(next);
  };
  useLayoutEffect(() => resume.current?.focus(), []);
  // Practice replaces the book's dialog. Native focus return only remembers the last one.
  useLayoutEffect(() => {
    const pause = resume.current?.closest('dialog');
    if (!pause) return;
    if (help !== null) return guardSheet(pause);
    opener.current?.focus({ preventScroll: true });
    opener.current = null;
    const recover = () => recoverPause(resume.current);
    pause.addEventListener('click', recover);
    const off = host.platform.lifecycle.on((event) => {
      if (event === 'visible' || event === 'restored' || event === 'focus')
        recover();
    });
    return () => {
      pause.removeEventListener('click', recover);
      off();
    };
  }, [help, host]);
  return { resume, help, setHelp, guide, back };
}

function PauseExits({
  state,
  onRestart,
  onQuit,
}: Pick<PauseProps, 'state' | 'onRestart' | 'onQuit'>) {
  return (
    <>
      {' '}
      {/* Travel has banked the next level, but the live checkpoint still points back. */}
      {state.phase !== 'travel' && !retryWaiting(state) && (
        <MenuButton className="fury-button" onClick={onRestart}>
          <TitleGlyph name="restart" />
          Start this level over
        </MenuButton>
      )}
      <MenuButton className="fury-flee" onClick={onQuit}>
        <TitleGlyph name="exit" />
        Flee to the title
      </MenuButton>
    </>
  );
}

/** The break is safe to read in. Only Resume and the two exits leave the paused tick. */
export function FuryPause({
  state,
  free,
  host,
  kit,
  onResume,
  onRestart,
  onQuit,
}: PauseProps) {
  const device = host.platform.deviceClass;
  const { resume, help, setHelp, guide, back } = useGuide(host);
  const earned = powerCount(state.seed, state.stop);
  const cover = coverGuide(state);
  const items = [...new Set([...state.perks].reverse())];
  const sheet = fittedSheets(kit.art, state.perks);
  return (
    <dialog
      className="fury-veil fury-paused"
      style={sheet}
      open
      aria-label="Paused"
      onKeyDown={(event) => {
        if (help === null && resumeKey(event.nativeEvent)) onResume();
      }}
      data-kiln-arrows=""
    >
      <div className="fury-timeout">
        <BreakTime state={state} tip={cover?.tip} free={free} />
        <div className="fury-break">
          <MenuButton
            ref={resume}
            className="fury-button fury-play"
            onClick={onResume}
          >
            <TitleGlyph name="play" />
            Back to the violence
          </MenuButton>
          <GuideButtons
            power={earned > 0}
            count={state.muts.length}
            show={guide}
          />
          {LOCAL_POWER && earned > 0 && <PowerToggle kit={kit} />}
          <Pockets
            items={items}
            held={state.perks}
            open={() => setHelp('gear')}
          />
          <PauseExits state={state} onRestart={onRestart} onQuit={onQuit} />
        </div>
      </div>
      {help === 'controls' && (
        <FuryControls
          vibration={kit.audio.vibration}
          stop={state.stop}
          device={device}
          onBack={back}
        />
      )}
      {help === 'moves' && earned > 0 && (
        <FuryMoves
          stop={state.stop}
          earned={earned}
          cover={cover}
          host={host}
          audio={kit.audio}
          art={kit.art}
          onBack={back}
        />
      )}
      {help === 'madness' && (
        <FuryMadness state={state} device={device} onBack={back} />
      )}
      {help === 'gear' && (
        <FuryGear state={state} device={device} items={items} onBack={back} />
      )}
    </dialog>
  );
}
