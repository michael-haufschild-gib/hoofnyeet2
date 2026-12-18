import { useEffect, useState } from 'react';
import type { DeviceClass } from '../../../../packages/core/src/index';
import { FEATS } from '../sim/gear/feats';
import { SPECIAL_COST } from '../sim/types/special';
import type { FurySave } from '../save/save';
import { realmAt, standardRoute } from '../sim/content/realms';
import { FuryControls } from './fury-controls';
import { FuryFeats, FuryPostcard } from './fury-feats';
import { FuryStats } from './fury-stats';
import './fury-title.css';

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
  device: DeviceClass;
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
        {resume ? (
          <>
            Keep kicking <small>level {level}</small>
          </>
        ) : (
          'Start kicking'
        )}
      </button>
      <div className="fury-other-runs">
        {resume && (
          <button
            type="button"
            className="fury-button"
            onClick={() => onPlay('fresh')}
          >
            New run
          </button>
        )}
        <button
          type="button"
          className="fury-button fury-daily"
          onClick={() => onPlay('daily')}
        >
          Daily massacre
          {daily !== null && (
            <small>today&apos;s best {daily.toLocaleString('en-US')}</small>
          )}
        </button>
      </div>
    </div>
  );
}

/** What the weather over the title is made of, and how big each bit is. */
const DRIZZLE = [
  { art: 'carnage/heart', width: 166, height: 256 },
  { art: 'sprites/eye', width: 93, height: 96 },
  { art: 'carnage/brain', width: 256, height: 231 },
  { art: 'carnage/droplet', width: 43, height: 96 },
  { art: 'carnage/tooth', width: 103, height: 128 },
  { art: 'carnage/sausage', width: 192, height: 100 },
  { art: 'carnage/droplet', width: 43, height: 96 },
  { art: 'sprites/bone', width: 96, height: 60 },
  { art: 'carnage/droplet', width: 43, height: 96 },
] as const;

/** A light shower of organs behind everything on the title. */
function Drizzle() {
  return (
    <div className="fury-drizzle" aria-hidden="true">
      {DRIZZLE.map((bit, index) => (
        <img
          key={bit.art + String(index)}
          src={'/art/' + bit.art + '.webp'}
          alt=""
          width={bit.width}
          height={bit.height}
        />
      ))}
    </div>
  );
}

/** The weather and the pony that stand behind the title. */
function TitleArt() {
  return (
    <>
      <Drizzle />
      <img
        className="fury-cloud"
        src="/art/sprites/pocket-weather.svg"
        alt=""
        width={180}
        height={140}
      />
      <img
        className="fury-hero"
        src="/arcade/buttercup-864.webp"
        srcSet="/arcade/buttercup-640.webp 640w, /arcade/buttercup-864.webp 864w, /arcade/buttercup-1200.webp 1200w"
        sizes="(orientation: portrait) 44vw, 36vw"
        alt=""
        width={864}
        height={690}
      />
    </>
  );
}

function TitleHead() {
  return (
    <div className="fury-title-head">
      <img
        className="fury-wordmark"
        src="/arcade/wordmark-816.webp"
        srcSet="/arcade/wordmark-608.webp 608w, /arcade/wordmark-816.webp 816w, /arcade/wordmark-1088.webp 1088w"
        sizes="(orientation: portrait) 56vw, 352px"
        alt="Hoof & Yeet"
        width={816}
        height={628}
      />
      <h1>Hind Legs of Fury</h1>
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
          onClick={() => onToggle('music')}
        >
          Music {save.music ? 'on' : 'off'}
        </button>
        <button
          type="button"
          aria-pressed={save.effects}
          onClick={() => onToggle('effects')}
        >
          Sound {save.effects ? 'on' : 'off'}
        </button>
        <button type="button" onClick={() => show('sheet')}>
          Rap sheet {done}/{FEATS.length}
        </button>
        <button type="button" onClick={() => show('controls')}>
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
  device,
  problem,
  onPlay,
  onToggle,
}: TitleProps) {
  const [menu, setMenu] = useState<Menu>(null);
  const daily = useDailyScore(save.daily);
  const { run } = save;
  const level = continueAt(run);
  const back = () => setMenu(null);
  if (menu === 'sheet') return <FuryFeats earned={save.feats} onClose={back} />;
  const start = (mode: FuryMode) => {
    const guide = guideBeforePlay(mode, device, daily);
    if (guide) setMenu(guide);
    else onPlay(mode);
  };
  return (
    <section className="fury-title">
      <TitleArt />
      <FuryPostcard realm={realmAt(standardRoute(), run?.stop ?? 0).id} />
      <TitleHead />
      <div className="fury-title-body">
        <PlayButtons level={level} daily={daily} onPlay={start} />
        <TitleFooter
          save={save}
          problem={problem}
          onToggle={onToggle}
          show={setMenu}
        />
      </div>
      {menu && (
        <FuryControls
          device={device}
          onBack={back}
          onPlay={menu === 'controls' ? undefined : () => onPlay(menu)}
          replaces={menu === 'fresh' && level !== null ? level : undefined}
        />
      )}
    </section>
  );
}
