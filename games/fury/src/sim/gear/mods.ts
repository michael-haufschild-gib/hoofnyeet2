/** Numeric effect of the perks a run holds. */
export interface Mods {
  reach: number;
  sweet: number;
  pierce: number;
  driveSpan: number;
  damage: number;
  whiff: number;
  furyGain: number;
  furyTime: number;
  coins: number;
  score: number;
  blastEvery: number;
  pianoEvery: number;
  helmet: boolean;
  defib: boolean;
  beans: boolean;
  bees: boolean;
  rubber: boolean;
  blackhole: boolean;
  teeth: boolean;
  headStart: number;
  vipHeal: number;
  /** Explosions go off a second time. */
  echo: boolean;
  /** Share of its health a boss turns up with. */
  bossHp: number;
  /** A PERFECT kick lands on everyone in reach. */
  cleave: boolean;
  /** A fired super arms itself once more. */
  encore: boolean;
  /** Power meter a trick pays out. */
  trickFury: number;
  /** Perks offered after a boss. */
  choices: number;
  /** Seconds an early tap waits for its victim to walk into reach. */
  patience: number;
  /** Kicks short of PERFECT still count towards tricks. */
  sloppy: boolean;
  /** A hit taken shoves the whole queue back. */
  flush: boolean;
  /** Whatever touches the pony while it cannot be hurt dies. */
  ghost: boolean;
  /** Seconds a kill adds to a rampage. */
  glaze: number;
  /** A cleared wave shakes one hit off. */
  waveHeal: boolean;
  /** Coins an approved whiff claim pays. */
  whiffPay: number;
  /** Whatever hurts the pony explodes. */
  thorns: boolean;
  /** Multiplier on the time a hit takes to wear off. */
  mend: number;
  rageGain: number;
  /** A whiff keeps the combo. */
  wobble: boolean;
  /** Power meter a hit taken pays out. */
  painFury: number;
  /** Seconds of rampage every level opens with. */
  crash: number;
  /** The judges grade one letter up. */
  flatter: boolean;
}

/** Modifiers of a run that holds no perks. */
export function baseMods(): Mods {
  return {
    reach: 1,
    sweet: 1,
    pierce: 2,
    driveSpan: 1,
    damage: 1,
    whiff: 1,
    furyGain: 1,
    furyTime: 1,
    coins: 1,
    score: 1,
    blastEvery: 0,
    pianoEvery: 0,
    helmet: false,
    defib: false,
    beans: false,
    bees: false,
    rubber: false,
    blackhole: false,
    teeth: false,
    headStart: 0,
    vipHeal: 1,
    echo: false,
    bossHp: 1,
    cleave: false,
    encore: false,
    trickFury: 0,
    choices: 3,
    patience: 0,
    sloppy: false,
    flush: false,
    ghost: false,
    glaze: 0,
    waveHeal: false,
    whiffPay: 0,
    thorns: false,
    mend: 1,
    rageGain: 1,
    wobble: false,
    painFury: 0,
    crash: 0,
    flatter: false,
  };
}
