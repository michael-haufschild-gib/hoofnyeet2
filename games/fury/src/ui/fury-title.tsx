import { useEffect, useState } from 'react';
import type { DeviceClass } from '../../../../packages/core/src/index';
import type { Platform } from '../../../../packages/platform/src/index';
import { FEATS } from '../sim/gear/feats';
import { SPECIAL_COST } from '../sim/types/special';
import type { FurySave } from '../save/save';
import { standardRoute } from '../sim/content/realms';
import { venueAt } from '../sim/content/venues';
import { FuryControls } from './fury-controls';
import { FuryFeats, FuryPostcard } from './fury-feats';
import { FuryStats } from './fury-stats';
import { TitleHead, TitleGlyph } from './fury-title-art';
import { TitleFilm } from './matinee/film';
import './fury-title.css';
import './fury-title-controls.css';
import './paper/mixer.css';

/** How a run starts: where the last one stopped, from scratch, or the daily. */
export type FuryMode = 'continue' | 'fresh' | 'daily';

type Menu = 'sheet' | 'controls' | 'fresh' | 'daily' | null;

/** Daily seeds and the score beside the button roll over together at midnight UTC. */
export function furyToday() {
  return new Date().toISOString().slice(0, 10);
}

function useDailyScore(daily: FurySave['daily']) {
  const [today, setToday] = useState(furyToday);
  useEffect(() => {
    const midnight = Date.parse(today + 'T00:00:00Z') + 86_400_000;
    const timer = setTimeout(
      () => setToday(furyToday()),
      midnight - Date.now() + 1,
    );
    return () => clearTimeout(timer);
  }, [today]);
  return daily?.day === today ? daily.score : null;
}

interface TitleProps {
  platform: Pick<Platform, 'frames' | 'caps' | 'deviceClass'>;
  save: FurySave;
  /** Why progress is not being kept, or an empty string. */
  problem: string;
  onPlay: (mode: FuryMode) => void;
  onToggle: (part: 'music' | 'effects') => void;
}

interface PlayProps {
  level: number | null;
  daily: number | null;
  onPlay: (mode: FuryMode) => void;
}

function PlayButtons({ level, daily, onPlay }: PlayProps) {
  const resume = level !== null;
  return (
    <div className="fury-start">
      <button
        type="button"
        className="fury-button fury-play"
        onClick={() => onPlay(resume ? 'continue' : 'fresh')}
      >
        <TitleGlyph name="play" />
        <span>
          {resume ? (
            <>
              Keep kicking <small>level {level}</small>
            </>
          ) : (
            'Start kicking'
          )}
        </span>
      </button>
      <div className="fury-other-runs">
        {resume && (
          <button
            type="button"
            className="fury-button"
            onClick={() => onPlay('fresh')}
          >
            <TitleGlyph name="restart" />
            New run
          </button>
        )}
        <button
          type="button"
          className="fury-button fury-daily"
          onClick={() => onPlay('daily')}
        >
          <TitleGlyph name="skull" />
          <span>
            Daily massacre
            {daily !== null && (
              <small>today&apos;s best {daily.toLocaleString('en-US')}</small>
            )}
          </span>
        </button>
      </div>
      <p className="fury-pitch">
        <b>HOOF</b> left. <b>YEET</b> right. Kick on the beat.
        <br />
        Land {SPECIAL_COST} kicks to charge <b>SPECIAL</b>.
      </p>
    </div>
  );
}

function TitleFooter({
  save,
  problem,
  onToggle,
  show,
}: Pick<TitleProps, 'save' | 'problem' | 'onToggle'> & {
  show: (menu: 'sheet' | 'controls') => void;
}) {
  const done = FEATS.filter((feat) => save.feats.includes(feat.id)).length;
  return (
    <>
      <FuryStats
        stats={[
          { label: 'Best', value: save.best },
          { label: 'Combo', value: save.bestCombo },
          { label: 'Level', value: save.bestWorlds + 1 },
          { label: 'Bodies', value: save.kills },
        ]}
      />
      {problem && (
        <p className="fury-problem" role="alert">
          {problem}
        </p>
      )}
      <div className="fury-toggles">
        <button
          type="button"
          aria-pressed={save.music}
          aria-label={save.music ? 'Music on' : 'Music off'}
          onClick={() => onToggle('music')}
        >
          <TitleGlyph name="music" />
          <span>
            Music <b>{save.music ? 'on' : 'off'}</b>
          </span>
        </button>
        <button
          type="button"
          aria-pressed={save.effects}
          aria-label={save.effects ? 'Sound on' : 'Sound off'}
          onClick={() => onToggle('effects')}
        >
          <TitleGlyph name="sound" />
          <span>
            Sound <b>{save.effects ? 'on' : 'off'}</b>
          </span>
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => show('sheet')}
        >
          <TitleGlyph name="rap" />
          <span>
            Rap sheet{' '}
            <b>
              {done}/{FEATS.length}
            </b>
          </span>
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={() => show('controls')}
        >
          <TitleGlyph name="controls" />
          Controls
        </button>
      </div>
    </>
  );
}

function guideBeforePlay(
  mode: FuryMode,
  device: DeviceClass,
  daily: number | null,
) {
  if (device !== 'desktop' || mode === 'continue') return null;
  if (mode === 'daily' && daily !== null) return null;
  return mode;
}

/** Level one still earns pity. An untouched legacy checkpoint has nothing to resume. */
function continueAt(run: FurySave['run']) {
  if (!run || (run.stop === 0 && run.tries === 0)) return null;
  return run.stop + 1;
}

/** The front door: start, carry on, or read up on the damage. */
export function FuryTitle({
  save,
  platform,
  problem,
  onPlay,
  onToggle,
}: TitleProps) {
  const { deviceClass: device, frames, caps } = platform;
  const [menu, setMenu] = useState<Menu>(null);
  const daily = useDailyScore(save.daily);
  const { run } = save;
  const level = continueAt(run);
  const back = () => setMenu(null);
  const sheet = menu === 'sheet';
  const start = (mode: FuryMode) => {
    const guide = guideBeforePlay(mode, device, daily);
    if (guide) setMenu(guide);
    else onPlay(mode);
  };
  return (
    <>
      <section className="fury-title">
        <div className="fury-screening">
          <TitleHead />
          <PlayButtons level={level} daily={daily} onPlay={start} />
          {run && level !== null && (
            <FuryPostcard venue={venueAt(standardRoute(), run.stop)} />
          )}
          <TitleFilm
            frames={frames}
            still={caps.motion === 'reduced'}
            obscured={menu !== null}
          />
        </div>
        <footer>
          <TitleFooter
            save={save}
            problem={problem}
            onToggle={onToggle}
            show={setMenu}
          />
        </footer>
        {menu && menu !== 'sheet' && (
          <FuryControls
            device={device}
            onBack={back}
            onPlay={menu === 'controls' ? undefined : () => onPlay(menu)}
            replaces={menu === 'fresh' && level !== null ? level : undefined}
          />
        )}
      </section>
      {sheet && <FuryFeats earned={save.feats} onClose={back} />}
    </>
  );
}
