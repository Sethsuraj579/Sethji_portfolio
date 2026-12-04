export type AudioSourceKind = 'none' | 'track' | 'voice';

interface TrackPreset {
  bpm: number;
  chords: number[][];
  melody: number[];
  wave: OscillatorType;
  filterHz: number;
  hasPulse: boolean;
}

// MIDI note -> frequency (Hz)
function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const TRACK_PRESETS: TrackPreset[] = [
  // 0: DEEP FOCUS — Warm Rhodes lo-fi chords (Fmaj9 -> Em7 -> Dm9 -> Cmaj9)
  {
    bpm: 74,
    chords: [
      [53, 60, 64, 67, 72],
      [52, 59, 62, 67, 71],
      [50, 57, 60, 64, 69],
      [48, 55, 59, 64, 67],
    ],
    melody: [76, 79, 81, 79, 74, 76, 79, 72, 74, 76, 77, 76, 72, 74, 76, 79],
    wave: 'triangle',
    filterHz: 950,
    hasPulse: true,
  },
  // 1: SLOW BLOOM — Dreamy ambient bell & warm pad (Dmaj7 -> Bm7 -> Gmaj7 -> A6)
  {
    bpm: 66,
    chords: [
      [50, 57, 61, 66, 69],
      [47, 54, 57, 62, 66],
      [43, 50, 54, 59, 62],
      [45, 52, 57, 61, 66],
    ],
    melody: [78, 81, 85, 81, 74, 78, 81, 78, 71, 74, 78, 74, 73, 76, 81, 78],
    wave: 'sine',
    filterHz: 1200,
    hasPulse: false,
  },
  // 2: BUILD & SHIP — Chillwave coding groove (Am9 -> Fmaj7 -> Cmaj7 -> G6)
  {
    bpm: 88,
    chords: [
      [45, 52, 55, 59, 64],
      [41, 48, 52, 57, 60],
      [48, 55, 59, 64, 67],
      [43, 50, 55, 59, 64],
    ],
    melody: [79, 76, 72, 76, 81, 79, 76, 72, 79, 83, 84, 79, 76, 74, 72, 74],
    wave: 'triangle',
    filterHz: 1150,
    hasPulse: true,
  },
];

// Gentle intro motif for the voice-note bar
const VOICE_INTRO_PRESET: TrackPreset = {
  bpm: 70,
  chords: [
    [48, 55, 59, 64],
    [45, 52, 55, 60],
    [41, 48, 52, 57],
    [43, 50, 55, 59],
  ],
  melody: [72, 76, 79, 76, 72, 74, 76, 79, 77, 76, 74, 72, 74, 76, 79, 83],
  wave: 'sine',
  filterHz: 1100,
  hasPulse: false,
};

export class BentoAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private delayBus: DelayNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private schedulerTimer = 0;
  private nextStepTime = 0;
  private stepIndex = 0;
  private activeKind: AudioSourceKind = 'none';
  private activeTrackIdx = 0;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.42;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.01;
      compressor.release.value = 0.22;

      const dry = ctx.createGain();
      dry.gain.value = 0.85;

      // Subtle tape-style echo bus for studio depth
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.34;
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1400;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.28;
      const wetGain = ctx.createGain();
      wetGain.gain.value = 0.32;

      dry.connect(compressor);
      delay.connect(delayFilter);
      delayFilter.connect(feedback);
      feedback.connect(delay);
      delayFilter.connect(wetGain);
      wetGain.connect(compressor);

      compressor.connect(master);
      master.connect(ctx.destination);

      // Short noise buffer for soft brushed lo-fi hats
      const len = Math.floor(ctx.sampleRate * 0.08);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
      }

      this.ctx = ctx;
      this.masterGain = master;
      this.dryBus = dry;
      this.delayBus = delay;
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    return ctx.state === 'running';
  }

  isRunning(): boolean {
    return this.ctx?.state === 'running';
  }

  getActiveKind(): AudioSourceKind {
    return this.activeKind;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  async playTrack(trackIdx: number) {
    const normalized = ((trackIdx % TRACK_PRESETS.length) + TRACK_PRESETS.length) % TRACK_PRESETS.length;
    const ok = await this.unlock();
    if (!ok) return;
    if (this.activeKind === 'track' && this.activeTrackIdx === normalized && this.schedulerTimer !== 0) {
      return;
    }
    this.activeKind = 'track';
    this.activeTrackIdx = normalized;
    this.startScheduler();
  }

  async playVoiceNote() {
    const ok = await this.unlock();
    if (!ok) return;
    if (this.activeKind === 'voice' && this.schedulerTimer !== 0) {
      return;
    }
    this.activeKind = 'voice';
    this.startScheduler();
  }

  stop() {
    if (this.schedulerTimer) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = 0;
    }
    this.activeKind = 'none';
  }

  private startScheduler() {
    if (this.schedulerTimer) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = 0;
    }
    const ctx = this.ctx;
    if (!ctx) return;

    this.stepIndex = 0;
    this.nextStepTime = ctx.currentTime + 0.04;
    this.scheduleAhead();
    this.schedulerTimer = window.setInterval(() => this.scheduleAhead(), 100);
  }

  private scheduleAhead() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.activeKind === 'none') return;

    const preset =
      this.activeKind === 'voice' ? VOICE_INTRO_PRESET : TRACK_PRESETS[this.activeTrackIdx];
    const eighthSec = 60 / preset.bpm / 2;

    while (this.nextStepTime < ctx.currentTime + 0.28) {
      this.scheduleStep(preset, this.stepIndex, this.nextStepTime, eighthSec);
      this.nextStepTime += eighthSec;
      this.stepIndex = (this.stepIndex + 1) % 32;
    }
  }

  private scheduleStep(preset: TrackPreset, step: number, time: number, stepSec: number) {
    const chordIdx = Math.floor(step / 8) % preset.chords.length;
    const stepInBar = step % 8;

    // 1. Warm chord sustain at the start of each bar (and soft re-voicing on beat 3)
    if (stepInBar === 0) {
      const chord = preset.chords[chordIdx];
      chord.forEach((midi, idx) => {
        const gain = idx === 0 ? 0.14 : 0.075;
        this.triggerNote(
          midiToFreq(midi),
          time + idx * 0.015,
          stepSec * 7.2,
          idx === 0 ? 'sine' : preset.wave,
          gain,
          preset.filterHz
        );
      });
    }

    // 2. Delicate melodic arpeggio every second eighth-note (with breathing space)
    if (stepInBar % 2 === 1 || stepInBar === 4) {
      const melIdx = (chordIdx * 4 + Math.floor(stepInBar / 2)) % preset.melody.length;
      const midi = preset.melody[melIdx];
      this.triggerNote(
        midiToFreq(midi),
        time,
        stepSec * 2.2,
        'sine',
        0.055,
        1800
      );
    }

    // 3. Soft lo-fi rhythm pulse on groove tracks
    if (preset.hasPulse) {
      if (stepInBar === 0 || stepInBar === 5) {
        this.triggerSoftKick(time);
      }
      if (stepInBar % 2 === 1) {
        this.triggerBrushHat(time);
      }
    }
  }

  private triggerNote(
    freq: number,
    time: number,
    duration: number,
    wave: OscillatorType,
    peakGain: number,
    cutoffHz: number
  ) {
    const ctx = this.ctx;
    if (!ctx || !this.dryBus || !this.delayBus) return;

    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, time);
    // Slight analog warmth detune
    osc.detune.setValueAtTime((Math.random() - 0.5) * 5, time);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peakGain, time + 0.035);
    env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.dryBus);
    env.connect(this.delayBus);

    osc.start(time);
    osc.stop(time + duration + 0.04);
  }

  private triggerSoftKick(time: number) {
    const ctx = this.ctx;
    if (!ctx || !this.dryBus) return;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(105, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(0.14, time + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);

    osc.connect(env);
    env.connect(this.dryBus);
    osc.start(time);
    osc.stop(time + 0.24);
  }

  private triggerBrushHat(time: number) {
    const ctx = this.ctx;
    if (!ctx || !this.dryBus || !this.noiseBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5200, time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.025, time);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);

    src.connect(hp);
    hp.connect(env);
    env.connect(this.dryBus);
    src.start(time);
  }

  dispose() {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
