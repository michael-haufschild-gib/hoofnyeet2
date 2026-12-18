/** The peanut gallery gets three short heckles before the headliner takes the mic. */
type Heckles = readonly [string, string, string];

const DEBT: readonly Heckles[] = [
  ['NICE FARM.', 'RENT DUE AT DAWN.', 'THEY TAKE YOUR ARSE.'],
  ['BITE DOWN.', 'OTHER END.', 'PERFECT MOULD.'],
  ['LOT 69.', 'ONE ARSE.', 'SOLD TO THE SUN.'],
  ['WAKE UP, PONY.', 'READ THE SMALL PRINT.', 'NO DAWN. NO DEBT.'],
  ['MOLTEN BRASS.', 'TWO CASTINGS.', 'ONE FOR EACH CHEEK.'],
  ['NO DIVING.', 'NO PULSE.', 'NO FUCKS GIVEN.'],
  ['THAT WAS A BELL.', 'IN MY BIDET.', 'STILL RINGING.'],
  ['LISTEN.', 'HIS NECK.', 'IT JUST WENT DING.'],
  ['TRUFFLE HUNT.', 'LEFT CHEEK FOUND.', 'DO NOT LICK IT.'],
  ['SHE FOUND THE RIGHT.', 'IN B FLAT.', 'SING, YOU BASTARD.'],
  ['BOTH BELLS IN.', 'BLESS THIS ARSE.', 'HERE COMES THE BIRD.'],
  ['ALARM SET.', 'NO SNOOZE.', 'KILL THE FUCKING SUN.'],
];

const WAKE: readonly Heckles[] = [
  ['OPEN CASKET.', 'RUNNY CENTRE.', 'MIND THE UPHOLSTERY.'],
  ['WEDDING CAKE?', 'NO. WAKE CAKE.', 'SORRY FOR YOUR FLOSS.'],
  ['ONE ADULT.', 'ONE STIFF.', 'HE CAN SIT ON MY LAP.'],
  ['TAG THE TOE.', 'HE HAD A TOE?', 'WHOSE FUCKING TOE?'],
  ['DO NOT SHAKE.', 'DO NOT STIR.', 'THAT WAS HIS URN.'],
  ['NO RUNNING.', 'HE JUST RAN.', 'WE LOST THE BODY.'],
  ['BURIAL AT SEA.', 'HE FLOATS.', 'GET THE BRUSH.'],
  ['TODAY’S SPECIAL.', 'YESTERDAY’S SUN.', 'HE WOULD WANT THIS.'],
  ['ASHES TO ASHES.', 'DUST TO DUST.', 'WIND’S CHANGED.'],
  ['ONE LAST SONG.', 'FOR OUR DEARLY', 'DEPARTED BREAKFAST.'],
  ['SIX FEET DOWN.', 'THREE KNOCKS.', 'SOMETHING PECKED.'],
  ['BIG BROTHER.', 'SAME YOLK.', 'WHO LAID THESE FUCKS?'],
];

const HATCH: readonly Heckles[] = [
  ['IT WAS BRENDA.', 'SHE LAID BOTH SUNS.', 'SHE OWNS YOUR FARM.'],
  ['WARM YOLK.', 'FRESH SHELL.', 'SAME LITTLE SHIT.'],
  ['TRY YOUR LUCK.', 'EVERY EGG WINS.', 'ANOTHER DAWN.'],
  ['POSTAGE DUE.', 'SIGNED WITH A CLAW.', 'SENT FROM MY HEN.'],
  ['HOLD STILL.', 'THAT HEAT LAMP', 'USED TO BE THE MOON.'],
  ['NEW SHELL.', 'USED SOUL.', 'IT REMEMBERS YOU.'],
  ['RINSE.', 'SPIN.', 'HIS CROWN SHRANK.'],
  ['HUNGRY CHICK.', 'SUNNY SIDE UP.', 'THAT WAS YOUR UNCLE.'],
  ['FIRST CHICKEN?', 'FIRST EGG?', 'ASK YOUR GRAN.'],
  ['DEEP BREATH.', 'PUSH, BRENDA.', 'NOT THAT FUCKING END.'],
  ['ONE LANE.', 'TEN PINS.', 'SOMEBODY BOIL WATER.'],
  ['ONE LAST EGG.', 'YOUR FARM.', 'YOUR ARSE.'],
];

const SHIFT: readonly Heckles[] = [
  ['NEW SUN.', 'SAME OLD ARSE.', 'YOU’RE LATE.'],
  ['CLOCK IN.', 'BEND OVER.', 'GOOD MORNING.'],
  ['LIGHT OF MY LIFE.', 'FACING AWAY.', 'STOP WINKING.'],
  ['NIGHT SHIFT.', 'SIT DOWN.', 'JOB DONE.'],
];

const CARDS = [DEBT, WAKE, HATCH];

/** A fresh exchange on every stop of the campaign, then the bum shift rotates. */
export function ringsideAt(stop: number): Heckles {
  const lap = Math.floor(stop / 12);
  const index = stop % 12;
  const trip = CARDS[lap];
  const lines = trip?.[index] ?? SHIFT[stop % SHIFT.length];
  if (!lines) throw new Error('No ringside seats for stop ' + stop);
  return lines;
}

/** Physical organ showers start at the Ministry and recur every seventh stop after dawn. */
export function gibletsAt(stop: number) {
  return stop === 3 || (stop >= 14 && (stop - 14) % 7 === 0);
}
