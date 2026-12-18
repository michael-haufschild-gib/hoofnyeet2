/** Late headliner pitches. Each has the same launch socket and ends on the booked beat. */
export type PitchShape =
  | 'roll'
  | 'ricochet'
  | 'sling'
  | 'pop'
  | 'plunge'
  | 'glide';

/** A live throw from a boss or a member of the supporting cast. */
export interface Lob {
  type: 'lob';
  span: number;
  apex: number;
  height?: number;
  skip?: boolean;
  flight?: PitchShape;
}
