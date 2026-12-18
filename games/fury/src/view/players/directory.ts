import type { ActorId } from '../../sim/content/roster';

/** Four neighboring cuts form one actor. Each row shares a page with its castmates. */
export const CAST_PAGES = [
  ['paddock', 'sheep', 'goose', 'flexPig'],
  ['wingnuts', 'eggatha', 'porkchop', 'fireGoose'],
  ['halves', 'hindMan', 'foreMan', 'palePig'],
  ['nuts', 'buck', 'wiener', 'panicWool'],
  ['parade', 'costume', 'fireWagon', 'groom'],
  ['hotseat', 'rooster', 'tnt', 'rescue'],
  ['coach', 'aceEgg', 'roastRunner', 'gasPig'],
  ['nightshift', 'stork', 'ghost', 'skeleton'],
  ['sprinkles', 'frosty', 'donut', 'toast'],
  ['pickle-jar', 'pickle', 'sourTrio', 'pudding'],
  ['lunch', 'butter', 'frankfurter', 'ketchupQueen'],
  ['breakfast', 'toaster', 'cranberry', 'omelette'],
  ['brunch', 'hotcakes', 'dentures', 'octoChef'],
  ['toothache', 'swissPirate', 'icingSteak', 'toothFairy'],
  ['big-top', 'pieClown', 'exposed', 'ballerina'],
  ['ringside', 'topHat', 'aquaPenguin', 'beachBall'],
  ['earful', 'banshee', 'auteur', 'sneezer'],
  ['brass', 'tuba', 'flaps', 'bumble'],
  ['ta-da', 'dachshund', 'magicRabbit', 'tomato'],
  ['peanuts', 'chickenTrio', 'clownShoe', 'crocMaster'],
  ['injunction', 'stamp', 'judgeEgg', 'officer'],
  ['scissors', 'tailor', 'alarmed', 'undertaker'],
  ['jammed', 'cabinet', 'copier', 'printer'],
  ['outpatient', 'tennisDoc', 'honcho', 'portraitist'],
  ['overhead', 'airliner', 'overEasy', 'hamper'],
  ['audit', 'eyeStack', 'partyPrinter', 'springSuit'],
  ['probe', 'slug', 'pilot', 'saturn'],
  ['mooncow', 'moonique', 'astroCow', 'milkBlob'],
  ['cheesus', 'wedge', 'cheddar', 'mutation'],
  ['tender', 'brainJar', 'beef', 'vacant'],
  ['abduction', 'bloomers', 'glitterBall', 'ufo'],
  ['orbit', 'cartonCow', 'skateCheese', 'tonguePlanet'],
  ['cortege', 'casket', 'cleanBones', 'bones'],
  ['disco', 'breaker', 'horns', 'bling'],
  ['sermon', 'organist', 'quack', 'heartPilot'],
  ['vows', 'pantaloons', 'bride', 'bouquet'],
  ['undertow', 'hauntedVac', 'deskBell', 'hellToaster'],
  ['boudoir', 'smooch', 'panicEgg', 'cake'],
  ['soak', 'siren', 'plunger', 'stopper'],
  ['suds', 'pearl', 'sudsy', 'soap'],
  ['lads', 'walrus', 'prawn', 'cardShark'],
  ['bathroom', 'whale', 'bathtub', 'pelican'],
  ['bathers', 'plungedPuffer', 'shrimpBath', 'cactusCrab'],
] as const satisfies readonly (readonly [string, ActorId, ActorId, ActorId])[];

type Page = (typeof CAST_PAGES)[number][0];

/** The same lookup drives packing checks, live wardrobe and the next stop's downloads. */
export const PARTS = new Map<ActorId, { page: Page; offset: number }>();
for (const [page, first, second, third] of CAST_PAGES) {
  PARTS.set(first, { page, offset: 0 });
  PARTS.set(second, { page, offset: 4 });
  PARTS.set(third, { page, offset: 8 });
}
