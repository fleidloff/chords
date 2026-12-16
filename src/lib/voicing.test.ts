import { describe, expect, it } from "vitest";
import { PRESETS } from "./presets";
import { type Chord, chordNote, type Key, keySignature, noteName, QUALITIES, type Quality } from "./theory";
import { HIGHEST_LINE, LOWEST_LINE, movement, needsAccidental, staffLine, voice, voiceAll } from "./voicing";

const C: Key = { tonic: 0, mode: "major" };
const names = (key: Key, chords: Chord[]) =>
  voiceAll(key, chords).map((v) => v.notes.map((n) => noteName(n) + n.octave).join(" "));
const DEGREES = ["1", "b2", "2", "b3", "3", "4", "#4", "5", "b6", "6", "b7", "7"];
const all = DEGREES.flatMap((degree) =>
  (Object.keys(QUALITIES) as Quality[]).map((quality): Chord => ({ degree, quality })),
);

describe("voicing", () => {
  it("stays on the treble staff, without low clusters, with every staff tone and a low root", () => {
    for (let tonic = 0; tonic < 12; tonic++)
      for (const previous of [undefined, voice({ tonic, mode: "major" }, { degree: "2", quality: "m9" })])
        for (const chord of all) {
          const { notes, bass } = voice({ tonic, mode: "major" }, chord, previous);
          expect(notes).toHaveLength(QUALITIES[chord.quality].staff.length);
          for (const n of notes) {
            expect(staffLine(n)).toBeGreaterThanOrEqual(LOWEST_LINE);
            expect(staffLine(n)).toBeLessThanOrEqual(HIGHEST_LINE);
          }
          for (let i = 1; i < notes.length; i++)
            if (notes[i].midi - notes[i - 1].midi < 3) expect(notes[i - 1].midi).toBeGreaterThanOrEqual(65);
          expect(bass.midi).toBeGreaterThanOrEqual(36);
          expect(bass.midi).toBeLessThanOrEqual(47);
        }
  });

  it("is open: no seconds in three voices, at least a seventh wide, and not high on the staff", () => {
    const presetVoicings = PRESETS.flatMap((p) =>
      Array.from({ length: 12 }, (_, tonic) => voiceAll({ tonic, mode: p.mode }, p.chords)).flat(),
    );
    const before = all.filter((c) => ["m7", "maj7", "13", "m7b5", "7alt"].includes(c.quality)).map((c) => voice(C, c));
    const afterOthers = before.flatMap((previous) => all.map((c) => voice(C, c, previous)));
    for (const { notes } of [...presetVoicings, ...all.map((c) => voice(C, c)), ...afterOthers]) {
      if (notes.length < 3) continue;
      const midi = notes.map((n) => n.midi);
      const name = notes.map((n) => noteName(n) + n.octave).join(" ");
      const seconds = midi.filter((m, i) => i && m - midi[i - 1] < 3).length;
      expect(seconds, name).toBeLessThanOrEqual(notes.length - 3);
      expect(midi[midi.length - 1] - midi[0], name).toBeGreaterThanOrEqual(10);
      expect(midi[0], name).toBeLessThanOrEqual(69);
    }
  });

  it("keeps the ♯9 above the 3rd", () => {
    for (let tonic = 0; tonic < 12; tonic++)
      for (const quality of ["7alt", "7#9"] as const)
        for (const before of all) {
          const key: Key = { tonic, mode: "minor" };
          const chord: Chord = { degree: "5", quality };
          const { notes } = voice(key, chord, voice(key, before));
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
    ).toEqual(["C4 F4 E5", "F4 B4 E5 A5", "D4 B4 E5"]);
  });

  it("moves each voice by a small step in every preset and key", () => {
    const steps: number[] = [];
    for (const preset of PRESETS)
      for (let tonic = 0; tonic < 12; tonic++) {
        const voicings = voiceAll({ tonic, mode: preset.mode }, preset.chords).map((v) => v.notes.map((n) => n.midi));
        for (let i = 1; i < voicings.length; i++) {
          const voices = Math.min(voicings[i].length, voicings[i - 1].length);
          const step = movement(voicings[i - 1], voicings[i]) / voices;
          expect(step, `${preset.name} bar ${i + 1}`).toBeLessThanOrEqual(6);
          steps.push(step);
        }
      }
    expect(steps.reduce((a, b) => a + b) / steps.length).toBeLessThan(2);
  });

  it("takes the key signature into account for accidentals", () => {
    const minor = keySignature({ tonic: 0, mode: "minor" }).alts;
    expect(needsAccidental({ letter: 5, alt: -1 }, minor)).toBe(false);
    expect(needsAccidental({ letter: 5, alt: 0 }, minor)).toBe(true);
    expect(needsAccidental({ letter: 1, alt: 0 }, minor)).toBe(false);
  });
});
