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

/** A toss or headliner entrance defined by its takeoff and landing. */
export interface ThrowArc {
  type: 'arc';
  at: number;
  from: number;
  /** Altitude of a toss intercepted before it landed. */
  fromY?: number;
  to: number;
  span: number;
  apex: number;
}
