/** Late-tour replacements for occupied marching slots. */
export type LocalKind = 'bearer' | 'tandem' | 'spring' | 'bellows';

/** A physical interaction with a resident or the machinery on its stage. */
export type StageAction =
  | 'carry'
  | 'yank'
  | 'spring'
  | 'pop'
  | 'shove'
  | 'press'
  | 'lift'
  | 'gust';

/** The brief wake after a real squeeze or hoof. Only one gust per lane can be active. */
export interface StageWind {
  source: number;
  action: 'shove' | 'gust';
  from: number;
  untilTick: number;
}
