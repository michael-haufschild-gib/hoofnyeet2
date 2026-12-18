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
    props: [loose('grave'), loose('bonepile'), loose('ghost-portal-ring')],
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
};

/** Cast members a world needs loaded for its crowd and props. */
export function tracksideCast(id: RealmId): ActorId[] {
  const { crowd, props } = TRACKSIDE[id];
  return [...crowd, ...props].flatMap((entry) =>
    'actor' in entry ? [entry.actor] : [],
  );
}

/** Loose pictures any world's props may use. */
export function tracksideFiles(): string[] {
  const files = Object.values(TRACKSIDE).flatMap((side) =>
    side.props.flatMap((prop) => ('file' in prop ? [prop.file] : [])),
  );
  return [...new Set(files)];
}
