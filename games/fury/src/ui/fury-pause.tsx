import { MenuButton } from './paper/button';
import { useLayoutEffect, useRef, useState } from 'react';
import type { DeviceClass } from '../../../../packages/core/src/index';
import { pauseTip } from '../content/quips';
import { venueAt } from '../sim/content/venues';
import { retryWaiting } from '../sim/retry';
import type { FuryState } from '../sim/types/types';
import { perkLevel, type PerkId } from '../sim/types/perk-ids';
import { usePromotionSheet } from './paper/pictures';
import { PrizePicture } from './fury-demo';
import { FuryControls, FuryGear, FuryMadness } from './fury-controls';
import { TitleGlyph } from './fury-title-art';
import './paper/pause.css';
import './paper/gum.css';

interface PauseProps {
  device: DeviceClass;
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

function BreakTime({ state }: { state: FuryState }) {
  return (
    <div className="fury-intermission">
      <Gum />
      <p className="fury-stop">
        Level {state.stop + 1} • {venueAt(state.route, state.stop).title}
      </p>
      <dl>
        <div>
          <dt>Score</dt>
          <dd>{state.tally.score.toLocaleString('en-US')}</dd>
        </div>
        <div>
          <dt>Coins</dt>
          <dd>{state.tally.coins.toLocaleString('en-US')}</dd>
        </div>
      </dl>
      <p className="fury-tip">{pauseTip(state.tally.kills)}</p>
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

/** The break is safe to read in. Only Resume and the two exits leave the paused tick. */
export function FuryPause({
  state,
  device,
  onResume,
  onRestart,
  onQuit,
}: PauseProps) {
  const [help, setHelp] = useState<'controls' | 'madness' | 'gear' | null>(
    null,
  );
  const back = () => setHelp(null);
  const resume = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => resume.current?.focus(), []);
  const items = [...new Set([...state.perks].reverse())];
  const sheet = usePromotionSheet(state.gadgets.some((g) => g.level > 1));
  return (
    <dialog
      className="fury-veil fury-paused"
      style={sheet}
      open
      aria-label="Paused"
      data-kiln-arrows=""
    >
      <div className="fury-timeout">
        <BreakTime state={state} />
        <div className="fury-break">
          <MenuButton
            ref={resume}
            className="fury-button fury-play"
            onClick={onResume}
          >
            <TitleGlyph name="play" />
            Back to the violence
          </MenuButton>
          <div className="fury-guides">
            <MenuButton
              className="fury-button"
              aria-haspopup="dialog"
              onClick={() => setHelp('controls')}
            >
              <TitleGlyph name="controls" />
              Controls
            </MenuButton>
            {state.muts.length > 0 && (
              <MenuButton
                className="fury-button fury-rules"
                aria-haspopup="dialog"
                onClick={() => setHelp('madness')}
              >
                <TitleGlyph name="skull" />
                Madness ×{state.muts.length}
              </MenuButton>
            )}
          </div>
          <Pockets
            items={items}
            held={state.perks}
            open={() => setHelp('gear')}
          />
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
        </div>
      </div>
      {help === 'controls' && <FuryControls device={device} onBack={back} />}
      {help === 'madness' && (
        <FuryMadness state={state} device={device} onBack={back} />
      )}
      {help === 'gear' && (
        <FuryGear state={state} device={device} items={items} onBack={back} />
      )}
    </dialog>
  );
}
