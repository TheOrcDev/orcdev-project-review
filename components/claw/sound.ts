/**
 * All sound is made here with Web Audio, so there are no files and no
 * licences. Cues follow the beats of the show.
 */
import type { SoundSet } from "./settings";
import type { Beat } from "./show";

interface Voice {
  gain: GainNode;
  source: AudioScheduledSourceNode;
}

interface Tone {
  at?: number;
  attack?: number;
  from: number;
  lowpass?: number;
  pan?: number;
  peak: number;
  seconds: number;
  to?: number;
  wave?: OscillatorType;
}

interface Hiss {
  at?: number;
  attack?: number;
  filter?: BiquadFilterType;
  from: number;
  pan?: number;
  peak: number;
  q?: number;
  seconds: number;
  to?: number;
}

interface Motor {
  gain: GainNode;
  high: OscillatorNode;
  low: OscillatorNode;
  lowpass: BiquadFilterNode;
}

interface Noise {
  hiss: Float32Array<ArrayBuffer>;
  rate: number;
  room: Float32Array<ArrayBuffer>[];
}

const SILENT = 0.0001;
const WIN_CHORD = [261.6, 329.6, 392, 523.3];
const WIN_BELLS = [523.3, 659.3, 784, 1046.5, 1318.5, 1568];
/** Start, length and strength of the two stabs and the held chord. */
const WIN_STABS = [
  [0, 0.13, 0.7],
  [0.15, 0.13, 0.8],
  [0.32, 1.7, 1],
];

const either = (index: number) => (index % 2 ? 1 : -1);

function makeNoise(rate: number): Noise {
  const hiss = new Float32Array(rate * 2).map(() => Math.random() * 2 - 1);
  // A short room, so nothing sounds like a bare oscillator.
  const room = [0, 1].map(() => {
    const length = Math.floor(rate * 1.3);
    return new Float32Array(length).map(
      (_, i) => (Math.random() * 2 - 1) * (1 - i / length) ** 3.2
    );
  });
  return { hiss, rate, room };
}

export class Sound {
  set: SoundSet = "punchy";

  #context: AudioContext | null = null;
  #lastKnock = 0;
  #level = 0;
  #motor: Motor | null = null;
  #noise: Noise | null = null;
  #hiss: AudioBuffer | null = null;
  #master: GainNode | null = null;
  #mix: GainNode | null = null;
  readonly #voices = new Set<Voice>();

  /** Slow enough to feel in a click, so it happens ahead of the first one. */
  prepare(rate = 48_000) {
    if (this.#noise?.rate !== rate) {
      this.#noise = makeNoise(rate);
    }
    return this.#noise;
  }

  /** Call inside a click or key press. Browsers stay silent until then. */
  unlock() {
    this.#context ??= this.#open();
    if (this.#context.state !== "running") {
      this.#context.resume().catch(() => undefined);
    }
  }

  /** 0 is silent, 1 is full. */
  setLevel(level: number) {
    this.#level = level;
    if (this.#context) {
      this.#master?.gain.setTargetAtTime(
        level,
        this.#context.currentTime,
        0.015
      );
    }
  }

  /** Nothing plays between picks, and the audio engine sleeps too. */
  rest() {
    if (this.#context?.state === "running") {
      this.#context.suspend().catch(() => undefined);
    }
  }

  close() {
    this.cut();
    this.#context?.close().catch(() => undefined);
    this.#context = null;
  }

  /** Everything that is ringing fades out in 60 ms. */
  cut() {
    if (!this.#context) {
      return;
    }
    const now = this.#context.currentTime;
    this.#motor = null;
    for (const { gain, source } of this.#voices) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, 0.018);
      source.stop(now + 0.12);
    }
  }

  // ---- cues ----------------------------------------------------------------

  hover() {
    if (this.#context?.state === "running") {
      this.#tone({ from: 880, peak: 0.025, seconds: 0.05, wave: "triangle" });
    }
  }

  buttonDown() {
    this.#tone({ from: 150, peak: 0.6, seconds: 0.16, to: 52 });
    this.#hissing({ from: 2100, peak: 0.4, q: 0.8, seconds: 0.03 });
    this.#hissing({ from: 320, peak: 0.35, q: 0.7, seconds: 0.07 });
  }

  buttonUp() {
    this.#hissing({ from: 3300, peak: 0.26, q: 0.9, seconds: 0.022 });
    this.#tone({
      from: 330,
      peak: 0.16,
      seconds: 0.06,
      to: 250,
      wave: "triangle",
    });
  }

  refuse() {
    this.#tone({ from: 120, peak: 0.22, seconds: 0.09, wave: "triangle" });
  }

  error() {
    const wave = "triangle";
    this.#tone({ from: 233, lowpass: 1100, peak: 0.24, seconds: 0.24, wave });
    this.#tone({
      at: 0.2,
      from: 174.6,
      lowpass: 1000,
      peak: 0.26,
      seconds: 0.42,
      wave,
    });
  }

  /** A knock from the pile itself, at most 22 a second. */
  knock(strength: number) {
    const now = this.#context?.currentTime ?? 0;
    if (now - this.#lastKnock < 0.045) {
      return;
    }
    this.#lastKnock = now;
    const force = Math.min(1, strength);
    this.#hissing({
      from: 900 + Math.random() * 1500,
      pan: Math.random() - 0.5,
      peak: 0.07 + 0.2 * force,
      q: 3.5,
      seconds: 0.045,
    });
    this.#tone({
      from: 330 + Math.random() * 260,
      peak: 0.03 + 0.09 * force,
      seconds: 0.06,
      wave: "triangle",
    });
  }

  /** The motor's pitch follows the claw's real speed. */
  motor(speed: number) {
    const isMoving = speed >= 0.02;
    if (!(this.#context && (this.#motor || isMoving))) {
      return;
    }
    this.#motor ??= this.#startMotor(this.#context);
    const { gain, high, low, lowpass } = this.#motor;
    const now = this.#context.currentTime;
    const pace = Math.min(1, speed / 4);
    low.frequency.setTargetAtTime(52 + 74 * pace, now, 0.05);
    high.frequency.setTargetAtTime(104.7 + 149 * pace, now, 0.05);
    lowpass.frequency.setTargetAtTime(380 + 1500 * pace, now, 0.06);
    gain.gain.setTargetAtTime(isMoving ? 0.014 + 0.036 * pace : 0, now, 0.05);
  }

  beat(beat: Beat, seconds: number) {
    const cues: Partial<Record<Beat, () => void>> = {
      arrive: () => this.#arrive(seconds),
      drop: () => this.#winch(seconds),
      grab: () => this.#grab(),
      lift: () => this.#tension(seconds),
      open: () => {
        this.#hissing({ from: 1900, peak: 0.45, q: 0.7, seconds: 0.05 });
        this.#tone({
          from: 420,
          peak: 0.24,
          seconds: 0.1,
          to: 980,
          wave: "triangle",
        });
      },
      release: () => this.#release(seconds),
      settle: () => {
        this.#clang(210, { peak: 0.2, seconds: 0.3 });
        this.#tone({
          at: Math.min(0.12, seconds * 0.5),
          from: 1320,
          peak: 0.08,
          seconds: 0.09,
        });
      },
      spotlight: () => this.#spotlight(seconds),
      wake: () => this.#wake(seconds),
    };
    cues[beat]?.();
  }

  win(isCalm: boolean) {
    this.#stopMotor();
    if (!isCalm) {
      this.#tone({ from: 88, peak: 0.95, seconds: 0.75, to: 36 });
      this.#hissing({
        filter: "highpass",
        from: 6800,
        peak: 0.12,
        q: 0.4,
        seconds: 0.95,
        to: 2200,
      });
      for (const [at, seconds, strength] of WIN_STABS) {
        this.#brass(at, seconds, strength);
      }
    }
    for (const [i, from] of WIN_BELLS.entries()) {
      this.#tone({
        at: (isCalm ? 0 : 0.34) + i * 0.07,
        from,
        pan: either(i) * 0.35,
        peak: isCalm ? 0.1 : 0.12,
        seconds: 1.1,
      });
    }
  }

  #brass(at: number, seconds: number, strength: number) {
    for (const [i, note] of WIN_CHORD.entries()) {
      for (const side of [-1, 1]) {
        this.#tone({
          at,
          attack: 0.02,
          from: note * (1 + side * 0.0035),
          lowpass: 2400,
          pan: side * 0.25 + (i - 1.5) * 0.1,
          peak: 0.1 * strength,
          seconds,
          wave: "sawtooth",
        });
      }
    }
  }

  #wake(seconds: number) {
    this.#tone({
      attack: 0.05,
      from: 70,
      lowpass: 900,
      peak: 0.22,
      seconds: seconds + 0.15,
      to: 280,
      wave: "sawtooth",
    });
    this.#clang(620, { at: seconds * 0.35, peak: 0.07, seconds: 0.18 });
    this.#clang(760, { at: seconds * 0.7, peak: 0.07, seconds: 0.18 });
  }

  #winch(seconds: number) {
    this.#tone({
      attack: 0.03,
      from: 520,
      lowpass: 1300,
      peak: 0.07,
      seconds,
      to: 105,
      wave: "sawtooth",
    });
    this.#hissing({
      attack: 0.05,
      from: 2600,
      peak: 0.08,
      q: 1.4,
      seconds,
      to: 420,
    });
  }

  #grab() {
    this.#tone({ from: 96, peak: 0.6, seconds: 0.28, to: 40 });
    for (const [i, at] of [0, 0.045, 0.085].entries()) {
      this.#clang(290 + i * 70, {
        at,
        pan: (i - 1) * 0.4,
        peak: 0.24,
        seconds: 0.42,
      });
    }
    this.#hissing({
      at: 0.1,
      from: 5200,
      peak: 0.13,
      q: 0.6,
      seconds: 0.24,
      to: 1500,
    });
  }

  /** A riser, a heartbeat that speeds up, and a cable that creaks. */
  #tension(seconds: number) {
    for (const from of [98, 98.9, 146.8]) {
      this.#tone({
        attack: seconds * 0.75,
        from,
        lowpass: 760,
        peak: 0.055,
        seconds: seconds + 0.1,
        to: from * 1.5,
        wave: "sawtooth",
      });
    }
    let gap = Math.min(0.5, seconds / 3);
    let at = 0.12;
    while (at < seconds - 0.08) {
      this.#tone({ at, from: 74, peak: 0.42, seconds: 0.15, to: 44 });
      at += gap;
      gap = Math.max(0.15, gap * 0.82);
    }
    const creaks = Math.max(1, Math.round(seconds * 1.4));
    for (let i = 0; i < creaks; i += 1) {
      const from = 420 + Math.random() * 260;
      this.#tone({
        at: seconds * ((i + 0.4) / creaks),
        from,
        lowpass: 1500,
        pan: either(i) * 0.3,
        peak: 0.035,
        seconds: 0.12,
        to: from * 1.22,
        wave: "sawtooth",
      });
    }
  }

  #release(seconds: number) {
    this.#stopMotor();
    this.#clang(480, { peak: 0.18, seconds: 0.22 });
    this.#tone({
      at: 0.05,
      from: 900,
      peak: 0.11,
      seconds: seconds * 0.6,
      to: 230,
    });
    for (const [i, moment] of [0.5, 0.62, 0.72, 0.8].entries()) {
      this.#hissing({
        at: seconds * moment,
        from: 700 - i * 90,
        peak: 0.26 - i * 0.03,
        q: 2,
        seconds: 0.07,
      });
    }
    this.#tone({
      at: seconds * 0.84,
      from: 120,
      peak: 0.55,
      seconds: 0.24,
      to: 46,
    });
  }

  #arrive(seconds: number) {
    this.#hissing({
      attack: seconds * 0.8,
      from: 380,
      peak: 0.2,
      q: 1.1,
      seconds,
      to: 3600,
    });
    this.#tone({
      attack: seconds * 0.7,
      from: 196,
      peak: 0.13,
      seconds,
      to: 784,
      wave: "triangle",
    });
  }

  #spotlight(seconds: number) {
    this.#tone({
      attack: seconds * 0.6,
      from: 294,
      peak: 0.12,
      seconds,
      wave: "triangle",
    });
    this.#tone({
      at: seconds * 0.3,
      attack: seconds * 0.4,
      from: 440,
      peak: 0.1,
      seconds: seconds * 0.7,
      wave: "triangle",
    });
  }

  // ---- building blocks -------------------------------------------------------

  #open(): AudioContext {
    const context = new AudioContext({ latencyHint: "interactive" });
    const noise = this.prepare(context.sampleRate);

    const mix = context.createGain();
    const glue = context.createDynamicsCompressor();
    glue.threshold.value = -16;
    glue.ratio.value = 5;
    glue.attack.value = 0.004;
    glue.release.value = 0.18;
    const drive = context.createGain();
    drive.gain.value = 1.75;
    // Nothing may leave above about -2 dB, or a stream encoder clips it.
    const limit = context.createDynamicsCompressor();
    limit.threshold.value = -7;
    limit.knee.value = 3;
    limit.ratio.value = 20;
    limit.attack.value = 0.001;
    limit.release.value = 0.09;
    const master = context.createGain();
    master.gain.value = this.#level;
    mix.connect(glue).connect(drive).connect(limit).connect(master);
    master.connect(context.destination);

    const echo = context.createBuffer(
      2,
      noise.room[0].length,
      context.sampleRate
    );
    for (const [channel, samples] of noise.room.entries()) {
      echo.copyToChannel(samples, channel);
    }
    const room = context.createConvolver();
    room.buffer = echo;
    const wet = context.createGain();
    wet.gain.value = 0.22;
    mix.connect(wet).connect(room).connect(glue);

    this.#hiss = context.createBuffer(1, noise.hiss.length, context.sampleRate);
    this.#hiss.copyToChannel(noise.hiss, 0);
    this.#master = master;
    this.#mix = mix;
    return context;
  }

  #envelope(peak: number, start: number, attack: number, seconds: number) {
    const gain = (this.#context as AudioContext).createGain();
    gain.gain.setValueAtTime(SILENT, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(SILENT, start + seconds);
    return gain;
  }

  #track(source: AudioScheduledSourceNode, gain: GainNode) {
    const voice = { gain, source };
    this.#voices.add(voice);
    source.onended = () => this.#voices.delete(voice);
  }

  #tone({ at = 0, from, lowpass, pan, seconds, to, ...rest }: Tone) {
    const context = this.#context;
    if (!(context && this.#mix)) {
      return;
    }
    const isSoft = this.set === "soft";
    const wasHarsh = isSoft && rest.wave === "sawtooth";
    const attack = rest.attack ?? 0.004;
    const start = context.currentTime + at;
    const gain = this.#envelope(
      isSoft ? rest.peak * 0.8 : rest.peak,
      start,
      isSoft ? Math.min(Math.max(attack, 0.012), seconds * 0.5) : attack,
      seconds
    );
    const source = context.createOscillator();
    source.type = wasHarsh ? "triangle" : (rest.wave ?? "sine");
    source.frequency.setValueAtTime(from, start);
    if (to) {
      source.frequency.exponentialRampToValueAtTime(to, start + seconds);
    }
    let last: AudioNode = source;
    if (lowpass || wasHarsh) {
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = (lowpass ?? 2000) * (wasHarsh ? 0.6 : 1);
      last = last.connect(filter);
    }
    if (pan) {
      last = last.connect(new StereoPannerNode(context, { pan }));
    }
    last.connect(gain).connect(this.#mix);
    source.start(start);
    source.stop(start + seconds + 0.05);
    this.#track(source, gain);
  }

  #hissing({
    at = 0,
    attack = 0.002,
    filter: type = "bandpass",
    pan = 0,
    q = 1,
    seconds,
    ...rest
  }: Hiss) {
    const context = this.#context;
    if (!(context && this.#mix)) {
      return;
    }
    const isSoft = this.set === "soft";
    const start = context.currentTime + at;
    const gain = this.#envelope(
      isSoft ? rest.peak * 0.5 : rest.peak,
      start,
      attack,
      seconds
    );
    const source = context.createBufferSource();
    source.buffer = this.#hiss;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(
      isSoft ? rest.from * 0.75 : rest.from,
      start
    );
    if (rest.to) {
      filter.frequency.exponentialRampToValueAtTime(rest.to, start + seconds);
    }
    source
      .connect(filter)
      .connect(new StereoPannerNode(context, { pan }))
      .connect(gain)
      .connect(this.#mix);
    source.start(start, Math.random());
    source.stop(start + seconds + 0.05);
    this.#track(source, gain);
  }

  /** Struck metal: a few partials that do not line up. */
  #clang(
    base: number,
    {
      at = 0,
      pan = 0,
      peak,
      seconds,
    }: { at?: number; pan?: number; peak: number; seconds: number }
  ) {
    for (const [i, partial] of [1, 2.32, 3.87, 5.43].entries()) {
      this.#tone({
        at,
        from: base * partial,
        pan,
        peak: peak / (1 + i * 1.3),
        seconds: seconds / (1 + i * 0.6),
        wave: i ? "sine" : "triangle",
      });
    }
    this.#hissing({
      at,
      from: base * 6,
      pan,
      peak: peak * 0.9,
      q: 0.7,
      seconds: 0.035,
    });
  }

  #startMotor(context: AudioContext): Motor {
    const isSoft = this.set === "soft";
    const gain = context.createGain();
    gain.gain.value = 0;
    const lowpass = context.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 700;
    lowpass.Q.value = 3;
    const low = context.createOscillator();
    low.type = isSoft ? "triangle" : "sawtooth";
    low.frequency.value = 58;
    const high = context.createOscillator();
    high.type = isSoft ? "sine" : "square";
    high.frequency.value = 116.6;
    const rumble = context.createBufferSource();
    rumble.buffer = this.#hiss;
    rumble.loop = true;

    low.connect(lowpass);
    high.connect(new GainNode(context, { gain: 0.35 })).connect(lowpass);
    rumble.connect(new GainNode(context, { gain: 0.12 })).connect(lowpass);
    lowpass.connect(gain).connect(this.#mix as GainNode);
    for (const source of [low, high, rumble]) {
      source.start();
      this.#track(source, gain);
    }
    return { gain, high, low, lowpass };
  }

  #stopMotor() {
    if (!(this.#motor && this.#context)) {
      return;
    }
    const { gain } = this.#motor;
    const now = this.#context.currentTime;
    this.#motor = null;
    gain.gain.setTargetAtTime(0, now, 0.04);
    for (const voice of this.#voices) {
      if (voice.gain === gain) {
        voice.source.stop(now + 0.4);
      }
    }
  }
}
