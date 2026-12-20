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

/** Reserve one line for the bill, even on a phone with both corpses still flying. */
export function epitaph(actor: ActorId, duet: boolean) {
  if (!hasAct(actor)) return 'BRING A MOP';
  const line = CAUSE_OF_DEATH[actor];
  if (!duet) return line;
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
