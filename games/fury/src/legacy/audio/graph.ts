/** Start the native clock during the same input that granted audio access. */
export function createContext() {
  const platform: {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  } = globalThis;
  const Context = platform.AudioContext ?? platform.webkitAudioContext;
  return Context ? new Context() : null;
}

/** Release the native device even when the browser failed partway through setup. */
export function release(context: AudioContext | null) {
  if (context && context.state !== 'closed') void context.close();
}

/** Accept either WebKit's callback-only decode or the modern promise.
 * Both paths settle a single request from one native decode. */
export function decodeSample(context: AudioContext, data: ArrayBuffer) {
  return new Promise<AudioBuffer>((resolve, reject) => {
    const work = context.decodeAudioData(data, resolve, reject);
    void work?.then(resolve, reject);
  });
}

/** Music and effects can each be muted independently. The output is shared
 * by playback and recording, with no speaker connection during export. */
export function connectGraph(
  context: AudioContext,
  monitor: boolean,
  { music, effects }: { music: boolean; effects: boolean },
) {
  const master = context.createGain();
  master.gain.value = 0.8;
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -8;
  compressor.knee.value = 5;
  compressor.ratio.value = 20;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.12;
  const limiter = context.createWaveShaper();
  const curve = new Float32Array(4096);
  for (let i = 0; i < curve.length; i++)
    curve[i] = 0.87 * Math.tanh(((i / (curve.length - 1)) * 2 - 1) * 1.2);
  limiter.curve = curve;
  limiter.oversample = '2x';
  const output = context.createGain();
  master.connect(compressor);
  compressor.connect(limiter);
  limiter.connect(output);
  if (monitor) output.connect(context.destination);
  const musicGain = context.createGain();
  musicGain.gain.value = music ? 0.28 : 0;
  const duckGain = context.createGain();
  musicGain.connect(duckGain);
  duckGain.connect(master);
  const effectGain = context.createGain();
  effectGain.gain.value = effects ? 1 : 0;
  effectGain.connect(master);
  return { output, musicGain, duckGain, effectGain };
}

type Voice = { priority: number; gain: GainNode };

/** The effects playing now, each with the priority a newer one must beat. */
export type Voices = Map<AudioScheduledSourceNode, Voice>;

function finish(
  voices: Voices,
  source: AudioScheduledSourceNode,
  stop: boolean,
) {
  source.onended = null;
  if (stop) source.stop();
  source.disconnect();
  voices.get(source)?.gain.disconnect();
  voices.delete(source);
}

/** Cut every effect tail before rewinding, exporting, or starting another run. */
export function stopVoices(voices: Voices) {
  for (const source of voices.keys()) finish(voices, source, true);
}

// An incoming voice can only replace one of strictly lower priority.
function reserve(voices: Voices, priority: number) {
  if (voices.size < 10) return true;
  let victim: AudioScheduledSourceNode | undefined;
  let lowest = priority;
  for (const [voice, meta] of voices) {
    if (meta.priority < lowest) {
      victim = voice;
      lowest = meta.priority;
    }
  }
  if (!victim) return false;
  finish(voices, victim, true);
  return true;
}

function start(
  voices: Voices,
  source: AudioScheduledSourceNode,
  gain: GainNode,
  bus: GainNode,
  priority: number,
) {
  source.connect(gain);
  gain.connect(bus);
  source.start();
  voices.set(source, { priority, gain });
  source.onended = () => finish(voices, source, false);
}

/** A cached clip, pitched and scaled for the event that triggered it. */
export function playBuffer(
  c: AudioContext,
  bus: GainNode,
  voices: Voices,
  buffer: AudioBuffer,
  priority: number,
  volume: number,
  rate: number,
) {
  if (!reserve(voices, priority)) return;
  const source = c.createBufferSource();
  const gain = c.createGain();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  gain.gain.value = volume * 0.65;
  start(voices, source, gain, bus, priority);
}
