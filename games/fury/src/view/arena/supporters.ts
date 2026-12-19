import { districtOf } from '../../sim/content/worlds';
import type { RealmId } from '../../sim/content/realms';
import type { ActorId } from '../../sim/content/roster';

/** Fans on the shared sheet, in cell order. */
export const FANS = [
  'cowFan',
  'gummyFan',
  'sealFan',
  'clerkFan',
  'mouseFan',
  'guardFan',
] as const;

/** One fan on the shared sheet. */
export type FanId = (typeof FANS)[number];

/** A face in the crowd: a fan from the sheet or a member of the cast. */
export type Supporter = { fan: FanId } | { actor: ActorId };

/** A trackside decoration: a loose picture or a member of the cast. */
export type PropArt = { file: string } | { actor: ActorId };

/** Who watches a world from behind its fence and what litters its track. */
export interface Trackside {
  crowd: readonly Supporter[];
  props: readonly PropArt[];
}

const fan = (id: FanId): Supporter => ({ fan: id });
const cast = (actor: ActorId) => ({ actor });
const loose = (name: string): PropArt => ({
  file: '/art/sprites/' + name + '.webp',
});

/** The crowd and the clutter of every world. */
export const TRACKSIDE: Record<RealmId, Trackside> = {
  farm: {
    crowd: [fan('cowFan'), cast('goose'), cast('sheep')],
    props: [loose('hay'), loose('barrel'), loose('crate'), loose('cube')],
  },
  candy: {
    crowd: [fan('gummyFan'), cast('donut'), fan('cowFan')],
    props: [loose('pastry'), loose('party-cone'), loose('crate')],
  },
  carnival: {
    crowd: [fan('sealFan'), cast('goose'), fan('gummyFan')],
    props: [loose('drum'), loose('party-cone'), loose('barrel')],
  },
  office: {
    crowd: [fan('clerkFan'), cast('officeGoose'), cast('goose')],
    props: [cast('cabinet'), loose('crate'), cast('copier')],
  },
  moon: {
    crowd: [fan('mouseFan'), cast('ufo'), fan('cowFan')],
    props: [loose('cheese'), loose('astronaut-helmet'), loose('barrel')],
  },
  afterlife: {
    crowd: [fan('guardFan'), cast('ghost'), cast('skeleton')],
    props: [loose('grave'), loose('bonepile'), loose('swimring')],
  },
  reef: {
    crowd: [cast('siren'), fan('sealFan'), fan('guardFan')],
    props: [loose('swimring'), cast('pearl'), cast('plunger')],
  },
  feast: {
    crowd: [cast('gravy'), fan('gummyFan'), cast('donut')],
    props: [cast('cloche'), cast('pudding'), loose('cheese')],
  },
  jurassic: {
    crowd: [cast('hamlet'), fan('cowFan'), cast('sheep')],
    props: [cast('volcano'), cast('fossil'), loose('bonepile')],
  },
  opera: {
    crowd: [cast('vibrato'), fan('clerkFan'), cast('goose')],
    props: [cast('chandelier'), cast('bell'), loose('drum')],
  },
  gut: {
    crowd: [cast('friar'), fan('gummyFan'), cast('ghost')],
    props: [cast('germ'), cast('pill'), loose('bonepile')],
  },
  clock: {
    crowd: [cast('snooze'), fan('mouseFan'), cast('officeGoose')],
    props: [cast('nest'), cast('cog'), cast('alarm')],
  },
  hearse: {
    crowd: [fan('cowFan'), cast('sheep'), cast('skeleton')],
    props: [loose('grave'), loose('hay'), cast('casket')],
  },
  chapel: {
    crowd: [fan('gummyFan'), cast('donut'), cast('ballerina')],
    props: [loose('pastry'), cast('rose'), cast('cake')],
  },
  pier: {
    crowd: [fan('sealFan'), cast('aquaPenguin'), cast('pieClown')],
    props: [loose('drum'), loose('swimring'), cast('topHat')],
  },
  morgue: {
    crowd: [fan('clerkFan'), cast('stamp'), cast('screaming')],
    props: [cast('cabinet'), loose('crate'), loose('bonepile')],
  },
  nebula: {
    crowd: [fan('mouseFan'), cast('pilot'), cast('toast')],
    props: [loose('cheese'), loose('astronaut-helmet'), cast('breakfastPan')],
  },
  flume: {
    crowd: [fan('guardFan'), cast('skeleton'), cast('ghost')],
    props: [loose('swimring'), loose('bonepile'), cast('plunger')],
  },
  cistern: {
    crowd: [fan('sealFan'), cast('captain'), cast('siren')],
    props: [cast('plunger'), cast('soap'), loose('barrel')],
  },
  diner: {
    crowd: [fan('gummyFan'), cast('donut'), cast('bones')],
    props: [cast('gravy'), cast('toast'), cast('cloche')],
  },
  ashes: {
    crowd: [fan('cowFan'), cast('plucked'), cast('hamlet')],
    props: [loose('bonepile'), cast('truffle'), loose('barrel')],
  },
  aviary: {
    crowd: [fan('clerkFan'), cast('goose'), cast('vibrato')],
    props: [cast('rose'), cast('bell'), loose('drum')],
  },
  crypt: {
    crowd: [fan('guardFan'), cast('friar'), cast('skeleton')],
    props: [loose('grave'), loose('bonepile'), cast('kidney')],
  },
  noon: {
    crowd: [fan('mouseFan'), cast('alarm'), cast('snooze')],
    props: [cast('cog'), cast('alarm'), loose('grave')],
  },
};

/** Cast members a world needs loaded for its crowd and props. */
export function tracksideCast(id: RealmId): ActorId[] {
  const { crowd, props } = TRACKSIDE[id];
  return [...crowd, ...props].flatMap((entry) =>
    'actor' in entry ? [entry.actor] : [],
  );
}

/** Loose props for one stop, or the complete set for the art inventory. */
export function tracksideFiles(id?: RealmId): string[] {
  const venues = id ? [TRACKSIDE[id]] : Object.values(TRACKSIDE);
  const files = venues.flatMap((side) =>
    side.props.flatMap((prop) => ('file' in prop ? [prop.file] : [])),
  );
  return [...new Set(files)];
}

/** The spectators and the fences below them share this page. */
export const FAN_SHEET = '/arcade/fans.webp';
/** First tour expansion, with room for six more districts. */
export const TOUR_RAILS = '/arcade/tour-rails.webp';
/** Fences on the fans sheet, top to bottom, below the row of fans. */
const HOME_RAILS: readonly RealmId[] = [
  'farm',
  'candy',
  'carnival',
  'office',
  'moon',
  'afterlife',
];
/** Fences on the touring sheet, top to bottom. */
const TOUR_RAIL_ORDER: readonly RealmId[] = [
  'reef',
  'feast',
  'jurassic',
  'opera',
  'gut',
  'clock',
];

/** One two-pixel-gutter strip per district, shared by both legs of the tour. */
export function railStrip(id: RealmId) {
  const district = districtOf(id);
  const home = HOME_RAILS.indexOf(district);
  if (home >= 0) return { page: FAN_SHEET, y: 129 + home * 64 };
  const away = Math.max(0, TOUR_RAIL_ORDER.indexOf(district));
  return { page: TOUR_RAILS, y: 1 + away * 64 };
}
