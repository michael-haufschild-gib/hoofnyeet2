import type {
  MetronomeCommand,
  MetronomeEvent,
  MetronomeLane,
  MetronomeOptions,
  MetronomeSave,
  MetronomeScreen,
  MetronomeState,
  MetronomeUi,
} from '../../../testkit/src/index.ts';

/** The testkit's metronome as @kiln/host types a game: what host.start and Run are typed by. */
export interface Metronome {
  state: MetronomeState;
  action: MetronomeLane;
  event: MetronomeEvent;
  options: MetronomeOptions;
  save: MetronomeSave;
  ui: MetronomeUi;
  command: MetronomeCommand;
  screen: MetronomeScreen;
}
