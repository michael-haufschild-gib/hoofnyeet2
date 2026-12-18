import { FEATS, featsNamed } from '../sim/gear/feats';
import { bestGrade, gradeId, SOUVENIRS, souvenirsIn } from '../sim/gear/tour';
import { REALMS, realmName, type RealmId } from '../sim/content/realms';
import './fury-tour.css';
import './paper/news.css';

function Souvenir({ realm }: { realm: RealmId }) {
  return (
    <img
      className="fury-souvenir"
      src={'/arcade/cards/' + SOUVENIRS[realm] + '.webp'}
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

/** The best rank ever earned in a world, stamped on its passport page. */
function Grade({
  earned,
  realm,
}: {
  earned: readonly string[];
  realm: RealmId;
}) {
  const best = bestGrade(earned, realm);
  if (!best) return null;
  return <i className={'fury-grade fury-grade-' + best}>{best}</i>;
}

/** The passport: a view of every world, with its souvenir once it is won. */
function Passport({ earned }: { earned: readonly string[] }) {
  const won = souvenirsIn(earned);
  return (
    <ul className="fury-passport">
      {REALMS.map((realm) => (
        <li
          key={realm.id}
          className={won.includes(realm.id) ? 'fury-stamped' : ''}
        >
          <img
            src={'/arcade/cards/' + realm.id + '.webp'}
            alt=""
            width={420}
            height={280}
            loading="lazy"
          />
          {won.includes(realm.id) && <Souvenir realm={realm.id} />}
          <Grade earned={earned} realm={realm.id} />
          <b>{realmName(realm.id)}</b>
        </li>
      ))}
    </ul>
  );
}

interface SheetProps {
  earned: readonly string[];
  onClose: () => void;
}

/** The whole rap sheet: what has been done, and what is still to do. */
export function FuryFeats({ earned, onClose }: SheetProps) {
  const done = FEATS.filter((feat) => earned.includes(feat.id)).length;
  const aces = REALMS.filter((realm) =>
    earned.includes(gradeId(realm.id, 'S')),
  ).length;
  return (
    <section className="fury-veil fury-sheet" aria-label="Rap sheet">
      <h2>Rap sheet</h2>
      <p>
        {done} of {FEATS.length} offences on record &bull;{' '}
        {souvenirsIn(earned).length} of {REALMS.length} souvenirs &bull; {aces}{' '}
        of {REALMS.length} worlds at rank S
      </p>
      <Passport earned={earned} />
      <ul className="fury-feats">
        {FEATS.map((feat) => (
          <li
            key={feat.id}
            className={earned.includes(feat.id) ? 'fury-feat-done' : ''}
          >
            <i className={'fury-feat-icon fury-feat-' + feat.cell} />
            <b>{feat.name}</b>
            <span>{feat.blurb}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="fury-button" onClick={onClose}>
        Back
      </button>
    </section>
  );
}

/** A postcard from wherever the run in progress has got to. */
export function FuryPostcard({ realm }: { realm: RealmId }) {
  return (
    <figure className="fury-postcard">
      <img
        className="fury-postcard-view"
        src={'/arcade/cards/' + realm + '.webp'}
        alt=""
        width={420}
        height={280}
      />
      <img
        className="fury-postcard-guests"
        src={'/arcade/post/' + realm + '.webp'}
        alt=""
        width={672}
        height={224}
      />
      <figcaption>
        Next stop
        <b>{realmName(realm)}</b>
      </figcaption>
    </figure>
  );
}
