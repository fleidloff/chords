import { describe, expect, it } from "vitest";
import { PRESETS } from "./presets";
import { type Chord, chordNote, type Key, keySignature, noteName, QUALITIES, type Quality } from "./theory";
import { HIGHEST_LINE, LARGEST_STEP, LOWEST_LINE, movement, needsAccidental, staffLine, voiceAll } from "./voicing";

const C: Key = { tonic: 0, mode: "major" };
const voice = (key: Key, chords: Chord[]) => voiceAll(chords.map((chord) => ({ key, chord })));
const names = (key: Key, chords: Chord[]) =>
  voice(key, chords).map((v) => v.notes.map((n) => noteName(n) + n.octave).join(" "));
const last = (key: Key, ...chords: Chord[]) => voice(key, chords).at(-1)!;
/** The last step leads back to the first bar. */
const stepsOf = (key: Key, chords: Chord[]) => {
  const midi = voice(key, chords).map((v) => v.notes.map((n) => n.midi));
  return midi.map((from, i) => {
    const to = midi[(i + 1) % midi.length];
    return movement(from, to) / Math.min(from.length, to.length);
  });
};
const average = (values: number[]) => values.reduce((a, b) => a + b) / values.length;
const DEGREES = ["1", "b2", "2", "b3", "3", "4", "#4", "5", "b6", "6", "b7", "7"];
const all = DEGREES.flatMap((degree) =>
  (Object.keys(QUALITIES) as Quality[]).map((quality): Chord => ({ degree, quality })),
);
function randomSongs(count: number, length: number) {
  let seed = 7;
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  return Array.from({ length: count }, (_, i) => ({
    key: { tonic: i % 12, mode: "major" } as Key,
    chords: Array.from({ length }, () => all[random(all.length)]),
  }));
}

describe("voicing", () => {
  it("stays on the treble staff, with every staff tone and a low root", () => {
    for (let tonic = 0; tonic < 12; tonic++)
      for (const before of [[], [{ degree: "2", quality: "m9" }]] as Chord[][])
        for (const chord of all) {
          const { notes, bass } = last({ tonic, mode: "major" }, ...before, chord);
          expect(notes).toHaveLength(QUALITIES[chord.quality].staff.length);
          for (const n of notes) {
            expect(staffLine(n)).toBeGreaterThanOrEqual(LOWEST_LINE);
            expect(staffLine(n)).toBeLessThanOrEqual(HIGHEST_LINE);
          }
          expect(bass.midi).toBeGreaterThanOrEqual(36);
          expect(bass.midi).toBeLessThanOrEqual(47);
        }
  });

  it("fits one hand in every quality, root and context: within an octave, with no half step at the top", () => {
    const voicings = [
      ...PRESETS.flatMap((p) => Array.from({ length: 12 }, (_, tonic) => voice({ tonic, mode: p.mode }, p.chords))),
      ...randomSongs(120, 60).map(({ key, chords }) => voice(key, chords)),
      all.map((c) => last(C, c)),
    ].flat();
    for (const { notes } of voicings) {
      const midi = notes.map((n) => n.midi);
      const name = notes.map((n) => noteName(n) + n.octave).join(" ");
      const gaps = midi.slice(1).map((m, i) => m - midi[i]);
      expect(midi[midi.length - 1] - midi[0], name).toBeLessThanOrEqual(12);
      expect(gaps.at(-1), name).toBeGreaterThan(1);
      expect(gaps.filter((g) => g < 3).length, name).toBeLessThanOrEqual(2);
    }
  });

  it("uses a half step in a first chord only where the quality cannot avoid it", () => {
    const withHalfStep = new Set(
      all
        .filter((c) => last(C, c).notes.some((n, i, notes) => i && n.midi - notes[i - 1].midi === 1))
        .map((c) => c.quality),
    );
    expect([...withHalfStep]).toEqual(["m13"]);
  });

  it("keeps the ♯9 above the 3rd", () => {
    for (let tonic = 0; tonic < 12; tonic++)
      for (const quality of ["7alt", "7#9"] as const)
        for (const before of all) {
          const key: Key = { tonic, mode: "minor" };
          const chord: Chord = { degree: "5", quality };
          const { notes } = last(key, before, chord);
          const height = (i: "3" | "#9") => notes.find((n) => noteName(n) === noteName(chordNote(key, chord, i)))!.midi;
          expect(height("#9")).toBeGreaterThan(height("3"));
        }
  });

  it("keeps common tones in a ii–V–I", () => {
    expect(
      names(C, [
        { degree: "2", quality: "m9" },
        { degree: "5", quality: "13" },
        { degree: "1", quality: "maj9" },
      ]),
    ).toEqual(["F4 C5 E5", "F4 A4 B4 E5", "E4 B4 D5"]);
  });

  it("moves the hand without jumps in every preset and key, also when it loops", () => {
    const steps = PRESETS.flatMap((preset) =>
      Array.from({ length: 12 }, (_, tonic) => stepsOf({ tonic, mode: preset.mode }, preset.chords)).flatMap((song) =>
        song.map((step, i) => ({ step, bar: `${preset.name} after bar ${i + 1}` })),
      ),
    );
    expect(steps.filter(({ step }) => step > LARGEST_STEP)).toEqual([]);
    expect(average(steps.map(({ step }) => step))).toBeLessThanOrEqual(1.4);
  });

  it("rarely jumps in long random progressions that loop", () => {
    const steps = randomSongs(100, 64).flatMap(({ key, chords }) => stepsOf(key, chords));
    expect(steps.filter((step) => step > LARGEST_STEP).length / steps.length).toBeLessThan(0.002);
    expect(average(steps)).toBeLessThan(1.5);
  });

  it.each([
    ["Backdoor cadence", 3, 0],
    ["Soul loop ♭VI–V–i–♭III7", 9, 1],
    ["iiø–V–i", 2, 1],
  ])("has no jump in %s", (name, tonic, index) => {
    const { mode, chords } = PRESETS.find((p) => p.name === name)!;
    expect(stepsOf({ tonic, mode }, chords)[index]).toBeLessThanOrEqual(LARGEST_STEP);
  });

  it("gives a loop the same voicings from any starting bar", () => {
    for (const { mode, chords } of PRESETS)
      for (let tonic = 0; tonic < 12; tonic++) {
        const key = { tonic, mode };
        const rotated = voice(key, [...chords.slice(1), chords[0]]);
        expect([rotated.at(-1), ...rotated.slice(0, -1)]).toEqual(voice(key, chords));
      }
  });

  it("handles no bars, one bar and two bars", () => {
    expect(voice(C, [])).toEqual([]);
    expect(names(C, [{ degree: "1", quality: "maj9" }])).toEqual(["E4 B4 D5"]);
    for (const [first, second] of [all, all.toReversed()].map((list) => [list[3], list[40]]))
      for (const step of stepsOf(C, [first, second])) expect(step).toBeLessThanOrEqual(LARGEST_STEP);
  });

  it("takes the key signature into account for accidentals", () => {
    const minor = keySignature({ tonic: 0, mode: "minor" }).alts;
    expect(needsAccidental({ letter: 5, alt: -1 }, minor)).toBe(false);
    expect(needsAccidental({ letter: 5, alt: 0 }, minor)).toBe(true);
    expect(needsAccidental({ letter: 1, alt: 0 }, minor)).toBe(false);
  });
});
