import { PaperPicture } from './paper/pictures';
import { MenuButton } from './paper/button';
import {
  useContext,
  useLayoutEffect,
  useState,
  type KeyboardEvent,
} from 'react';
import { useFuryDialog } from './keyboard/back';
import { FEATS, featsNamed } from '../sim/gear/feats';
import { bestGrade, gradeId, SOUVENIRS, souvenirsIn } from '../sim/gear/tour';
import { REALMS, realmName, type RealmId } from '../sim/content/realms';
import type { Venue } from '../sim/content/venues';
import { TitleGlyph } from './fury-title-art';
import { watchPortrait } from './cameos/encore';
import './fury-tour.css';
import './paper/ledger.css';
import './cameos/mugshots.css';
import './paper/passport.css';
import './paper/news.css';

function Souvenir({ realm }: { realm: RealmId }) {
  const picture = useContext(PaperPicture);
  return (
    <img
      className="fury-souvenir"
      src={picture('/arcade/cards/' + SOUVENIRS[realm] + '.webp')}
      alt=""
      width={152}
      height={152}
    />
  );
}

/** Most lines of news a card shows before it just counts the rest. */
const NEWS_LINES = 3;

/** Lines just added to the rap sheet, for the cards that follow a level. */
export function FuryNews({ news }: { news: readonly string[] }) {
  if (news.length === 0) return null;
  const gifts = souvenirsIn(news);
  const feats = featsNamed(news).slice(0, NEWS_LINES - gifts.length);
  const more = news.length - gifts.length - feats.length;
  return (
    <div className="fury-news">
      <h3>New on your rap sheet</h3>
      <ul>
        {gifts.map((realm) => (
          <li key={realm}>
            <Souvenir realm={realm} />
            <span className="fury-sr">Souvenir</span>
            <b>{realmName(realm)}</b>
          </li>
        ))}
        {feats.map((feat) => (
          <li key={feat.id}>
            <i className={'fury-feat-icon fury-feat-' + feat.cell} />
            <b>{feat.name}</b>
          </li>
        ))}
        {more > 0 && <li>+{more} more</li>}
      </ul>
    </div>
  );
}

interface Shelf {
  earned: readonly string[];
}

function Offences({ earned }: Shelf) {
  return (
    <ul className="fury-feats" aria-label="Offences">
      {FEATS.map((feat) => {
        const done = earned.includes(feat.id);
        return (
          <li key={feat.id} data-earned={done}>
            <span className="fury-prior">
              <i className={'fury-feat-icon fury-feat-' + feat.cell} />
              <TitleGlyph name={done ? 'check' : 'lock'} />
            </span>
            <div>
              <h3>{feat.name}</h3>
              <p>{feat.blurb}</p>
              <span className="fury-sr">
                {done ? 'On record' : 'Not earned'}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** The passport records each world's best grade independently of its souvenir. */
function Passport({ earned }: Shelf) {
  const won = souvenirsIn(earned);
  const aces = REALMS.filter((realm) =>
    earned.includes(gradeId(realm.id, 'S')),
  ).length;
  return (
    <>
      <p className="fury-honours">
        <b>
          {aces} of {REALMS.length} worlds at rank S
        </b>
        Yeet a boss to steal a souvenir.
      </p>
      <ul className="fury-passport" aria-label="Souvenirs">
        {REALMS.map(({ id }) => {
          const grade = bestGrade(earned, id);
          const collected = won.includes(id);
          return (
            <li key={id} data-earned={collected}>
              <div className="fury-stamp">
                <img
                  src={'/arcade/cards/' + id + '.webp'}
                  alt=""
                  width={420}
                  height={280}
                  loading="lazy"
                />
                {collected && <Souvenir realm={id} />}
                {grade ? (
                  <span className="fury-grade" data-grade={grade}>
                    <span className="fury-sr">Best rank </span>
                    {grade}
                  </span>
                ) : (
                  <TitleGlyph name="lock" />
                )}
              </div>
              <h3>{realmName(id)}</h3>
              <span className="fury-sr">
                {collected ? 'Souvenir collected' : 'No souvenir yet'}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function Suspect({ done }: { done: number }) {
  const record =
    done === 0 ? 'innocent' : done === FEATS.length ? 'wanted' : 'repeat';
  const charge = {
    innocent: 'No priors. Yet.',
    repeat: 'Armed and hoofed.',
    wanted: 'Arrest on sight.',
  };
  return (
    <div className="fury-suspect" data-record={record}>
      <i aria-hidden="true" ref={watchPortrait} />
      <div>
        <h2>Rap sheet</h2>
        <p>{charge[record]}</p>
      </div>
    </div>
  );
}

interface SheetProps extends Shelf {
  onClose: () => void;
}

// A short arrow tap should always reveal another line, even during rotation.
const LINE_STEP = 40;

function readingPosition({
  currentTarget: sheet,
  key,
}: KeyboardEvent<HTMLDialogElement>) {
  switch (key) {
    case 'Home':
      return 0;
    case 'End':
      return sheet.scrollHeight;
    case 'ArrowDown':
      return sheet.scrollTop + LINE_STEP;
    case 'ArrowUp':
      return sheet.scrollTop - LINE_STEP;
    default:
      return undefined;
  }
}

// Rotation repacks the rows. Complete the jump on this layout before another key or resize.
function readRecords(event: KeyboardEvent<HTMLDialogElement>) {
  if (event.defaultPrevented || event.nativeEvent.isComposing) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const top = readingPosition(event);
  if (top === undefined) return;
  event.preventDefault();
  event.currentTarget.scrollTo({ top, behavior: 'instant' });
}

/** Open the case file over the stopped projector. Escape and Back restore the original trigger. */
export function FuryFeats({ earned, onClose }: SheetProps) {
  const [page, setPage] = useState<'Offences' | 'Souvenirs'>('Souvenirs');
  const sheet = useFuryDialog(onClose);
  const done = featsNamed(earned).length;
  useLayoutEffect(() => {
    sheet.current?.scrollTo({ top: 0 });
  }, [page, sheet]);
  return (
    <dialog
      className="fury-sheet"
      ref={sheet}
      aria-label="Rap sheet"
      onKeyDown={readRecords}
      onCancel={onClose}
    >
      <header>
        <div className="fury-docket">
          <Suspect done={done} />
          <MenuButton className="fury-button fury-play" onClick={onClose}>
            Back
          </MenuButton>
          <fieldset aria-label="Records">
            <MenuButton
              aria-pressed={page === 'Souvenirs'}
              onClick={() => setPage('Souvenirs')}
            >
              Souvenirs{' '}
              <b>
                {souvenirsIn(earned).length}/{REALMS.length}
              </b>
            </MenuButton>
            <MenuButton
              aria-pressed={page === 'Offences'}
              onClick={() => setPage('Offences')}
            >
              Offences{' '}
              <b>
                {done}/{FEATS.length}
              </b>
            </MenuButton>
          </fieldset>
        </div>
      </header>
      <div className="fury-ledger" key={page}>
        {page === 'Offences' ? (
          <Offences earned={earned} />
        ) : (
          <Passport earned={earned} />
        )}
      </div>
    </dialog>
  );
}

/** A postcard from wherever the run in progress has got to. */
export function FuryPostcard({ venue }: { venue: Venue }) {
  const realm = venue.id;
  const [landscape, painted] = useState(false);
  const [cast, arrived] = useState(false);
  return (
    <figure
      className="fury-postcard"
      data-ready={landscape && cast ? true : undefined}
    >
      <img
        className="fury-postcard-view"
        loading="lazy"
        fetchPriority="low"
        onLoad={() => painted(true)}
        src={'/arcade/cards/' + realm + '.webp'}
        alt=""
        width={420}
        height={280}
      />
      <img
        className="fury-postcard-guests"
        loading="lazy"
        fetchPriority="low"
        onLoad={() => arrived(true)}
        src={'/arcade/post/' + realm + '.webp'}
        alt=""
        width={672}
        height={224}
      />
      <figcaption>
        Next stop
        <b>{venue.title}</b>
      </figcaption>
    </figure>
  );
}
