/** The original twelve districts each have a second, independently stamped world. */
export const DISTRICTS = {
  farm: 'hearse',
  candy: 'chapel',
  carnival: 'pier',
  office: 'morgue',
  moon: 'nebula',
  afterlife: 'flume',
  reef: 'cistern',
  feast: 'diner',
  jurassic: 'ashes',
  opera: 'aviary',
  gut: 'crypt',
  clock: 'noon',
} as const;

/** A home circuit stop and its group of three venues. */
export type District = keyof typeof DISTRICTS;
/** Permanent passport key. The throne at the end of each circuit stays twelve stops apart. */
export type WorldId = District | (typeof DISTRICTS)[District];

/** Circuit span for a custom route or the main tour, including the original short tours. */
export function circuitLength(route: readonly WorldId[]) {
  return Math.max(1, Math.min(route.length, CIRCUIT));
}

/** The number of stops between visits from the Sun. */
export const CIRCUIT = Object.keys(DISTRICTS).length;

function isDistrict(key: PropertyKey): key is District {
  return Object.hasOwn(DISTRICTS, key);
}
const INDEX: Partial<Record<WorldId, District>> = {};
for (const home of Object.keys(DISTRICTS)) {
  if (isDistrict(home)) INDEX[DISTRICTS[home]] = home;
}

/** The first venue in the family that supplies this stop's signature acts. */
export function districtOf(id: WorldId): District {
  if (isDistrict(id)) return id;
  const home = INDEX[id];
  if (!home) throw new Error('Unknown venue ' + id);
  return home;
}

/** What Fury shows of a world. */
export interface WorldDef {
  /** The world's title. */
  name: string;
  /** The title of the world's boss. */
  boss: string;
  /** Local URL of the backdrop picture. */
  art: string;
  /** CSS colour of the ground below the track. */
  ground: string;
}

const WORLDS: Record<WorldId, WorldDef> = {
  farm: {
    name: 'Borrowed Farm',
    boss: 'Commissioner Combine',
    art: '/arcade/borrowed-farm-sky.webp',
    ground: '#73b447',
  },
  candy: {
    name: 'Candy Crematorium',
    boss: 'The Jawbreaker',
    art: '/art/candy-crematorium.webp',
    ground: '#bb72a2',
  },
  carnival: {
    name: 'Carnage Carnival',
    boss: 'The Pianomancer',
    art: '/arcade/midnight-organ.webp',
    ground: '#7360a0',
  },
  office: {
    name: 'Ministry of Horse Affairs',
    boss: 'Human Resources Goose',
    art: '/arcade/ministry-court.webp',
    ground: '#779b91',
  },
  moon: {
    name: 'Cheese Moon',
    boss: 'The Udder Mothership',
    art: '/arcade/scenery/moon-plate.webp',
    ground: '#c5a04f',
  },
  afterlife: {
    name: 'Afterlife Leisure Centre',
    boss: 'The Lifeguard of Death',
    art: '/art/afterlife-leisure.webp',
    ground: '#559ba8',
  },
  reef: {
    name: 'Royal Flush Reef',
    boss: 'King Bidet III',
    art: '/arcade/reef.webp',
    ground: '#138e99',
  },
  feast: {
    name: 'Last Supper Club',
    boss: 'The Last Turkey',
    art: '/arcade/scenery/feast-plate.webp',
    ground: '#9b433c',
  },
  jurassic: {
    name: 'Jurassic Pork',
    boss: 'Trufflosaurus Rex',
    art: '/arcade/jurassic.webp',
    ground: '#718040',
  },
  opera: {
    name: 'Mount Falsetto',
    boss: 'Madame Baa Brava',
    art: '/arcade/opera.webp',
    ground: '#612744',
  },
  gut: {
    name: 'Lower Intestina',
    boss: 'Pope Appendix I',
    art: '/arcade/gut.webp',
    ground: '#b74165',
  },
  clock: {
    name: 'Cuckoo Doomsday',
    boss: 'The Early Bird',
    art: '/arcade/clock.webp',
    ground: '#72639a',
  },
  hearse: {
    name: 'Black Ribbon Farm',
    boss: 'The Organ Cart',
    art: '/arcade/places/place-13.webp',
    ground: '#575066',
  },
  chapel: {
    name: 'The Icing Chapel',
    boss: 'Father Floss',
    art: '/arcade/places/place-14.webp',
    ground: '#cb5e7e',
  },
  pier: {
    name: 'Coffin Wheel',
    boss: 'The Concession',
    art: '/arcade/places/place-15.webp',
    ground: '#a04d36',
  },
  morgue: {
    name: 'Toe Tag Alps',
    boss: 'Doctor Frostbite',
    art: '/arcade/places/place-16.webp',
    ground: '#6496a8',
  },
  nebula: {
    name: 'Egg Cup Nebula',
    boss: 'The Lunar Blender',
    art: '/arcade/places/place-17.webp',
    ground: '#9076b3',
  },
  flume: {
    name: 'Dead Man’s Flume',
    boss: 'The Soul Toaster',
    art: '/arcade/places/place-18.webp',
    ground: '#719ec8',
  },
  cistern: {
    name: 'Burial at Cistern',
    boss: 'Commodore Shitbeard',
    art: '/arcade/places/place-19.webp',
    ground: '#b17b44',
  },
  diner: {
    name: 'Last Rites Diner',
    boss: 'The Maître Dead',
    art: '/arcade/places/place-20.webp',
    ground: '#bd3f49',
  },
  ashes: {
    name: 'Ash Wednesday',
    boss: 'The Merry Widow',
    art: '/arcade/places/place-21.webp',
    ground: '#c4512e',
  },
  aviary: {
    name: 'The Last Squawk',
    boss: 'Dame Mourning Dove',
    art: '/arcade/places/place-22.webp',
    ground: '#9d6bb2',
  },
  crypt: {
    name: 'The Family Crypt',
    boss: 'The Last Rites Worm',
    art: '/arcade/places/place-23.webp',
    ground: '#b67858',
  },
  noon: {
    name: 'High Noon Wake',
    boss: 'The Blue Bastard',
    art: '/arcade/places/place-24.webp',
    ground: '#486394',
  },
};

/** The world with this id. */
export function worldById(id: WorldId): WorldDef {
  return WORLDS[id];
}
