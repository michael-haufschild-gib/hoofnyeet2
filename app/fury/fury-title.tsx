import { useState } from 'react';
import { FEATS } from '../../lib/fury/gear/feats';
import type { FurySave } from '../../lib/fury/save';
import { realmAt, standardRoute } from '../../lib/fury/realms';
import { FuryFeats, FuryPostcard } from './fury-feats';
import { FuryStats } from './fury-stats';
import './fury-title.css';

/** How a run starts: where the last one stopped, from scratch, or the daily. */
export type FuryMode = 'continue' | 'fresh' | 'daily';

interface TitleProps {
  save: FurySave;
  /** Why progress is not being kept, or an empty string. */
  problem: string;
  onPlay: (mode: FuryMode) => void;
  onToggle: (part: 'music' | 'effects') => void;
}

/** The big button, and under it a way to throw the run in progress away. */
function PlayButtons({ save, onPlay }: Pick<TitleProps, 'save' | 'onPlay'>) {
  const level = (save.run?.stop ?? 0) + 1;
  if (level <= 1)
    return (
      <button
        type="button"
        className="fury-button fury-play"
        onClick={() => onPlay('fresh')}
      >
        Start kicking
      </button>
    );
  return (
    <>
      <button
        type="button"
        className="fury-button fury-play"
        onClick={() => onPlay('continue')}
      >
        Keep kicking
        <small>level {level}</small>
      </button>
      <button
        type="button"
        className="fury-button"
        onClick={() => onPlay('fresh')}
      >
        New run
      </button>
    </>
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

/** The front door: the wordmark, the pitch and one very large button. */
export function FuryTitle({ save, problem, onPlay, onToggle }: TitleProps) {
  const [sheet, setSheet] = useState(false);
  const done = FEATS.filter((feat) => save.feats.includes(feat.id)).length;
  if (sheet)
    return <FuryFeats earned={save.feats} onClose={() => setSheet(false)} />;
  return (
    <section className="fury-title">
      <TitleArt />
      <FuryPostcard realm={realmAt(standardRoute(), save.run?.stop ?? 0).id} />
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
          Two buttons. <b>HOOF</b> kicks left. <b>YEET</b> kicks right. Kick on
          the beat. Die, and go again from the same level.
        </p>
      </div>
      <div className="fury-title-body">
        <PlayButtons save={save} onPlay={onPlay} />
        <button
          type="button"
          className="fury-button fury-daily"
          onClick={() => onPlay('daily')}
        >
          Daily massacre
          {save.daily && (
            <small>
              today&apos;s best {save.daily.score.toLocaleString('en-US')}
            </small>
          )}
        </button>
        <FuryStats
          stats={[
            { label: 'Best', value: save.best },
            { label: 'Combo', value: save.bestCombo },
            { label: 'Level', value: save.bestWorlds + 1 },
            { label: 'Bodies', value: save.kills },
          ]}
        />
        {problem && <p className="fury-problem">{problem}</p>}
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
          <button type="button" onClick={() => setSheet(true)}>
            Rap sheet {done}/{FEATS.length}
          </button>
          <a href="?classic">Classic mode</a>
        </div>
      </div>
    </section>
  );
}
