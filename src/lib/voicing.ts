import { chordNote, type Chord, type Key, naturalSemitones, type Note, rootNote, staffIntervals } from "./theory";

export type Pitch = Note & { octave: number; midi: number };
export type Voicing = { notes: Pitch[]; bass: Pitch };

/** A3 to A5. Only A3 needs a second ledger line, so it has an extra cost. */
export const LOWEST_LINE = 26;
export const HIGHEST_LINE = 40;
/** One hand reaches 14 semitones at most. Every chord fits into an octave, which is easier to play. */
export const MAX_SPAN = 12;
/** More semitones per voice than this is a jump of the hand. It costs more than a half step inside a chord. */
export const LARGEST_STEP = 4;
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
  return intervals
    .map((i) => chordNote(key, chord, i))
    .reduce<Pitch[][]>(
      (sets, n) => {
        const options = [3, 4, 5]
          .map((o) => at(n, o))
          .filter((p) => staffLine(p) >= LOWEST_LINE && staffLine(p) <= HIGHEST_LINE);
        return sets.flatMap((set) => options.map((p) => [...set, p]));
      },
      [[]],
    )
    .filter((set) => sharpNine < 0 || set[sharpNine].midi > set[third].midi)
    .map((set) => set.sort((a, b) => a.midi - b.midi))
    .filter((set) => set[set.length - 1].midi - set[0].midi <= MAX_SPAN)
    .filter((set) => set[set.length - 1].midi - set[set.length - 2].midi > 1);
}

function shapeCost(notes: Pitch[]): number {
  const midi = notes.map((n) => n.midi);
  let cost = staffLine(notes[0]) === LOWEST_LINE ? 10 : 0;
  let previousGap = 12;
  for (let i = 1; i < midi.length; i++) {
    const gap = midi[i] - midi[i - 1];
    if (gap < 3) cost += (midi.length < 4 ? 10 : 5) + (midi[i - 1] < 62 ? 16 : 0);
    if (gap === 1) cost += 100;
    if (gap < 3 && previousGap < 3) cost += 32;
    previousGap = gap;
  }
  const span = midi[midi.length - 1] - midi[0];
  if (midi.length > 2 && span < 9) cost += (9 - span) * 3;
  const centre = midi.reduce((a, b) => a + b, 0) / midi.length;
  return cost + Math.abs(centre - 68) * 0.5 + Math.max(0, midi[0] - 66) * 1.5;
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
  const total = movement(from, to);
  const step = total / Math.min(from.length, to.length);
  return total * 2 + dropped * 6 + Math.max(0, step - 3) * 8 + Math.max(0, step - LARGEST_STEP) * 1000;
}

function bassNote(key: Key, chord: Chord): Pitch {
  const root = rootNote(key, chord);
  const low = at(root, 2);
  return at(root, low.octave + (low.midi < 36 ? 1 : low.midi > 47 ? -1 : 0));
}

type Path = { option: number; cost: number; previous?: Path };
const cheapest = (paths: Path[]) => paths.reduce((a, b) => (b.cost < a.cost ? b : a));

/**
 * Finds the cheapest closed path through the voicings of all chords. The last chord leads back to the first one,
 * because the progression loops. So each voicing of the first chord gets its own search.
 */
export function voiceAll(song: { key: Key; chord: Chord }[]): Voicing[] {
  if (!song.length) return [];
  const bars = song.map(({ key, chord }) =>
    placements(key, chord).map((notes) => ({ notes, midi: notes.map((n) => n.midi), shape: shapeCost(notes) })),
  );
  const leading = bars.map((bar, i) => bar.map((to) => bars.at(i - 1)!.map((from) => leadingCost(from.midi, to.midi))));
  const loops = bars[0].map((first, start) => {
    let paths: Path[] = [{ option: start, cost: first.shape }];
    for (let i = 1; i < bars.length; i++) {
      const before = paths;
      paths = bars[i].map(({ shape }, option) =>
        cheapest(
          before.map((previous) => ({
            option,
            cost: previous.cost + leading[i][option][previous.option] + shape,
            previous,
          })),
        ),
      );
    }
    return cheapest(paths.map((path) => ({ ...path, cost: path.cost + leading[0][start][path.option] })));
  });
  const options: number[] = [];
  for (let path: Path | undefined = cheapest(loops); path; path = path.previous) options.unshift(path.option);
  return song.map(({ key, chord }, i) => ({ notes: bars[i][options[i]].notes, bass: bassNote(key, chord) }));
}

export const needsAccidental = (n: Note, signature: number[]) => n.alt !== signature[n.letter];
