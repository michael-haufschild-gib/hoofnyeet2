import { FreeGate } from './start/free';
import { StartingGate } from './start/gate';
import { FREE_PLAY_LIMIT, startStop, type FuryMode } from './selection';
import { MenuButton } from './paper/button';
import { blankFury } from '../sim/fresh';
import { SUPERS } from '../sim/types/auto';
import { specialCharge } from '../sim/combat/charge';
import { useEffect, useMemo, useState } from 'react';
import type { DeviceClass } from '../../../../packages/core/src/index';
import type { PreparedHost } from '../../../../packages/host/src/index';
import type { FuryAudio } from '../audio/audio';
import { powerCount } from '../sim/types/footwork';
import { FuryMoves } from './moves/book';
import { FEATS } from '../sim/gear/feats';
import { specialCost } from '../sim/types/special';
import type { FurySave } from '../save/save';
import { standardRoute } from '../sim/content/realms';
import { venueAt } from '../sim/content/venues';
import { FuryControls } from './fury-controls';
import { FuryFeats, FuryPostcard } from './fury-feats';
import { FuryStats } from './fury-stats';
import { TitleHead, TitleGlyph } from './fury-title-art';
import type { FuryPlayback } from '../audio/menu';
import { MixerButtons } from './paper/mixer';
import { useSystemBack } from './keyboard/back';
import { TitleFilm } from './matinee/film';
import './fury-title.css';
import './fury-title-controls.css';
import './paper/mixer.css';

type Menu =
  | 'sheet'
  | 'controls'
  | 'moves'
  | 'start'
  | 'free'
  | Exclude<FuryMode, 'continue'>
  | null;

interface TitleProps {
  host: PreparedHost;
  audio: FuryAudio;
  save: FurySave;
  /** Why progress is not being kept, or an empty string. */
  problem: string;
  onPlay: (mode: FuryMode) => void;
  onSelect: (mode: FuryMode) => void;
  playback: FuryPlayback;
  onToggle: (part: 'music' | 'effects', unlock: boolean) => void;
}

/** Both numbers follow the same checkpoint rules as Keep kicking, including Head Start. */
function ReturningBill({ run }: { run: NonNullable<FurySave['run']> }) {
  const s = useMemo(() => blankFury({ seed: run.seed, resume: run }), [run]);
  const venue = venueAt(s.route, s.stop);
  const count = s.tally.kills;
  const charge = specialCharge(s);
  const cost = specialCost(s.stop);
  const { armed, weapon, meter } = s.meter;
  const auto = armed
    ? SUPERS.find((item) => item.id === weapon)?.name
    : Math.floor(meter * 100) + '%';
  return (
    <p className="fury-pitch">
      <span className="fury-next-stop">
        Next stop <b>{venue.title}</b>
      </span>
      <span className="fury-indictment">
        {count ? (
          <>
            {count.toLocaleString('en-US')} {count === 1 ? 'count' : 'counts'}{' '}
            of hoofslaughter
          </>
        ) : (
          'No witnesses. Yet.'
        )}
      </span>
      <br />
      <b>SPECIAL</b> {charge === cost ? 'full' : charge + '/' + cost}
      {' · '}
      <b>AUTO</b> {auto}
    </p>
  );
}

interface PlayProps {
  run: FurySave['run'];
  level: number | null;
  onFree: () => void;
  onPlay: (mode: FuryMode) => void;
}

function selectedMode(level: number | null, menu: Menu = null) {
  if (
    (menu !== null && typeof menu === 'object') ||
    menu === 'fresh' ||
    menu === 'challenge' ||
    menu === 'stroke'
  )
    return menu;
  return level === null ? 'fresh' : 'continue';
}

function PlayButtons({ run, level, onFree, onPlay }: PlayProps) {
  const resume = level !== null;
  return (
    <div className="fury-start">
      <MenuButton
        className="fury-button fury-play"
        aria-haspopup={resume ? undefined : 'dialog'}
        onClick={() => onPlay(selectedMode(level))}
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
      </MenuButton>
      <div className="fury-other-runs">
        {resume && (
          <MenuButton
            className="fury-button"
            aria-haspopup="dialog"
            onClick={() => onPlay('fresh')}
          >
            <TitleGlyph name="restart" />
            New run
          </MenuButton>
        )}
        <MenuButton
          className="fury-button fury-free"
          aria-label="Free Play"
          aria-haspopup="dialog"
          onClick={onFree}
        >
          <TitleGlyph name="skull" />
          <span>
            Free Play <small>Levels 1–{FREE_PLAY_LIMIT}</small>
          </span>
        </MenuButton>
      </div>
      {resume && run ? (
        <ReturningBill run={run} />
      ) : (
        <p className="fury-pitch">
          <b>HOOF</b> left. <b>YEET</b> right. Kick anything that gets close.
          <br />
          Land {specialCost(0)} kicks to charge <b>SPECIAL</b>.
        </p>
      )}
    </div>
  );
}

function TitleFooter({
  save,
  power,
  problem,
  playback,
  onToggle,
  show,
}: Pick<TitleProps, 'save' | 'problem' | 'onToggle' | 'playback'> & {
  power: boolean;
  show: (menu: 'sheet' | 'controls' | 'moves') => void;
}) {
  const done = FEATS.filter((feat) => save.feats.includes(feat.id)).length;
  return (
    <>
      <FuryStats
        stats={[
          { label: 'Best', value: save.best },
          { label: 'Combo', value: save.bestCombo },
          { label: 'Best level', value: save.bestWorlds + 1 },
          { label: 'Bodies', value: save.kills },
        ]}
      />
      {problem && (
        <p className="fury-problem" role="alert">
          {problem}
        </p>
      )}
      <div className="fury-toggles">
        <MixerButtons
          music={playback.music}
          effects={playback.effects}
          onToggle={onToggle}
        />
        <MenuButton
          className="fury-rap"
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
        </MenuButton>
        <MenuButton aria-haspopup="dialog" onClick={() => show('controls')}>
          <TitleGlyph name="controls" />
          Controls
        </MenuButton>
        {power && (
          <MenuButton aria-haspopup="dialog" onClick={() => show('moves')}>
            <TitleGlyph name="next" />
            Moves
          </MenuButton>
        )}
      </div>
    </>
  );
}

function StartGuide({
  menu,
  level,
  device,
  show,
  choose,
  onPlay,
}: Pick<TitleProps, 'onPlay'> & {
  menu: Menu;
  level: number | null;
  device: DeviceClass;
  show: (menu: Menu) => void;
  choose: (mode: FuryMode) => void;
}) {
  const [freeLevel, setFreeLevel] = useState(1);
  if (!menu || menu === 'sheet' || menu === 'moves') return null;
  const back = () => show(typeof menu === 'object' ? 'free' : null);
  if (menu === 'start') return <StartingGate back={back} choose={choose} />;
  if (menu === 'free')
    return (
      <FreeGate
        initial={freeLevel}
        desktop={device === 'desktop'}
        back={back}
        play={(number) => {
          setFreeLevel(number);
          choose({ freeLevel: number });
        }}
      />
    );
  if (menu === 'controls')
    return (
      <FuryControls stop={(level ?? 1) - 1} device={device} onBack={back} />
    );
  return (
    <FuryControls
      stop={startStop(menu)}
      device={device}
      onBack={back}
      onPlay={() => onPlay(menu)}
      replaces={typeof menu === 'object' ? undefined : (level ?? undefined)}
    />
  );
}

function guideBeforePlay(
  mode: FuryMode,
  device: DeviceClass,
  level: number | null,
) {
  if (mode === 'continue') return null;
  if (typeof mode !== 'object' && level !== null) return mode;
  return device === 'desktop' ? mode : null;
}

/** Level one still earns pity. An untouched legacy checkpoint has nothing to resume. */
function continueAt(run: FurySave['run']) {
  if (!run || (run.stop === 0 && run.tries === 0)) return null;
  return run.stop + 1;
}

/** The front door: start, carry on, or read up on the damage. */
export function FuryTitle({
  save,
  host,
  audio,
  problem,
  playback,
  onPlay,
  onSelect,
  onToggle,
}: TitleProps) {
  const { deviceClass: device, frames, caps } = host.platform;
  const [menu, setMenu] = useState<Menu>(null);
  const { run } = save;
  const earned = run ? powerCount(run.seed, run.stop) : 0;
  const level = continueAt(run);
  const selected = selectedMode(level, menu);
  useEffect(() => onSelect(selected), [onSelect, selected]);
  const back = () => setMenu(null);
  useSystemBack(menu === null ? 'title' : back);
  const sheet = menu === 'sheet';
  const choose = (mode: FuryMode) => {
    const guide = guideBeforePlay(mode, device, level);
    if (guide) setMenu(guide);
    else onPlay(mode);
  };
  return (
    <>
      <section className="fury-title">
        <div className="fury-screening">
          <TitleHead />
          <PlayButtons
            run={run}
            level={level}
            onFree={() => setMenu('free')}
            onPlay={(mode) =>
              mode === 'fresh' ? setMenu('start') : choose(mode)
            }
          />
          {run && level !== null && (
            <FuryPostcard
              key={run.stop}
              venue={venueAt(standardRoute(), run.stop)}
            />
          )}
          <TitleFilm
            frames={frames}
            still={caps.motion === 'reduced'}
            obscured={menu !== null}
          />
        </div>
        <footer>
          <TitleFooter
            power={earned > 0}
            save={save}
            problem={problem}
            playback={playback}
            onToggle={onToggle}
            show={setMenu}
          />
        </footer>
        <StartGuide
          menu={menu}
          level={level}
          device={device}
          show={setMenu}
          choose={choose}
          onPlay={onPlay}
        />
      </section>
      {menu === 'moves' && run && earned > 0 && (
        <FuryMoves
          stop={run.stop}
          earned={earned}
          host={host}
          audio={audio}
          art={null}
          onBack={back}
        />
      )}
      {sheet && <FuryFeats earned={save.feats} onClose={back} />}
    </>
  );
}
