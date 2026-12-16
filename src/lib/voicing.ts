import { chordNote, type Chord, type Key, naturalSemitones, type Note, rootNote, staffIntervals } from "./theory";

export type Pitch = Note & { octave: number; midi: number };
export type Voicing = { notes: Pitch[]; bass: Pitch };

/** C4 to A5: at most one ledger line on a treble staff. */
export const LOWEST_LINE = 28;
export const HIGHEST_LINE = 40;
export const staffLine = (p: Pitch) => p.octave * 7 + p.letter;

const at = (n: Note, octave: number): Pitch => ({
  ...n,
  octave,
  midi: 12 * (octave + 1) + naturalSemitones(n.letter) + n.alt,
});

function placements(key: Key, chord: Chord): Pitch[][] {
  const intervals = staffIntervals(chord);
  const third = intervals.indexOf("3");
  const sharpNine = intervals.indexOf("#9");
  const sets = intervals
    .map((i) => chordNote(key, chord, i))
    .reduce<Pitch[][]>(
      (sets, n) => {
        const options = [4, 5]
          .map((o) => at(n, o))
          .filter((p) => staffLine(p) >= LOWEST_LINE && staffLine(p) <= HIGHEST_LINE);
        return sets.flatMap((set) => options.map((p) => [...set, p]));
      },
      [[]],
    );
  return sharpNine < 0 ? sets : sets.filter((set) => set[sharpNine].midi > set[third].midi);
}

function shapeCost(midi: number[]): number {
  let cost = 0;
  let previousGap = 12;
  for (let i = 1; i < midi.length; i++) {
    const gap = midi[i] - midi[i - 1];
    if (gap < 3) cost += midi[i - 1] < 65 || midi.length < 4 ? 30 : 8;
    if (gap === 1) cost += 4;
    if (gap < 3 && previousGap < 3) cost += 12;
    if (gap > 12) cost += 3;
    previousGap = gap;
  }
  for (const low of midi) for (const high of midi) if (high - low === 13) cost += 6;
  const spread = midi[midi.length - 1] - midi[0];
  if (midi.length > 2 && spread < 12) cost += (12 - spread) * 3 + (spread < 10 ? 30 : 0);
  const centre = midi.reduce((a, b) => a + b, 0) / midi.length;
  return cost + Math.abs(centre - 69) * 0.5 + Math.max(0, midi[0] - 65) * 1.5;
}

/** Total movement of the cheapest assignment that does not cross voices. */
export function movement(from: number[], to: number[]): number {
  const [few, many] = from.length <= to.length ? [from, to] : [to, from];
  let row = new Array<number>(many.length + 1).fill(0);
  for (let i = 1; i <= few.length; i++) {
    const next = new Array<number>(many.length + 1).fill(Infinity);
    for (let j = i; j <= many.length; j++)
      next[j] = Math.min(next[j - 1], row[j - 1] + Math.abs(few[i - 1] - many[j - 1]));
    row = next;
  }
  return row[many.length];
}

function leadingCost(from: number[], to: number[]): number {
  const dropped = to.filter((m) => !from.includes(m) && from.some((f) => (f - m) % 12 === 0)).length;
  return movement(from, to) * 1.5 + dropped * 6;
}

export function voice(key: Key, chord: Chord, previous?: Voicing): Voicing {
  const from = previous?.notes.map((n) => n.midi);
  let best: Pitch[] = [];
  let bestCost = Infinity;
  for (const set of placements(key, chord)) {
    const notes = set.sort((a, b) => a.midi - b.midi);
    const midi = notes.map((n) => n.midi);
    const cost = shapeCost(midi) + (from ? leadingCost(from, midi) : 0);
    if (cost < bestCost) [best, bestCost] = [notes, cost];
  }
  const root = rootNote(key, chord);
  const low = at(root, 2);
  return { notes: best, bass: at(root, low.octave + (low.midi < 36 ? 1 : low.midi > 47 ? -1 : 0)) };
}

export function voiceAll(key: Key, chords: Chord[]): Voicing[] {
  const result: Voicing[] = [];
  for (const c of chords) result.push(voice(key, c, result.at(-1)));
  return result;
}

export const needsAccidental = (n: Note, signature: number[]) => n.alt !== signature[n.letter];
