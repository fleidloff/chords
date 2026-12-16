import { nextPosition } from "./state";
import { type Voicing } from "./voicing";

export type PlayedBar = { id: number; voicing: Voicing };
export type Loop = { bars: PlayedBar[]; tempo: number; loop: boolean };

const PREVIEW_SECONDS = 1.1;
const TICK_MS = 40;

export class Player {
  private context?: AudioContext;
  private output?: AudioNode;
  private bus?: GainNode;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private song: Loop = { bars: [], tempo: 90, loop: true };
  private startId?: number;
  private lastId?: number;
  private order: number[] = [];
  private nextTime = 0;

  constructor(private onBar: (id: number | undefined) => void) {}

  /** Takes effect from the next bar while the progression plays. */
  update(song: Loop) {
    this.song = song;
  }

  preview(voicings: Voicing[]) {
    const { context } = this.begin();
    voicings.forEach((v, i) => {
      const last = i === voicings.length - 1;
      this.chord(v, context.currentTime + 0.03 + i * PREVIEW_SECONDS, last ? 2.2 : PREVIEW_SECONDS - 0.05);
    });
  }

  start(id?: number) {
    const { context } = this.begin();
    this.startId = id;
    this.lastId = undefined;
    this.nextTime = context.currentTime + 0.06;
    this.tick();
  }

  stop() {
    this.timers.forEach(clearTimeout);
    this.timers.clear();
    if (this.context && this.bus) {
      const { bus, context } = this;
      bus.gain.setTargetAtTime(0, context.currentTime, 0.02);
      setTimeout(() => bus.disconnect(), 200);
      this.bus = undefined;
    }
    this.onBar(undefined);
  }

  private begin() {
    this.stop();
    if (!this.context) {
      this.context = new AudioContext();
      const compressor = new DynamicsCompressorNode(this.context, { threshold: -18, ratio: 4 });
      compressor.connect(this.context.destination);
      this.output = compressor;
    }
    void this.context.resume();
    this.bus = new GainNode(this.context, { gain: 0.55 });
    this.bus.connect(this.output!);
    return { context: this.context };
  }

  private later(run: () => void, ms: number) {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      run();
    }, ms);
    this.timers.add(timer);
  }

  private tick() {
    const now = this.context!.currentTime;
    // Browsers run timers of hidden tabs only once per second.
    const horizon = document.hidden ? 1.6 : 0.15;
    while (this.nextTime < now + horizon) {
      const { bars, tempo, loop } = this.song;
      const ids = bars.map((b) => b.id);
      let index =
        this.startId === undefined
          ? nextPosition(this.lastId, this.order, ids)
          : Math.max(0, ids.indexOf(this.startId));
      this.startId = undefined;
      if (index >= bars.length) {
        if (!loop || !bars.length) {
          this.later(() => this.stop(), Math.max(0, this.nextTime - now) * 1000);
          return;
        }
        index = 0;
      }
      const { id, voicing } = bars[index];
      this.lastId = id;
      this.order = ids;
      const seconds = 240 / tempo;
      const start = Math.max(this.nextTime, now);
      this.chord(voicing, start, seconds - 0.06);
      this.later(() => this.onBar(id), (start - now) * 1000);
      this.nextTime = start + seconds;
    }
    this.later(() => this.tick(), TICK_MS);
  }

  private chord({ notes, bass }: Voicing, time: number, seconds: number) {
    this.note(bass.midi, time, seconds, 0.34);
    for (const n of notes) this.note(n.midi, time, seconds, 0.2);
  }

  /** Electric piano by frequency modulation: a warm body and a short bell-like tine. */
  private note(midi: number, time: number, seconds: number, level: number) {
    const context = this.context!;
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    const end = time + seconds;
    const carrier = new OscillatorNode(context, { frequency });
    const amplitude = new GainNode(context, { gain: 0 });
    amplitude.gain.setValueAtTime(0, time);
    amplitude.gain.linearRampToValueAtTime(level, time + 0.006);
    amplitude.gain.setTargetAtTime(level * 0.3, time + 0.006, 0.9);
    amplitude.gain.setTargetAtTime(0, end, 0.04);
    carrier.connect(amplitude).connect(this.bus!);

    const modulators = [
      { ratio: 1, depth: 1.1, sustain: 0.25, decay: 0.5 },
      { ratio: 14, depth: 0.9, sustain: 0, decay: 0.05 },
    ].map(({ ratio, depth, sustain, decay }) => {
      const modulator = new OscillatorNode(context, { frequency: frequency * ratio });
      const amount = new GainNode(context, { gain: 0 });
      amount.gain.setValueAtTime(frequency * depth, time);
      amount.gain.setTargetAtTime(frequency * depth * sustain, time, decay);
      modulator.connect(amount).connect(carrier.frequency);
      return modulator;
    });
    for (const oscillator of [carrier, ...modulators]) {
      oscillator.start(time);
      oscillator.stop(end + 0.4);
    }
    carrier.onended = () => amplitude.disconnect();
  }
}
