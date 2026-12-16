import { type Chord, type Degree, type Mode, type Quality } from "./theory";

export type Preset = { name: string; mode: Mode; chords: Chord[] };

const preset = (mode: Mode, name: string, ...chords: [Degree, Quality][]): Preset => ({
  mode,
  name,
  chords: chords.map(([degree, quality]) => ({ degree, quality })),
});

export const PRESETS: Preset[] = [
  preset("major", "ii–V–I", ["2", "m9"], ["5", "13"], ["1", "maj9"], ["1", "6/9"]),
  preset("major", "I–VI–ii–V turnaround", ["1", "maj9"], ["6", "7b9"], ["2", "m9"], ["5", "13"]),
  preset("major", "Tadd Dameron turnaround", ["1", "maj9"], ["b3", "13"], ["b6", "maj9"], ["b2", "9#11"]),
  preset("major", "Backdoor cadence", ["1", "maj9"], ["4", "m9"], ["b7", "9"], ["1", "6/9"]),
  preset("major", "Rhythm changes bridge", ["3", "13"], ["6", "9"], ["2", "13"], ["5", "9"]),

  preset("dorian", "i–IV funk vamp", ["1", "m9"], ["4", "13"], ["1", "m9"], ["4", "13"]),
  preset("dorian", "i–ii–♭III–ii climb", ["1", "m9"], ["2", "m7"], ["b3", "maj9"], ["2", "m7"]),
  preset("dorian", "Modal half-step shift", ["1", "m11"], ["1", "m11"], ["b2", "m11"], ["1", "m11"]),

  preset("phrygian", "i–♭II vamp", ["1", "m7add11"], ["b2", "maj9"], ["1", "m7add11"], ["b2", "maj9"]),
  preset("phrygian", "i–♭II–♭III–♭II climb", ["1", "m7"], ["b2", "maj7#11"], ["b3", "9"], ["b2", "maj7#11"]),
  preset("phrygian", "Phrygian sus vamp", ["1", "7b9sus4"], ["1", "7b9sus4"], ["b2", "maj7#11"], ["1", "7b9sus4"]),

  preset("lydian", "I–II vamp", ["1", "maj9#11"], ["2", "13"], ["1", "maj9#11"], ["2", "13"]),
  preset("lydian", "I–II–iii–II climb", ["1", "maj9"], ["2", "9"], ["3", "m9"], ["2", "9"]),

  preset("mixolydian", "I–♭VII vamp", ["1", "13"], ["b7", "maj9"], ["1", "13"], ["b7", "maj9"]),
  preset("mixolydian", "I9–IV9 funk vamp", ["1", "9"], ["1", "9"], ["4", "9"], ["4", "9"]),
  preset("mixolydian", "I–v–IV groove", ["1", "9"], ["5", "m9"], ["4", "maj9"], ["1", "9"]),
  preset("mixolydian", "Sus chords up a minor third", ["1", "9sus4"], ["1", "9sus4"], ["b3", "9sus4"], ["b3", "9sus4"]),
  preset(
    "mixolydian",
    "Jazz-funk blues",
    ["1", "13"],
    ["4", "9"],
    ["1", "13"],
    ["1", "13"],
    ["4", "9"],
    ["4", "9"],
    ["1", "13"],
    ["1", "13"],
    ["5", "9"],
    ["4", "9"],
    ["1", "13"],
    ["5", "7#9"],
  ),

  preset("minor", "Minor ii–V–i", ["2", "m7b5"], ["5", "7alt"], ["1", "m9"], ["1", "m6/9"]),
  preset("minor", "i–♭VII–♭VI–V descent", ["1", "m9"], ["b7", "13"], ["b6", "maj9"], ["5", "7b9"]),
  preset("minor", "Soul loop ♭VI–V–i–♭III7", ["b6", "maj9"], ["5", "7#9"], ["1", "m9"], ["b3", "13"]),
  preset("minor", "Fifths to the relative major", ["1", "m9"], ["4", "m9"], ["b7", "13"], ["b3", "maj9"]),
  preset(
    "minor",
    "Minor blues",
    ["1", "m9"],
    ["1", "m9"],
    ["1", "m9"],
    ["1", "m11"],
    ["4", "m9"],
    ["4", "m9"],
    ["1", "m9"],
    ["1", "m9"],
    ["b6", "13"],
    ["5", "7alt"],
    ["1", "m9"],
    ["5", "7alt"],
  ),

  preset("locrian", "iø–♭II vamp", ["1", "m7b5"], ["b2", "maj9"], ["1", "m7b5"], ["b2", "maj9"]),
  preset("locrian", "iø–♭VI–♭V–♭II descent", ["1", "m11b5"], ["b6", "13"], ["b5", "maj9"], ["b2", "maj9"]),

  preset("harmonicMinor", "iiø–V–i", ["2", "m7b5"], ["5", "7b9b13"], ["1", "mMaj9"], ["1", "mMaj9"]),
  preset("harmonicMinor", "i–♭VI–iiø–V turnaround", ["1", "mMaj9"], ["b6", "maj7#11"], ["2", "m7b5"], ["5", "7b9"]),

  preset("melodicMinor", "i–IV7 vamp", ["1", "m6/9"], ["4", "9#11"], ["1", "m6/9"], ["4", "9#11"]),
  preset("melodicMinor", "ii–V–i", ["2", "m7"], ["5", "9b13"], ["1", "mMaj9"], ["1", "m6/9"]),

  preset("harmonicMajor", "iiø–V–I", ["2", "m7b5"], ["5", "13b9"], ["1", "maj9"], ["1", "maj9"]),
  preset("harmonicMajor", "I–iv–I–V with minor iv", ["1", "maj9"], ["4", "mMaj9"], ["1", "maj9"], ["5", "7b9"]),

  preset("phrygianDominant", "I–♭II vamp", ["1", "7b9"], ["b2", "maj7#11"], ["1", "7b9"], ["b2", "maj7#11"]),
  preset("phrygianDominant", "I–iv–♭vii–I cadence", ["1", "7b9"], ["4", "mMaj9"], ["b7", "m9"], ["1", "7b9"]),

  preset("lydianDominant", "I–II vamp", ["1", "9#11"], ["2", "9"], ["1", "9#11"], ["2", "9"]),
  preset("lydianDominant", "I–v vamp", ["1", "9#11"], ["5", "m6/9"], ["1", "9#11"], ["5", "m6/9"]),
];
