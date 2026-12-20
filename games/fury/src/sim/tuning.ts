/**
 * Shared constants of the brawl. Durations are seconds, distances are world
 * units measured from the pony, which stands at x = 0 on the ground line y = 0.
 */

/** Fixed simulation step. Every run is a pure function of seed and step count. */
export const STEP = 1 / 120;
/**
 * Outcome version of the sim, stamped on every golden. Bump it, alone in its
 * commit, when a change makes the same inputs play out differently.
 */
export const RULES = 101;

/** The opening three stops teach the lanes, a perk and a return shot. */
export const LESSON_STOPS = 3;

/** After level 30 the opening blow bites harder and AUTO leaves a flank to defend. */
export const HEAVY_FROM = 30;

/** Paid crossings before the next kick cracks a piggybank. */
export const BANK_FLIPS = 5;

/** Fight-ending recoil and breakup before the judges take the stage. */
export const KNOCKOUT_TIME = 1.25;
/** The judges and the trip both spend time from a running Rampage. */
export const PHASE_TIME = {
  lull: 0.4,
  clear: KNOCKOUT_TIME + 2.2,
  travel: 1.8,
};

/** A regular buck reaches this far at full extension. */
export const REACH = 124;
/** Outer edge of the zone that grades a kick as perfect. */
export const SWEET = 109;
/** Where an attacker stands exactly on its beat. */
export const STRIKE = 92;
/** Distance at which an unkicked attacker hurts the pony. */
export const CONTACT = 68;
/** A long travel clock can place the same impact a fraction of a pixel outside the line. */
export const CONTACT_EDGE = CONTACT + 1e-7;
/** Attackers enter the world here, beyond every supported aspect ratio. */
export const SPAWN = 560;
/** Lockout of one leg after it kicks at nothing; the other leg stays free. */
export const WHIFF_LOCK = 0.12;
/** Minimum gap between two connected kicks of the same leg. */
export const KICK_LOCK = 0.07;
/** A tap on a leg that is still locked waits this long for it. */
export const BUFFER = 0.14;
/** Seconds of mercy after a hit lands on the pony. */
export const INVULN = 1.2;
/** A line drive bowls through attackers this far behind its victim. */
export const DRIVE_SPAN = 300;
/** Speed of a line-driven body. */
export const DRIVE_SPEED = 1500;
/** Radius of a kicked bomb. */
export const BLAST = 170;
/** Seconds a rampage lasts once the rage gauge fills. */
export const RAMPAGE_TIME = 8;
/** After seven stops the regular packs fill both lanes by themselves. */
export const RUSH_STOPS = 7;
/** Disco Fever extends the base duration before Honey adds time. */
export const DISCO_FACTOR = 1.5;
/** Seconds Honey can add to one Rampage. */
export const GLAZE_CAP = 4;
/**
 * A sim time that never comes. It is finite, so state stays plain JSON, and
 * s.time + NEVER rounds back to NEVER, so it stays later than any sim time.
 */
export const NEVER = Number.MAX_VALUE;
/** Hearts a fresh pony starts with. */
export const HEARTS = 3;
/** Beat length used when no soundtrack supplies one (144 BPM). */
export const DEFAULT_BEAT = 60 / 144;

/** Adding a duration can put the same tick a few billionths of a second apart on different clocks. */
export function beforeDeadline(now: number, deadline: number) {
  return deadline - now > 1e-8;
}

/** Keep equal-depth ties in cast order, with a transitive key even for multi-target moves. @hot */
export function depthOrder(a: number, b: number) {
  return Math.round(a * 1e6) - Math.round(b * 1e6);
}
