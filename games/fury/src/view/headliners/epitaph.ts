import { bossAt, plusOneAt } from '../../sim/content/realms';
import type { FuryState } from '../../sim/types/types';
import {
  bossAct,
  isSolarBoss,
  hasAct,
  type BossActor,
} from '../../sim/content/bosses';
import type { ActorId } from '../../sim/content/roster';

const CAUSE_OF_DEATH: Readonly<Record<BossActor, string>> = {
  baler: 'HE DIED AS HE LIVED. IN BITS.',
  jaws: '32 TEETH. 33 EXIT WOUNDS.',
  piano: 'CAUSE OF DEATH • B FLAT',
  officeGoose: 'HR HAS BEEN LET GO',
  mothership: 'UNIDENTIFIED FLYING UDDER',
  reaper: 'DEATH IS FUCKING DEAD',
  lobster: 'THE KING HAS BEEN FLUSHED',
  turkey: 'STUFFED THE WRONG END',
  boar: 'EXTINCT AGAIN. SORRY.',
  diva: 'SHE HIT A HIGH SPLAT',
  appendix: 'HOLY SHIT. LITERALLY.',
  cuckoo: 'CLOCKED OUT PERMANENTLY',
  sun: 'YOU YEETED THE SUN. IT HAD A FAMILY.',
  organCart: 'FREE ORGANS • BRING A BAG',
  floss: '9 OUT OF 10 DENTISTS FLED',
  popcorn: 'REFILLS ARE NOW MANDATORY',
  frostbite: 'TOE TAGS ON EVERY TOE',
  blender: 'NOW 80% PULP',
  toasterBoss: 'THE TOAST POPPED FIRST',
  shitbeard: 'ALL HANDS ON DECK. JUST HANDS.',
  maitre: 'TABLE FOR NONE',
  widow: 'TILL DEATH DID YOU PART',
  dove: 'TWO TURDS. ONE STONE.',
  rites: 'BURY BOTH HALVES',
  blueSun: 'SECOND SUN. SAME ARSE.',
  rent: 'DEPOSIT WITHHELD FOR STAINS',
  sugar: 'JAWBREAKER. JAW BROKEN.',
  claw: 'PRIZE JAMMED IN RECTUM',
  postmaster: 'RETURNED IN SEVERAL ENVELOPES',
  ray: 'A LITTLE OFF THE TOP',
  exorcyst: 'OUT, YOU LITTLE SHIT',
  codfish: 'COD IS DEAD',
  chef: 'KISS WHAT’S LEFT OF THE CHEF',
  granny: 'SHE LEFT YOU HER TEETH',
  forceps: 'IT’S A BOUNCING BABY HEAD',
  sphincter: 'RIPPED HIM A THIRD ONE',
  brenda: 'MOTHER AND SON. SAME BUCKET.',
};

// The double stamp eats a third of the line. A returning guest gets the last laugh.
const DOUBLE_BILL: Partial<
  Record<BossActor, readonly [lead: string, guest: string]>
> = {
  organCart: ['FREE GUTS! BYO BAG', 'BAG’S GOT A PULSE'],
  floss: ['9/10 DENTISTS FLED', '#10’S IN THE CORN'],
  popcorn: ['MANDATORY REFILLS', 'HE POPPED BACK'],
  shitbeard: ['ALL HANDS. NO CREW', 'STILL SHORT-HANDED'],
  rent: ['STAINS COST EXTRA', 'WHAT DEPOSIT?'],
  postmaster: ['SENT IN 12 PIECES', 'HEAD SHIPS FREE'],
  chef: ['KISS THE LEFTOVERS', 'CHEF’S ON THE MENU'],
  forceps: ['BOUNCING BABY HEAD', 'STILL BOUNCING!'],
};

/** Reserve one line for the bill, even on a phone with both corpses still flying. */
export function epitaph(actor: ActorId, guest: ActorId | undefined) {
  if (!hasAct(actor)) return 'BRING A MOP';
  const solo = CAUSE_OF_DEATH[actor];
  if (!guest) return solo;
  const line = DOUBLE_BILL[actor]?.[actor === guest ? 1 : 0] ?? solo;
  return line.length < 24 ? 'DOUBLE! • ' + line : 'TWO STIFFS. ONE FUNERAL.';
}

/** Original set pieces and Shellac Falls keep their own exits on reordered bills. */
export function pressTicket(s: FuryState) {
  if (!s.duel) return false;
  const host = bossAt(s.route, s.stop).actor;
  if (host === 'sugar' || isSolarBoss(host) || !bossAct(host).round)
    return false;
  const guest = plusOneAt(s.route, s.stop)?.actor;
  return (
    guest === 'cuckoo' ||
    !!(guest && !isSolarBoss(guest) && bossAct(guest).round)
  );
}
