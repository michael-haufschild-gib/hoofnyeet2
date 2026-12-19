/** Keep the chair, nest, clockwork and other lower mechanisms above the fight. */
export const FINALE_FIT = {
  21: { x: 964, ridge: 0.486 },
  22: { x: 927, ridge: 0.598 },
  23: { x: 991, ridge: 0.636 },
  24: { x: 928, ridge: 0.582 },
  33: { x: 817, ridge: 0.628 },
  34: { x: 1091, ridge: 0.58 },
  35: { x: 962, ridge: 0.666 },
  36: { x: 933, ridge: 0.766 },
} as const;

/** The end of each return trip, resolved from the painting rather than the current round. */
export type FinaleLevel = keyof typeof FINALE_FIT;

/** MidwayPress uses these physical cuts and logical sizes to preserve 1536-wide source pivots. */
export const FINALE_PAGES = {
  21: [
    [['kettle lid', 304, 175, 340, 196]],
    [['embers', 294, 89, 341, 103]],
    [
      ['banger', 100, 100],
      ['skull', 78, 78],
      ['ribs', 58, 58],
      ['jaw', 56, 56],
    ],
    [
      ['panic', 62, 62],
      ['flame', 64, 64],
      ['cinder', 19, 19],
      ['bone', 45, 45],
    ],
  ],
  22: [
    [
      ['hen', 108, 108],
      ['soprano', 97, 97],
      ['plume', 90, 90],
    ],
    [
      ['claw', 48, 48],
      ['crown', 78, 78],
      ['link', 24, 24],
      ['cuff', 28, 28],
      ['ruff', 62, 62],
    ],
    [
      ['down', 30, 30],
      ['beak', 55, 55],
      ['royal spring', 69, 69],
    ],
  ],
  23: [
    [
      ['vault', 235, 145, 268, 165],
      ['wig', 90, 90],
      ['curl', 35, 35],
    ],
    [
      ['bow', 236, 153, 268, 174],
      ['summons', 65, 65],
      ['quill', 60, 60],
    ],
    [
      ['clerk', 60, 60],
      ['interior', 190, 36, 224, 43],
    ],
  ],
  24: [
    [
      ['cushion', 150, 44],
      ['chalice', 81, 107],
      ['brawler', 80, 80],
    ],
    [
      ['marshal', 79, 79],
      ['bell', 61, 61],
      ['fist', 83, 83],
      ['horn', 55, 55],
    ],
    [
      ['dust', 53, 53],
      ['spring', 54, 54],
      ['visor', 61, 61],
    ],
  ],
  33: [
    [
      ['crag', 190, 267, 244, 353],
      ['saurian', 144, 144],
      ['talon', 77, 77],
    ],
    [
      ['fossil', 186, 186],
      ['jawbone', 83, 51],
      ['bait', 66, 66],
    ],
    [
      ['twine', 14, 12],
      ['comb', 78, 63],
      ['plumage', 84, 84],
      ['yolk', 48, 48],
      ['boulder', 21, 21],
      ['cravat', 63, 63],
    ],
  ],
  34: [
    [
      ['pearl', 100, 124],
      ['fork', 155, 146],
      ['wig curl', 63, 63],
    ],
    [
      ['high note', 49, 49],
      ['gaze', 52, 52],
      ['mic', 68, 68],
      ['griddle', 134, 134],
    ],
    [
      ['albumen', 101, 101],
      ['soloist', 74, 74],
      ['gem', 34, 34],
      ['droplet', 22, 22],
      ['elbow', 18, 18],
    ],
  ],
  35: [
    [
      ['deliverer', 145, 174],
      ['worry', 61, 61],
      ['push', 46, 46],
      ['glove', 56, 56],
    ],
    [['rail', 272, 137, 320, 161]],
    [
      ['apricot', 42, 42],
      ['pistachio', 42, 42],
      ['rose', 42, 42],
      ['blockage', 49, 49],
      ['bomb', 50, 50],
      ['latrine', 56, 56],
    ],
    [
      ['key', 63, 63],
      ['axle', 56, 56],
      ['parcel', 54, 54],
    ],
  ],
  36: [
    [['basket', 368, 142, 450, 174]],
    [
      ['west hatch', 90, 126, 110, 154],
      ['east hatch', 90, 126, 110, 154],
      ['belfry', 174, 126, 220, 154],
    ],
    [
      ['goose', 97, 97],
      ['brood', 122, 122],
      ['fan', 104, 104],
    ],
    [
      ['cog', 66, 66],
      ['windup', 68, 68],
      ['alarm', 79, 79],
      ['coil', 66, 66],
      ['hatchling', 66, 66],
    ],
    [
      ['tail', 37, 37],
      ['alarm bell', 59, 59],
      ['fluff', 32, 32],
    ],
  ],
} as const;
