import { nextRandom, stream } from '../../../../../../packages/core/src/index';
import { REALMS, type RealmId } from '../../../sim/content/realms';
import { FANS, TRACKSIDE, type FanId, type Supporter } from '../supporters';

const ACTS = ['point', 'bounce', 'duck'] as const;

/** A seated role stays with the face through knocks and travel. */
export interface CrowdTicket {
  who: Supporter;
  act: (typeof ACTS)[number];
}

// The foam finger and clerk's petition point. The seal has to keep its
// ball up. The mouse and lifeguard would rather save their own skins.
const VISITOR: Record<FanId, CrowdTicket['act']> = {
  cowFan: 'point',
  clerkFan: 'point',
  gummyFan: 'bounce',
  sealFan: 'bounce',
  mouseFan: 'duck',
  guardFan: 'duck',
};

const TOURISTS = FANS.map((fan) => ({ who: { fan }, act: VISITOR[fan] }));

function take<T>(group: readonly T[], position: number) {
  const item = group[position % group.length];
  if (!item) throw new Error('Empty spectator section');
  return item;
}

/** Give each of the local trio a clear shot on phones. Draw only from their
 * own sheets and the shared six-up page. A visit turns over after both legs. */
export function audienceParty(id: RealmId, seed: number, stop: number) {
  const locals = TRACKSIDE[id].crowd;
  const visitors = TOURISTS.filter(
    (guest) => !locals.some((who) => 'fan' in who && who.fan === guest.who.fan),
  );
  const tour = Math.floor(stop / REALMS.length);
  const first = (seed >>> 0) + stop + tour;
  const tickets = stream(seed, 'view:stands:' + id);
  const away = Math.floor(nextRandom(tickets) * visitors.length) + tour * 2;
  const left = take(visitors, away);
  const right = take(visitors, away + 1);
  const far = take(visitors, away + 2);
  const lead = take(locals, first);
  const act = 'fan' in lead ? VISITOR[lead.fan] : take(ACTS, first);
  const next = ACTS.indexOf(act) + 1;
  const a = { who: lead, act };
  const b = { who: take(locals, first + 1), act: take(ACTS, next) };
  const c = { who: take(locals, first + 2), act: take(ACTS, next + 1) };
  const swap = nextRandom(tickets) < 0.5 !== (tour % 2 === 1);
  // Centre, right wing, then back around to the left. Seat -2 always
  // holds the local board. Nobody sits next to a copy of themselves.
  const row: CrowdTicket[] = [
    a,
    swap ? c : b,
    right,
    c,
    far,
    a,
    c,
    b,
    far,
    c,
    right,
    b,
    left,
    a,
    swap ? b : c,
  ];
  return { row, reviews: (seed >>> 0) + tour * 5 };
}

/** A negative track position wraps around the same ring of seats. */
export function audienceSeat(row: readonly CrowdTicket[], cell: number) {
  return take(row, (cell % row.length) + row.length);
}
