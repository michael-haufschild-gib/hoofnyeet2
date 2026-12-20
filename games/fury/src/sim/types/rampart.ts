/** A rolling rack of boss ammunition. Each surviving panel feeds one barrel. */
export type Rampart =
  | { stage: 'push'; strength: number }
  | { stage: 'open'; tick: number }
  | { stage: 'load'; shells: number; owner?: number };
