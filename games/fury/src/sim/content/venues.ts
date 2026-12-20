import type { ActorId } from './roster';
import {
  districtOf,
  DISTRICTS,
  CIRCUIT,
  worldById,
  type District,
  type WorldId,
} from './worlds';
import type { LocalKind } from '../types/stage';

type Physics = 'press' | 'lift' | 'gust';

interface Resident {
  kind: LocalKind;
  actor: ActorId;
  /** Fellow marcher, loose cargo or prize, according to the act. */
  partner: ActorId | null;
}

/** A stop's scenery, local act and machinery. Return venues carry their own stamps. */
export interface Venue {
  id: WorldId;
  /** One-based painting number on the standard tour, even on a custom route. */
  level: number;
  title: string;
  resident: Resident | null;
  physics: Physics | null;
}

interface Bill {
  title: string;
  physics: Physics;
  resident: Resident;
}

const PARTNERS: Partial<Record<ActorId, ActorId>> = {};
const PRIZES: Partial<Record<ActorId, true>> = {};

function bill(
  title: string,
  physics: Physics,
  kind: LocalKind,
  actor: ActorId,
  partner: ActorId | null = null,
): Bill {
  if (partner) {
    PARTNERS[actor] = partner;
    if (kind === 'tandem') PARTNERS[partner] = actor;
    if (kind === 'spring') PRIZES[partner] = true;
  }
  return { title, physics, resident: { kind, actor, partner } };
}

/** The prop a resident drops, or the other end of a two-body tether. */
export function partnerOf(actor: ActorId) {
  return PARTNERS[actor] ?? null;
}

/** An already discharged spring is a small optional prize. */
export function isSprung(actor: ActorId) {
  return PRIZES[actor] === true;
}

const PROGRAMME: Record<District, readonly [Bill, Bill]> = {
  farm: [
    bill(worldById('hearse').name, 'press', 'bearer', 'pallboar', 'coffinLid'),
    bill('Brenda’s Brood', 'lift', 'spring', 'springChicken', 'bareEgg'),
  ],
  candy: [
    bill(worldById('chapel').name, 'press', 'tandem', 'goldMint', 'debtMint'),
    bill('Shellac Falls', 'press', 'bearer', 'yolkPorter', 'spareShell'),
  ],
  carnival: [
    bill(worldById('pier').name, 'lift', 'spring', 'graveMole', 'velvetHat'),
    bill('The Claw Arcade', 'press', 'tandem', 'stuffedHen', 'stuffedDuck'),
  ],
  office: [
    bill(worldById('morgue').name, 'gust', 'bellows', 'gloveYeti'),
    bill('Air Mail Canyon', 'gust', 'bearer', 'pigeonPost', 'eggParcel'),
  ],
  moon: [
    bill(worldById('nebula').name, 'lift', 'bearer', 'guardToast', 'eggTray'),
    bill('The Yolk Belt', 'lift', 'bellows', 'fever'),
  ],
  afterlife: [
    bill(worldById('flume').name, 'lift', 'spring', 'snorkelBones', 'duckRing'),
    bill('Secondhand Souls', 'lift', 'spring', 'poultrygeist', 'looseHalo'),
  ],
  reef: [
    bill(worldById('cistern').name, 'gust', 'bellows', 'ballcock'),
    bill('The Egg Wash', 'gust', 'bellows', 'enemaSponge'),
  ],
  feast: [
    bill(
      worldById('diner').name,
      'press',
      'tandem',
      'lastKetchup',
      'lastMustard',
    ),
    bill('Omelette Dome', 'press', 'bearer', 'syrupBandit', 'falsePancake'),
  ],
  jurassic: [
    bill(worldById('ashes').name, 'lift', 'bearer', 'ashBanger', 'grill'),
    bill('The First Chicken', 'gust', 'tandem', 'fossilLeg', 'grannyLeg'),
  ],
  opera: [
    bill(worldById('aviary').name, 'gust', 'bellows', 'tenor'),
    bill('Mothercluck Hall', 'lift', 'spring', 'midwife', 'looseWig'),
  ],
  gut: [
    bill(worldById('crypt').name, 'press', 'tandem', 'litTaper', 'meltedTaper'),
    bill('The Birth Canal', 'press', 'tandem', 'nursePin', 'babyPin'),
  ],
  clock: [
    bill(worldById('noon').name, 'lift', 'spring', 'wakeUp', 'looseBell'),
    bill('The Crack of Dawn', 'gust', 'bellows', 'goosePump'),
  ],
};

const SHIFTS: readonly Physics[] = ['press', 'gust', 'lift'];
const TOURS = Object.values(PROGRAMME);
const GUESTS = TOURS.flatMap(([wake, eggs]) => [wake.resident, eggs.resident]);

function calendar(id: District) {
  const shows = PROGRAMME[id];
  const i = TOURS.indexOf(shows);
  const first: Venue = {
    id,
    level: i + 1,
    title: worldById(id).name,
    resident: null,
    physics: null,
  };
  const wake: Venue = {
    id: DISTRICTS[id],
    level: i + 1 + TOURS.length,
    ...shows[0],
  };
  const eggs: Venue = { id, level: i + 1 + 2 * TOURS.length, ...shows[1] };
  // A five-slot stride visits all twenty-four acts before repeating.
  const overtime = GUESTS.map(
    (_, shift): Venue => ({
      ...(shift % 2 === 0 ? wake : eggs),
      resident: GUESTS[(2 * i + (shift + 1) * 5) % GUESTS.length] ?? null,
      physics: SHIFTS[(i + shift + 1) % SHIFTS.length] ?? 'press',
    }),
  );
  return { first, wake, eggs, overtime };
}

const CALENDAR = {
  farm: calendar('farm'),
  candy: calendar('candy'),
  carnival: calendar('carnival'),
  office: calendar('office'),
  moon: calendar('moon'),
  afterlife: calendar('afterlife'),
  reef: calendar('reef'),
  feast: calendar('feast'),
  jurassic: calendar('jurassic'),
  opera: calendar('opera'),
  gut: calendar('gut'),
  clock: calendar('clock'),
};

/** Resolve the stop by the route's actual realm and lap, including shorter routes in old replays. */
export function venueAt(route: readonly WorldId[], stop: number): Venue {
  const id = route[stop % route.length] ?? 'farm';
  const home = districtOf(id);
  const c = CALENDAR[home];
  // A short tour returns to the same district for its next performance.
  // A full route already names both performances, even when reversed.
  const cycle = route.length ? Math.floor(stop / route.length) : 0;
  const lap =
    (route.length > CIRCUIT ? cycle * 2 : cycle) + (id === home ? 0 : 1);
  if (lap <= 0) return c.first;
  if (lap === 1) return c.wake;
  if (lap === 2) return c.eggs;
  return c.overtime[(lap - 3) % c.overtime.length] ?? c.wake;
}
