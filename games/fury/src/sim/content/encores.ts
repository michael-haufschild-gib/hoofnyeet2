/** The acting puppets and their live ammunition share a six-cell atlas. */
export const ENCORE_SHEETS = {
  'acts/organ-cart': 288,
  'acts/floss': 288,
  'acts/concession': 288,
  'acts/frostbite': 288,
  'acts/blender': 288,
  'acts/toaster': 288,
  'acts/shitbeard': 288,
  'acts/maitre': 288,
  'acts/widow': 288,
  'acts/dove': 288,
  'acts/rites': 288,
  'acts/blue': 288,
  'acts/rent': 288,
  'acts/sugar': 288,
  'acts/claw': 288,
  'acts/postmaster': 288,
  'acts/ray': 288,
  'acts/exorcyst': 288,
  'acts/cod': 288,
  'acts/chef': 288,
  'acts/granny': 288,
  'acts/forceps': 288,
  'acts/sphincter': 288,
  'acts/brenda': 288,
} as const;

const RED = 0xc81e2e;
const PINK = 0xff7ab8;
const SKY = 0x9fe8ff;
const BRASS = 0xf2b632;
const YOLK = 0xffc928;
const BROWN = 0x9a531e;
const INK = 0x3a2a5c;

type Sheet = keyof typeof ENCORE_SHEETS;

function lead(
  sheet: Sheet,
  name: string,
  gait: 'walk' | 'hop' | 'fly' | 'drive' | 'float',
  blood = RED,
) {
  const h = sheet === 'acts/blue' ? 420 : 300;
  return { art: { sheet, cell: 0 }, name, face: -1, gait, h, blood } as const;
}

/** Portraits for the new headliners. The cart, blender, concession and toaster have standalone art. */
export const ENCORE_CAST = {
  floss: lead('acts/floss', 'Father Floss', 'walk'),
  frostbite: lead('acts/frostbite', 'Doctor Frostbite', 'drive', SKY),
  shitbeard: lead('acts/shitbeard', 'Commodore Shitbeard', 'drive', BROWN),
  maitre: lead('acts/maitre', 'The Maître Dead', 'drive', SKY),
  widow: lead('acts/widow', 'The Merry Widow', 'walk', INK),
  dove: lead('acts/dove', 'Dame Mourning Dove', 'fly'),
  rites: lead('acts/rites', 'The Last Rites Worm', 'hop', PINK),
  blueSun: lead('acts/blue', 'The Blue Bastard', 'float', SKY),
  rent: lead('acts/rent', 'The Rent Cock', 'walk'),
  sugar: lead('acts/sugar', 'The Sugar Baron', 'hop', PINK),
  claw: lead('acts/claw', 'The Clawful Truth', 'fly', BRASS),
  postmaster: lead('acts/postmaster', 'The Postmaster', 'walk'),
  ray: lead('acts/ray', 'Ray de Plume', 'hop', YOLK),
  exorcyst: lead('acts/exorcyst', 'The Exorcyst', 'float', SKY),
  codfish: lead('acts/cod', 'The Hand of Cod', 'hop', SKY),
  chef: lead('acts/chef', 'Chef Cannibalegg', 'walk', YOLK),
  granny: lead('acts/granny', 'Granny Raptor', 'walk'),
  forceps: lead('acts/forceps', 'Madame Forceps', 'fly'),
  sphincter: lead('acts/sphincter', 'The Sphincter', 'walk', PINK),
  brenda: lead('acts/brenda', 'Brenda & Son', 'walk', YOLK),
} as const;

function round(
  sheet: Sheet,
  name: string,
  h: number,
  blood: number,
  face: -1 | 0 | 1 = -1,
) {
  const cell = sheet === 'acts/blue' ? 4 : 5;
  return { art: { sheet, cell }, name, face, gait: 'roll', h, blood } as const;
}

/** Props sized to match the hand at release. The obituary names the round that actually landed. */
export const ENCORE_ROUNDS = {
  beatingHeart: round(
    'acts/organ-cart',
    'a heart with one beat left',
    90,
    RED,
    0,
  ),
  saintMolar: round('acts/floss', 'a holy molar', 86, RED),
  cornEye: round('acts/concession', 'a buttered eyeball', 93, RED),
  toeTeeth: round('acts/frostbite', 'a set of toe teeth', 94, SKY),
  yolkEye: round('acts/blender', 'a scrambled eye', 104, YOLK),
  burntSoul: round('acts/toaster', 'a twice-toasted soul', 92, SKY),
  chainPlug: round('acts/shitbeard', 'a loaded plug', 96, BROWN),
  spareArm: round('acts/maitre', 'the chef’s right arm', 104, RED),
  hotFossil: round('acts/widow', 'a flame-grilled fossil', 104, BROWN),
  glassTear: round('acts/dove', 'a glass tear', 90, SKY),
  waxSeal: round('acts/rites', 'a wax seal', 86, RED),
  veiledEgg: round('acts/blue', 'a screaming blue egg', 88, SKY, 0),
  padlockEgg: round('acts/rent', 'an egg under lock and key', 88, YOLK),
  boiledOrb: round('acts/sugar', 'a gobstopper', 85, PINK),
  clawPod: round('acts/claw', 'a booby prize', 82, BRASS),
  stampEgg: round('acts/postmaster', 'a first-class egg', 94, YOLK),
  lavaYolk: round('acts/ray', 'a molten yolk', 92, YOLK),
  cursedEgg: round('acts/exorcyst', 'a poached soul', 97, SKY),
  codSoap: round('acts/cod', 'a bar of holy soap', 84, SKY),
  friedSibling: round('acts/chef', 'a fried sibling', 88, YOLK, 1),
  grannyTeeth: round('acts/granny', 'Granny’s snap-on smile', 92, RED),
  brassBell: round('acts/forceps', 'a brass bell', 90, BRASS),
  marbleEgg: round('acts/sphincter', 'a polished arse marble', 100, PINK),
  dawnEgg: round('acts/brenda', 'Brenda’s last nerve', 102, YOLK),
} as const;
