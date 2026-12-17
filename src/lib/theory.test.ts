import { describe, expect, it } from "vitest";
import { PRESETS } from "./presets";
import { DIATONIC } from "./suggest";
import {
  type Chord,
  DEGREE_PATTERN,
  chordName,
  chordNote,
  chordTones,
  type Degree,
  degreeNote,
  type Key,
  keySignature,
  type Mode,
  MODES,
  moveDegree,
  pitchClass,
  reKey,
  rootNote,
  noteName,
  type Quality,
  roman,
  staffIntervals,
} from "./theory";

const key = (name: string, mode: Mode): Key => ({ mode, tonic: MODES[mode].tonics.indexOf(name) });
const chord = (degree: Degree, quality: Quality): Chord => ({ degree, quality });
const staff = (k: Key, c: Chord) =>
  staffIntervals(c)
    .map((i) => noteName(chordNote(k, c, i)))
    .join(" ");
const signature = (k: Key) => keySignature(k).alts.reduce((a, b) => a + b, 0);

describe("spelling", () => {
  it.each([
    ["C", "major", "b2", "9#11", "D♭9♯11", "F C♭ E♭ G"],
    ["C", "minor", "4", "m9", "Fm9", "A♭ E♭ G"],
    ["C", "major", "5", "7alt", "G7alt", "B F A♯ E♭"],
    ["E", "major", "5", "13", "B13", "D♯ A C♯ G♯"],
    ["A", "minor", "5", "7b9", "E7♭9", "G♯ D F"],
    ["G♯", "minor", "5", "7b9", "D♯7♭9", "F♯♯ C♯ E"],
    ["E♭", "major", "b7", "9", "D♭9", "F C♭ E♭"],
    ["G", "mixolydian", "5", "m9", "Dm9", "F C E"],
    ["D", "dorian", "4", "13", "G13", "B F A E"],
    ["C", "major", "#1", "dim7", "C♯dim7", "E G B♭"],
    ["C", "major", "5", "9sus4", "G9sus4", "C F A"],
    ["C", "lydian", "1", "maj9#11", "Cmaj9♯11", "E B D F♯"],
    ["E", "phrygian", "1", "7b9sus4", "E7♭9sus4", "A D F"],
    ["B", "locrian", "1", "m11b5", "Bm11♭5", "D F A E"],
    ["A", "harmonicMinor", "1", "mMaj9", "Am(maj9)", "C G♯ B"],
    ["A", "harmonicMinor", "7", "dim7", "G♯dim7", "B D F"],
    ["C", "melodicMinor", "b3", "maj7#5", "E♭maj7♯5", "G B D"],
    ["C", "harmonicMajor", "5", "13b9", "G13♭9", "B F A♭ E"],
    ["E", "phrygianDominant", "1", "7b9b13", "E7♭9♭13", "G♯ D F C"],
    ["F", "lydianDominant", "1", "9#11", "F9♯11", "A E♭ G B"],
  ] as const)("%s %s: %s %s is %s with %s", (tonic, mode, degree, quality, name, notes) => {
    const k = key(tonic, mode);
    expect(chordName(k, chord(degree, quality))).toBe(name);
    expect(staff(k, chord(degree, quality))).toBe(notes);
  });

  it("avoids double accidentals in chord roots", () => {
    expect(chordName(key("G♭", "major"), chord("b2", "9#11"))).toBe("G9♯11");
    expect(chordName(key("B", "major"), chord("#5", "dim7"))).toBe("Gdim7");
  });

  it("uses simple names and simple numerals for unusual degrees", () => {
    const C = key("C", "major");
    expect(chordName(C, chord("b1", "9#11"))).toBe("B9♯11");
    expect(roman(chord("b1", "9#11"))).toBe("VII9♯11");
    expect(chordName(C, chord("bb3", "9#11"))).toBe("D9♯11");
    expect(roman(chord("bb3", "9#11"))).toBe("II9♯11");
    expect(chordName(key("D", "dorian"), chord("b1", "9#11"))).toBe("D♭9♯11");
    expect(roman(chord("b1", "9#11"))).toBe("VII9♯11");
  });

  it("uses the signature of the mode", () => {
    expect(signature(key("D", "dorian"))).toBe(0);
    expect(signature(key("G", "mixolydian"))).toBe(0);
    expect(signature(key("C", "minor"))).toBe(-3);
    expect(signature(key("C", "dorian"))).toBe(-2);
    expect(signature(key("C", "mixolydian"))).toBe(-1);
    expect(signature(key("E", "major"))).toBe(4);
    expect(signature(key("E", "phrygian"))).toBe(0);
    expect(signature(key("F", "lydian"))).toBe(0);
    expect(signature(key("B", "locrian"))).toBe(0);
    expect(signature(key("A", "harmonicMinor"))).toBe(0);
    expect(signature(key("A", "melodicMinor"))).toBe(0);
    expect(signature(key("C", "harmonicMajor"))).toBe(0);
    expect(signature(key("E", "phrygianDominant"))).toBe(0);
    expect(signature(key("C", "lydianDominant"))).toBe(-1);
    for (const mode of Object.keys(MODES) as Mode[])
      for (let tonic = 0; tonic < 12; tonic++) expect(Math.abs(signature({ tonic, mode }))).toBeLessThanOrEqual(6);
  });

  it("writes Roman numerals relative to the major scale", () => {
    expect(roman(chord("b7", "9"))).toBe("♭VII9");
    expect(roman(chord("2", "m7b5"))).toBe("iiø7");
    expect(roman(chord("#1", "dim7"))).toBe("♯i°7");
    expect(roman(chord("4", "m9"))).toBe("iv9");
    expect(roman(chord("#4", "m7b5"))).toBe("♯ivø7");
    expect(roman(chord("#1", "9"))).toBe("♭II9");
    expect(["b1", "b4", "#3", "#7", "bb3", "bb7"].map((d) => roman(chord(d, "9")))).toEqual(
      ["VII", "III", "IV", "I", "II", "VI"].map((numeral) => `${numeral}9`),
    );
  });

  it("moves degrees by letter and size", () => {
    expect(moveDegree("1", 1, 1)).toBe("b2");
    expect(moveDegree("2", 4, 7)).toBe("6");
    expect(moveDegree("b2", 1, 1)).toBe("bb3");
    expect(moveDegree("b7", 1, 1)).toBe("b1");
  });

  it("respells a chord that would need a triple accidental", () => {
    expect(chordName(key("E♭", "major"), chord("b2", "dim7"))).toBe("Edim7");
    expect(chordName(key("B", "major"), chord("#4", "7alt"))).toBe("F7alt");
  });

  it("spells each scale with seven letters and at most one double accidental, in all 12 tonics", () => {
    for (const mode of Object.keys(MODES) as Mode[])
      for (let tonic = 0; tonic < 12; tonic++) {
        const notes = MODES[mode].degrees.map((d) => degreeNote({ tonic, mode }, d));
        expect(new Set(notes.map((n) => n.letter)).size).toBe(7);
        expect(notes.filter((n) => Math.abs(n.alt) > 1).length, `${tonic} ${mode}`).toBeLessThanOrEqual(1);
      }
  });

  it("has at least two starting progressions for each scale, with 4 bars or a 12-bar form", () => {
    for (const mode of Object.keys(DIATONIC)) expect(PRESETS.filter((p) => p.mode === mode).length).toBeGreaterThan(1);
    expect(PRESETS.filter((p) => p.chords.length !== 4).map((p) => [p.name, p.chords.length])).toEqual([
      ["Jazz-funk blues", 12],
      ["Minor blues", 12],
    ]);
  });

  it("never repeats a letter inside a chord, in any preset and key", () => {
    for (const preset of PRESETS)
      for (let tonic = 0; tonic < 12; tonic++)
        for (const c of preset.chords) {
          const letters = chordTones({ tonic, mode: preset.mode }, c).map((n) => n.letter);
          expect(new Set(letters).size).toBe(letters.length);
        }
  });
});

describe("reKey", () => {
  it("keeps the pitch of the root and gives a valid degree in every key", () => {
    const degrees = ["1", "b2", "2", "#2", "b3", "3", "4", "#4", "b5", "5", "#5", "b6", "6", "bb7", "b7", "7"];
    const modes = Object.keys(MODES) as Mode[];
    for (const degree of degrees)
      for (const from of modes.map((mode, i) => ({
        tonic: (i * 5) % 12,
        mode,
      })))
        for (let tonic = 0; tonic < 12; tonic++) {
          const to = { tonic, mode: modes[tonic % modes.length] };
          const c = chord(degree, "m7");
          const moved = reKey(c, from, to);
          expect(moved.degree).toMatch(DEGREE_PATTERN);
          expect(pitchClass(rootNote(to, moved))).toBe(pitchClass(rootNote(from, c)));
        }
  });
});
