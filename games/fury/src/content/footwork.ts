import type { FootCode, FOOT_STARTS } from '../sim/types/footwork';

/** Each family introduces five different payoffs. */
export const FOOTWORK_FAMILIES: Readonly<
  Record<(typeof FOOT_STARTS)[number], string>
> = {
  LLRR: 'Court of Hooves',
  LRRL: 'Farm to table',
  LLRLR: 'Private practice',
  LRLRL: 'Sunday service',
  LLRRX: 'Circus casualties',
  LRLLX: 'Porcelain thunder',
  LLXLL: 'Tomorrow got fired',
  LLXRR: 'Straight to VHS',
  LRXLL: 'Dinner in hell',
  LRXRR: 'End of everything',
};

/** A heckle before the player earns the full performance. */
export const FOOTWORK_BILL: Readonly<
  Record<FootCode, { name: string; payoff: string }>
> = {
  'LLRR.LL': {
    name: 'Contempt of Hoof',
    payoff: 'Serve the summons. Nail it to the defendant.',
  },
  'LLRR.RR': {
    name: 'Bench Press',
    payoff: 'The judge throws the book. Then the entire bench.',
  },
  'LLRR.LLR': {
    name: 'Boot of Justice',
    payoff: 'The tread comes up with extra kidneys.',
  },
  'LLRR.LRL': {
    name: 'Hung Jury',
    payoff: 'Six angry wigs. One extremely elastic gallows.',
  },
  'LLRR.RX': {
    name: 'Plea Baguette',
    payoff: 'A French loaf turns the accused into a footlong.',
  },
  'LRRL.LL': {
    name: 'Meat Cute',
    payoff: 'Two strangers meet inside a sausage skin.',
  },
  'LRRL.RR': {
    name: 'Eggsecution',
    payoff: 'Two cracked eggs. One court-appointed frying pan.',
  },
  'LRRL.LLR': {
    name: 'Fondue Process',
    payoff: 'A fondue fork dips the jury in boiling cheese.',
  },
  'LRRL.LRL': {
    name: 'Holy Guacamolar',
    payoff: 'A giant avocado spits its pit through a dentist.',
  },
  'LRRL.RX': {
    name: 'Duck à L’Orange',
    payoff: 'The duck squeezes back. Somebody gets juiced.',
  },
  'LLRLR.LL': {
    name: 'Root Canal',
    payoff: 'Rip out a tooth. The entire skeleton follows.',
  },
  'LLRLR.RR': {
    name: 'Spare Parts',
    payoff: 'A kidney auction gets out of hand. And kidneys.',
  },
  'LLRLR.LLR': {
    name: 'Cattle Scan',
    payoff: 'The X-ray finds a smaller, angrier cow inside.',
  },
  'LLRLR.LRL': {
    name: 'Bedpan Alley',
    payoff: 'A full bedpan takes gold in ten-pin bowling.',
  },
  'LLRLR.RX': {
    name: 'Open Heart Rodeo',
    payoff: 'The surgeon rides a beating heart into the stands.',
  },
  'LRLRL.LL': {
    name: 'Organ Donor',
    payoff: 'A church organ fires actual organs.',
  },
  'LRLRL.RR': {
    name: 'Choir Practice',
    payoff: 'Hit the high note. Blow out a row of dentures.',
  },
  'LRLRL.LLR': {
    name: 'Baptism by Brick',
    payoff: 'The font takes a run-up. The flock gets dunked.',
  },
  'LRLRL.LRL': {
    name: 'Exorcise Bike',
    payoff: 'A possessed exercise bike pedals a demon out.',
  },
  'LRLRL.RX': {
    name: 'Last Supper Club',
    payoff: 'The tablecloth trick leaves nothing but trousers.',
  },
  'LLRRX.LL': {
    name: 'Sealed With A Kick',
    payoff: 'A circus seal balances three screaming heads.',
  },
  'LLRRX.RR': {
    name: 'Blood Balloon',
    payoff: 'A clown twists a colon into a little dog.',
  },
  'LLRRX.LLR': {
    name: 'Big Topless',
    payoff: 'A circus tent comes off like a giant wax strip.',
  },
  'LLRRX.LRL': {
    name: 'Knife Insurance',
    payoff: 'A wheel of knives spins. The assistant throws back.',
  },
  'LLRRX.RX': {
    name: 'Human Cannonbill',
    payoff: 'The cannon fires its owner. His toupee parachutes.',
  },
  'LRLLX.LL': {
    name: 'Plunger Games',
    payoff: 'One good yank turns a sheep inside out.',
  },
  'LRLLX.RR': {
    name: 'Bog Standard',
    payoff: 'The toilet lid snaps like a crocodile.',
  },
  'LRLLX.LLR': {
    name: 'Bidet of Reckoning',
    payoff: 'A water jet pressure-washes a mob into skeletons.',
  },
  'LRLLX.LRL': {
    name: 'Stool Pigeon',
    payoff: 'A bird drops a porcelain throne from orbit.',
  },
  'LRLLX.RX': {
    name: 'Septic Tank',
    payoff: 'A tank made of toilets fires a three-ton turd.',
  },
  'LLXLL.LL': {
    name: 'Job Vacancy',
    payoff: 'A robot hands out pink slips with a buzzsaw.',
  },
  'LLXLL.RR': {
    name: 'Terms and Conditions',
    payoff: 'An endless receipt mummifies the herd.',
  },
  'LLXLL.LLR': {
    name: 'Cloud Storage',
    payoff: 'A data centre lands. Then the cloud lands on it.',
  },
  'LLXLL.LRL': {
    name: 'Motherboard',
    payoff: 'A furious mum clubs a server rack with a sandal.',
  },
  'LLXLL.RX': {
    name: 'Captcha Beef',
    payoff: 'Select all squares containing bits of cow.',
  },
  'LLXRR.LL': {
    name: 'Stunt Double',
    payoff: 'The dummy sues. Buttercup uses the lawyer instead.',
  },
  'LLXRR.RR': {
    name: 'Exploding Barrels',
    payoff: 'One barrel blows up the guy selling the barrels.',
  },
  'LLXRR.LLR': {
    name: 'Director’s Cut',
    payoff: 'A giant clapperboard snaps the extras in half.',
  },
  'LLXRR.LRL': {
    name: 'Final Girl',
    payoff: 'The last sheep grabs the chainsaw by the blade.',
  },
  'LLXRR.RX': {
    name: 'Belt Fed Bastard',
    payoff: 'A mullet, a machine gun and a very short leash.',
  },
  'LRXLL.LL': {
    name: 'Devilled Eggs',
    payoff: 'Horned eggs crack open and pitchfork breakfast.',
  },
  'LRXLL.RR': {
    name: 'Hot Seat',
    payoff: 'A chilli-powered chair ejects the wrong end first.',
  },
  'LRXLL.LLR': {
    name: 'Rotisserie Club',
    payoff: 'The chef turns the spit. The spit turns the chef.',
  },
  'LRXLL.LRL': {
    name: 'Buffet From Hell',
    payoff: 'A buffet opens its jaws and eats the queue.',
  },
  'LRXLL.RX': {
    name: 'Last Barbecue',
    payoff: 'Everyone burns to coal. One roast goes to heaven.',
  },
  'LRXRR.LL': {
    name: 'Planet of the Aches',
    payoff: 'Two tiny moons play conkers with a skull.',
  },
  'LRXRR.RR': {
    name: 'Black Hole In One',
    payoff: 'A golfer putts a screaming crowd into oblivion.',
  },
  'LRXRR.LLR': {
    name: 'Dino Denial',
    payoff: 'A dinosaur bats the asteroid back with its arse.',
  },
  'LRXRR.LRL': {
    name: 'Big Bang Theory',
    payoff: 'A giant egg hatches. A much bigger beak pecks in.',
  },
  'LRXRR.RX': {
    name: 'Factory Reset',
    payoff: 'Unzip reality. Shake out the guts. Zip it shut.',
  },
};
