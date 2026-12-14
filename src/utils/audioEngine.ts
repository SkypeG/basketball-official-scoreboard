import { getCustomSound } from './soundStorage';
import type {
  BuiltinSoundName,
  StoredBuiltinSound,
  StoredCustomSound,
} from './soundStorage';

export type SoundName = BuiltinSoundName;

const FALLBACK_SOUND_URLS: Partial<Record<SoundName, string>> = {
  gameHorn: '/sounds/Official NBA Horn SFX - Rambie.mp3',
  shotClockBuzzer:
    '/sounds/SHOT CLOCK SOUND EFFECT HD 🏀 (NO COPYRIGHT) - SOUND EFFECTS HD.mp3',
  organCharge: '/sounds/Charge SFX.mp3',
  defenseBeat: '/sounds/Defense.mp3',
  score: '/sounds/Score.mp3',
};

export const SOUND_NAMES: SoundName[] = [
  'gameHorn',
  'shotClockBuzzer',
  'organCharge',
  'defenseBeat',
  'refereeWhistle',
  'crowdCheer',
  'score',
];

type Voice = {
  gain: GainNode;
  sources: Set<AudioScheduledSourceNode>;
};

const MASTER_VOLUME = 0.55;
const NOISE_SECONDS = 3;

type ToneOptions = {
  type?: OscillatorType;
  freq: number;
  freqEnd?: number;
  start: number;
  duration: number;
  gain?: number;
  attack?: number;
  release?: number;
  detune?: number;
  destination: AudioNode;
  voice: Voice;
};

type NoiseOptions = {
  start: number;
  duration: number;
  gain?: number;
  attack?: number;
  release?: number;
  filterType?: BiquadFilterType;
  freq?: number;
  freqEnd?: number;
  q?: number;
  destination: AudioNode;
  voice: Voice;
};

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private voices = new Set<Voice>();
  private customBuffers = new Map<string, AudioBuffer>();
  private customPending = new Map<string, Promise<AudioBuffer>>();
  private builtinBuffers = new Map<SoundName, AudioBuffer>();
  private builtinGeneration = new Map<SoundName, number>();
  private fallbackBuffers = new Map<SoundName, AudioBuffer>();
  private fallbackPending = new Map<SoundName, Promise<AudioBuffer>>();

  unlock(): void {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  get isUnlocked(): boolean {
    return this.ctx?.state === 'running';
  }

  async preloadFallback(name: SoundName): Promise<void> {
    const url = FALLBACK_SOUND_URLS[name];
    if (!url || this.fallbackBuffers.has(name)) return;

    const pending = this.fallbackPending.get(name);
    if (pending) {
      await pending;
      return;
    }

    const load = (async () => {
      const ctx = this.ensureContext();
      const resp = await fetch(url);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.arrayBuffer();
      return ctx.decodeAudioData(data);
    })();

    this.fallbackPending.set(name, load);
    try {
      const buffer = await load;
      this.fallbackBuffers.set(name, buffer);
    } catch (err) {
      console.warn(`Gagal memuat default sound: ${name}`, err);
    } finally {
      this.fallbackPending.delete(name);
    }
  }

  async preloadAllFallbacks(): Promise<void> {
    const names = Object.keys(FALLBACK_SOUND_URLS) as SoundName[];
    await Promise.all(names.map((name) => this.preloadFallback(name)));
  }

  play(name: SoundName): void {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const out = this.master;
    if (!out) return;

    const customBuffer = this.builtinBuffers.get(name);
    if (customBuffer) {
      this.playBuffer(customBuffer, out);
      return;
    }

    const fallbackBuffer = this.fallbackBuffers.get(name);
    if (fallbackBuffer) {
      this.playBuffer(fallbackBuffer, out);
      return;
    }

    const voice: Voice = { gain: ctx.createGain(), sources: new Set() };
    voice.gain.gain.value = 1;
    voice.gain.connect(out);
    this.voices.add(voice);

    switch (name) {
      case 'gameHorn':
        this.gameHorn(voice, voice.gain);
        break;
      case 'shotClockBuzzer':
        this.shotClockBuzzer(voice, voice.gain);
        break;
      case 'organCharge':
        this.organCharge(voice, voice.gain);
        break;
      case 'defenseBeat':
        this.defenseBeat(voice, voice.gain);
        break;
      case 'refereeWhistle':
        this.refereeWhistle(voice, voice.gain);
        break;
      case 'crowdCheer':
        this.crowdCheer(voice, voice.gain);
        break;
      case 'score':
        this.score(voice, voice.gain);
        break;
    }
  }

  playCustomSound(id: string): void {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const out = this.master;
    if (!out) return;

    const buffer = this.customBuffers.get(id);
    if (buffer) {
      this.playBuffer(buffer, out);
      return;
    }

    void this.loadAndPlayCustom(id);
  }

  async preloadCustomSound(sound: StoredCustomSound): Promise<void> {
    if (this.customBuffers.has(sound.id)) return;

    const pending = this.customPending.get(sound.id);
    if (pending) {
      await pending;
      return;
    }

    const decode = (async () => {
      const ctx = this.ensureContext();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      const data = await sound.blob.arrayBuffer();
      return ctx.decodeAudioData(data);
    })();

    this.customPending.set(sound.id, decode);
    try {
      const buffer = await decode;
      this.customBuffers.set(sound.id, buffer);
    } finally {
      this.customPending.delete(sound.id);
    }
  }

  forgetCustomSound(id: string): void {
    this.customBuffers.delete(id);
    this.customPending.delete(id);
  }

  async preloadBuiltinSound(sound: StoredBuiltinSound): Promise<void> {
    if (!sound.blob) {
      this.forgetBuiltinSound(sound.name);
      return;
    }
    if (this.builtinBuffers.has(sound.name)) return;

    const generation = (this.builtinGeneration.get(sound.name) ?? 0) + 1;
    this.builtinGeneration.set(sound.name, generation);

    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    try {
      const data = await sound.blob.arrayBuffer();
      const buffer = await ctx.decodeAudioData(data);

      if (this.builtinGeneration.get(sound.name) !== generation) return;
      this.builtinBuffers.set(sound.name, buffer);
    } catch (err) {
      console.warn('Gagal decode builtin sound, akan dicoba saat diputar:', err);
      this.forgetBuiltinSound(sound.name);
    }
  }

  forgetBuiltinSound(name: SoundName): void {
    this.builtinGeneration.set(
      name,
      (this.builtinGeneration.get(name) ?? 0) + 1,
    );
    this.builtinBuffers.delete(name);
  }

  private async loadAndPlayCustom(id: string): Promise<void> {
    try {
      const stored = await getCustomSound(id);
      if (!stored) return;
      await this.preloadCustomSound(stored);
      const buffer = this.customBuffers.get(id);
      const out = this.master;
      if (buffer && out) {
        this.playBuffer(buffer, out);
      }
    } catch (error) {
      console.warn('Gagal memuat suara kustom dari IndexedDB.', error);
    }
  }

  private playBuffer(buffer: AudioBuffer, out: AudioNode): void {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const voice: Voice = { gain: ctx.createGain(), sources: new Set() };
    voice.gain.gain.value = 1;
    voice.gain.connect(out);
    this.voices.add(voice);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(voice.gain);
    source.start();
    this.track(voice, source);
  }

  stopAll(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;

    this.voices.forEach((voice) => {
      const gain = voice.gain.gain;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(Math.max(gain.value, 0.0001), now);
      gain.exponentialRampToValueAtTime(0.0001, now + 0.04);

      voice.sources.forEach((source) => {
        try {
          source.stop(now + 0.05);
        } catch {
          /* already stopped */
        }
      });

      window.setTimeout(() => {
        voice.sources.forEach((source) => source.disconnect());
        voice.gain.disconnect();
        this.voices.delete(voice);
      }, 120);
    });
  }

  private ensureContext(): AudioContext {
    if (this.ctx) return this.ctx;

    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;

    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = MASTER_VOLUME;
    master.connect(ctx.destination);

    this.ctx = ctx;
    this.master = master;
    return ctx;
  }

  private track(voice: Voice, source: AudioScheduledSourceNode): void {
    voice.sources.add(source);
    source.addEventListener('ended', () => {
      voice.sources.delete(source);
      if (voice.sources.size === 0) {
        voice.gain.disconnect();
        this.voices.delete(voice);
      }
    });
  }

  private getNoiseBuffer(): AudioBuffer {
    const ctx = this.ensureContext();
    if (this.noiseBuffer) return this.noiseBuffer;

    const length = Math.max(1, Math.floor(ctx.sampleRate * NOISE_SECONDS));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private tone(options: ToneOptions): void {
    const ctx = this.ensureContext();
    const {
      type = 'sine',
      freq,
      freqEnd,
      start,
      duration,
      gain = 0.2,
      attack = 0.01,
      release = 0.08,
      detune = 0,
      destination,
      voice,
    } = options;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(freq, start);
    if (freqEnd && freqEnd > 0) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, start + duration);
    }

    const env = ctx.createGain();
    const holdUntil = Math.max(start + attack, start + duration - release);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gain, start + attack);
    env.gain.setValueAtTime(gain, holdUntil);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(env);
    env.connect(destination);
    osc.start(start);
    osc.stop(start + duration + 0.05);
    this.track(voice, osc);
  }

  private noise(options: NoiseOptions): void {
    const ctx = this.ensureContext();
    const {
      start,
      duration,
      gain = 0.2,
      attack = 0.01,
      release = 0.1,
      filterType = 'bandpass',
      freq = 1200,
      freqEnd,
      q = 1,
      destination,
      voice,
    } = options;

    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer();

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, start);
    if (freqEnd && freqEnd > 0) {
      filter.frequency.exponentialRampToValueAtTime(freqEnd, start + duration);
    }

    const env = ctx.createGain();
    const holdUntil = Math.max(start + attack, start + duration - release);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(gain, start + attack);
    env.gain.setValueAtTime(gain, holdUntil);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(destination);
    src.start(start);
    src.stop(start + duration + 0.05);
    this.track(voice, src);
  }

  private gameHorn(voice: Voice, out: AudioNode): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime + 0.01;
    const duration = 1.9;
    const chord = [110, 138.59, 164.81, 220];

    chord.forEach((freq, index) => {
      const level = index === chord.length - 1 ? 0.09 : 0.13;
      this.tone({
        type: 'sawtooth',
        freq,
        start: now,
        duration,
        gain: level,
        attack: 0.015,
        release: 0.5,
        detune: index % 2 === 0 ? -6 : 5,
        destination: out,
        voice,
      });
      this.tone({
        type: 'square',
        freq: freq / 2,
        start: now,
        duration,
        gain: level * 0.45,
        attack: 0.015,
        release: 0.55,
        destination: out,
        voice,
      });
    });

    this.noise({
      start: now,
      duration: 0.35,
      gain: 0.08,
      filterType: 'highpass',
      freq: 1800,
      q: 0.7,
      attack: 0.01,
      release: 0.2,
      destination: out,
      voice,
    });
  }

  private shotClockBuzzer(voice: Voice, out: AudioNode): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime + 0.01;
    const duration = 0.65;

    this.tone({
      type: 'square',
      freq: 988,
      start: now,
      duration,
      gain: 0.16,
      attack: 0.004,
      release: 0.09,
      destination: out,
      voice,
    });
    this.tone({
      type: 'square',
      freq: 1319,
      start: now,
      duration,
      gain: 0.1,
      attack: 0.004,
      release: 0.09,
      detune: 4,
      destination: out,
      voice,
    });
    this.tone({
      type: 'sawtooth',
      freq: 659,
      start: now,
      duration,
      gain: 0.08,
      attack: 0.004,
      release: 0.1,
      destination: out,
      voice,
    });

    this.noise({
      start: now,
      duration: 0.1,
      gain: 0.05,
      filterType: 'highpass',
      freq: 2500,
      q: 0.8,
      attack: 0.002,
      release: 0.06,
      destination: out,
      voice,
    });
  }

  private organCharge(voice: Voice, out: AudioNode): void {
    const ctx = this.ensureContext();
    const base = ctx.currentTime + 0.02;
    const step = 0.145;
    const notes = [392, 440, 493.88, 523.25, 587.33, 659.25];

    notes.forEach((freq, index) => {
      const start = base + index * step;
      this.tone({
        type: 'triangle',
        freq,
        start,
        duration: 0.13,
        gain: 0.16,
        attack: 0.008,
        release: 0.05,
        destination: out,
        voice,
      });
      this.tone({
        type: 'sine',
        freq: freq * 2,
        start,
        duration: 0.13,
        gain: 0.06,
        attack: 0.008,
        release: 0.05,
        destination: out,
        voice,
      });
    });

    const chordStart = base + notes.length * step;
    const chordDuration = 0.95;
    [659.25, 783.99, 987.77].forEach((freq, index) => {
      this.tone({
        type: 'triangle',
        freq,
        start: chordStart,
        duration: chordDuration,
        gain: index === 0 ? 0.16 : 0.1,
        attack: 0.02,
        release: 0.4,
        detune: index === 1 ? 6 : index === 2 ? -4 : 0,
        destination: out,
        voice,
      });
      this.tone({
        type: 'sine',
        freq: freq / 2,
        start: chordStart,
        duration: chordDuration,
        gain: 0.07,
        attack: 0.02,
        release: 0.4,
        destination: out,
        voice,
      });
    });
  }

  private defenseBeat(voice: Voice, out: AudioNode): void {
    const ctx = this.ensureContext();
    const base = ctx.currentTime + 0.02;
    const hits = 6;
    const interval = 0.29;

    for (let index = 0; index < hits; index += 1) {
      const start = base + index * interval;
      const accent = index % 2 === 0 ? 1 : 0.72;

      this.noise({
        start,
        duration: 0.16,
        gain: 0.22 * accent,
        filterType: 'bandpass',
        freq: 1500,
        freqEnd: 900,
        q: 1.1,
        attack: 0.004,
        release: 0.1,
        destination: out,
        voice,
      });

      this.tone({
        type: 'sine',
        freq: 120,
        freqEnd: 55,
        start,
        duration: 0.18,
        gain: 0.24 * accent,
        attack: 0.004,
        release: 0.12,
        destination: out,
        voice,
      });
    }
  }

  private refereeWhistle(voice: Voice, out: AudioNode): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime + 0.01;
    const duration = 1.05;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2650, now);

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(28, now);
    const vibrato = ctx.createGain();
    vibrato.gain.setValueAtTime(190, now);
    lfo.connect(vibrato);
    vibrato.connect(osc.frequency);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.16, now + 0.02);
    env.gain.setValueAtTime(0.16, now + duration - 0.18);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const shimmer = ctx.createOscillator();
    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(3320, now);
    const shimmerEnv = ctx.createGain();
    shimmerEnv.gain.setValueAtTime(0.05, now);
    shimmerEnv.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(env);
    shimmer.connect(shimmerEnv);
    env.connect(out);
    shimmerEnv.connect(out);

    osc.start(now);
    shimmer.start(now);
    lfo.start(now);
    osc.stop(now + duration + 0.05);
    shimmer.stop(now + duration + 0.05);
    lfo.stop(now + duration + 0.05);

    this.track(voice, osc);
    this.track(voice, shimmer);
    this.track(voice, lfo);

    this.noise({
      start: now,
      duration: 0.18,
      gain: 0.03,
      filterType: 'highpass',
      freq: 3000,
      q: 0.7,
      attack: 0.01,
      release: 0.12,
      destination: out,
      voice,
    });
  }

  private crowdCheer(voice: Voice, out: AudioNode): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime + 0.02;

    this.noise({
      start: now,
      duration: 2.8,
      gain: 0.26,
      filterType: 'bandpass',
      freq: 500,
      freqEnd: 1700,
      q: 0.6,
      attack: 0.45,
      release: 1.2,
      destination: out,
      voice,
    });
    this.noise({
      start: now + 0.15,
      duration: 2.4,
      gain: 0.13,
      filterType: 'highpass',
      freq: 1800,
      q: 0.8,
      attack: 0.5,
      release: 1.1,
      destination: out,
      voice,
    });
    this.noise({
      start: now + 0.3,
      duration: 1.8,
      gain: 0.1,
      filterType: 'bandpass',
      freq: 2800,
      freqEnd: 3600,
      q: 1.4,
      attack: 0.4,
      release: 0.9,
      destination: out,
      voice,
    });

    [261.63, 329.63, 392].forEach((freq, index) => {
      this.tone({
        type: 'sine',
        freq,
        start: now + 0.2 + index * 0.05,
        duration: 1.6,
        gain: 0.025,
        attack: 0.35,
        release: 0.8,
        destination: out,
        voice,
      });
    });
  }

  private score(voice: Voice, out: AudioNode): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime + 0.01;

    // Swish sound - a quick descending tone with a soft noise burst
    this.tone({
      type: 'sine',
      freq: 880,
      freqEnd: 440,
      start: now,
      duration: 0.25,
      gain: 0.18,
      attack: 0.005,
      release: 0.2,
      destination: out,
      voice,
    });
    this.tone({
      type: 'triangle',
      freq: 1320,
      freqEnd: 660,
      start: now + 0.02,
      duration: 0.2,
      gain: 0.1,
      attack: 0.005,
      release: 0.18,
      destination: out,
      voice,
    });

    // Soft net swish noise
    this.noise({
      start: now + 0.03,
      duration: 0.15,
      gain: 0.08,
      filterType: 'bandpass',
      freq: 2000,
      freqEnd: 1000,
      q: 1.5,
      attack: 0.01,
      release: 0.12,
      destination: out,
      voice,
    });

    // Light chime tail
    this.tone({
      type: 'sine',
      freq: 1760,
      start: now + 0.12,
      duration: 0.35,
      gain: 0.06,
      attack: 0.01,
      release: 0.3,
      destination: out,
      voice,
    });
  }
}

export const audioEngine = new AudioEngine();

export const SOUND_LABELS: Record<SoundName, string> = {
  gameHorn: 'Game Buzzer',
  shotClockBuzzer: 'Shot Clock',
  organCharge: 'Organ Charge',
  defenseBeat: 'Defense Beat',
  refereeWhistle: 'Referee Whistle',
  crowdCheer: 'Crowd Cheer',
  score: 'Score (+1 / +2 / +3)',
};
