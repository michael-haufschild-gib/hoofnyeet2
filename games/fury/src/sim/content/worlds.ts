/**
 * The twelve worlds a run tours, in the original course order: the first
 * circuit's six, then the second circuit's. Ids are save-stable; runs,
 * checkpoints and daily seeds store them.
 */
export type WorldId =
  | 'farm'
  | 'candy'
  | 'carnival'
  | 'office'
  | 'moon'
  | 'afterlife'
  | 'reef'
  | 'feast'
  | 'jurassic'
  | 'opera'
  | 'gut'
  | 'clock';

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
    art: '/art/cheese-moon.webp',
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
    art: '/arcade/feast.webp',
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
};

/** The world with this id. */
export function worldById(id: WorldId): WorldDef {
  return WORLDS[id];
}
