export type Note = { letter: number; alt: number };

/** Scale degree relative to the major scale of the tonic, such as "b2" or "#4". */
export type Degree = string;
export type Chord = { degree: Degree; quality: Quality };

const LETTERS = "CDEFGAB";
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
const mod = (n: number, m: number) => ((n % m) + m) % m;
const wrapAlt = (n: number) => mod(n + 6, 12) - 6;

export const pitchClass = (n: Note) => mod(NATURAL[n.letter] + n.alt, 12);
export const naturalSemitones = (letter: number) => NATURAL[letter];
export const letterName = (n: Note) => LETTERS[n.letter];
export const accidental = (alt: number) => (alt < 0 ? "♭" : "♯").repeat(Math.abs(alt));
export const noteName = (n: Note) => letterName(n) + accidental(n.alt);

export function speak(text: string): string {
  return text
    .replaceAll("♭♭", " double flat ")
    .replaceAll("♯♯", " double sharp ")
    .replaceAll("♭", " flat ")
    .replaceAll("♯", " sharp ")
    .replace(/\s+/g, " ")
    .trim();
}

export function transpose(from: Note, steps: number, semitones: number): Note {
  const letter = mod(from.letter + steps, 7);
  return { letter, alt: wrapAlt(pitchClass(from) + semitones - NATURAL[letter]) };
}

function enharmonic(n: Note): Note {
  const pc = pitchClass(n);
  for (const alt of [0, Math.sign(n.alt), -Math.sign(n.alt)])
    for (let letter = 0; letter < 7; letter++)
      if (letter !== n.letter && pitchClass({ letter, alt }) === pc) return { letter, alt };
  return n;
}

type ModeSpec = {
  label: string;
  /** Name in the picker, when it differs from the label. */
  pickerLabel?: string;
  tonics: string[];
  degrees: Degree[];
  scale: number[];
  /** Distance to the major key with the same key signature. */
  signature: [steps: number, semitones: number];
  sound: string;
};

const mode = (
  label: string,
  degrees: string,
  signature: [number, number],
  tonics: string,
  sound: string,
  pickerLabel?: string,
): ModeSpec => ({
  label,
  pickerLabel,
  degrees: degrees.split(" "),
  scale: degrees.split(" ").map((d) => degreeSize(d)[1]),
  signature,
  tonics: tonics.split(" "),
  sound,
});

const MINOR_TONICS = "C C♯ D E♭ E F F♯ G G♯ A B♭ B";
const PHRYGIAN_TONICS = "C C♯ D D♯ E F F♯ G G♯ A B♭ B";

export const MODES = {
  major: mode(
    "major",
    "1 2 3 4 5 6 7",
    [0, 0],
    "C D♭ D E♭ E F G♭ G A♭ A B♭ B",
    "Bright and settled. Home of the ii–V–I.",
    "Major (Ionian)",
  ),
  dorian: mode(
    "Dorian",
    "1 2 b3 4 5 6 b7",
    [6, 10],
    "C C♯ D E♭ E F F♯ G A♭ A B♭ B",
    "Minor with a bright 6th. Funk vamps and modal jazz.",
  ),
  phrygian: mode(
    "Phrygian",
    "1 b2 b3 4 5 b6 b7",
    [5, 8],
    PHRYGIAN_TONICS,
    "Minor with a dark ♭2. Tense vamps with a Spanish touch.",
  ),
  lydian: mode(
    "Lydian",
    "1 2 3 #4 5 6 7",
    [4, 7],
    "C D♭ D E♭ E F G♭ G A♭ A B♭ B",
    "Major with a floating ♯4. Dreamy, open vamps.",
  ),
  mixolydian: mode(
    "Mixolydian",
    "1 2 3 4 5 6 b7",
    [3, 5],
    "C D♭ D E♭ E F F♯ G A♭ A B♭ B",
    "Major with a ♭7. Funk, blues and soul grooves.",
  ),
  minor: mode(
    "minor",
    "1 2 b3 4 5 b6 b7",
    [2, 3],
    MINOR_TONICS,
    "Dark and calm. Soul, hip-hop and minor jazz.",
    "Minor (Aeolian)",
  ),
  locrian: mode(
    "Locrian",
    "1 b2 b3 4 b5 b6 b7",
    [1, 1],
    "C C♯ D D♯ E F F♯ G G♯ A A♯ B",
    "Unstable, because the 5th is lowered. Dark, uneasy riffs.",
  ),
  harmonicMinor: mode(
    "harmonic minor",
    "1 2 b3 4 5 b6 7",
    [2, 3],
    MINOR_TONICS,
    "Minor with a raised 7th. Strong V7♭9 to i.",
    "Harmonic minor",
  ),
  melodicMinor: mode(
    "melodic minor",
    "1 2 b3 4 5 6 7",
    [2, 3],
    MINOR_TONICS,
    "Minor with a raised 6th and 7th, up and down. Modern jazz minor.",
    "Melodic minor",
  ),
  harmonicMajor: mode(
    "harmonic major",
    "1 2 3 4 5 b6 7",
    [0, 0],
    "C D♭ D E♭ E F F♯ G A♭ A B♭ B",
    "Major with a ♭6. A bright home with a dark iv and V7♭9.",
    "Harmonic major",
  ),
  phrygianDominant: mode(
    "Phrygian dominant",
    "1 b2 3 4 5 b6 b7",
    [5, 8],
    PHRYGIAN_TONICS,
    "Major 3rd over a ♭2. Spanish and Middle Eastern color.",
  ),
  lydianDominant: mode(
    "Lydian dominant",
    "1 2 3 #4 5 6 b7",
    [3, 5],
    "C D♭ D E♭ E F F♯ G A♭ A B♭ B",
    "Dominant with a ♯11. Bright, edgy funk and fusion.",
  ),
} satisfies Record<string, ModeSpec>;
export type Mode = keyof typeof MODES;
export type Key = { tonic: number; mode: Mode };

export const MODE_GROUPS: [label: string, modes: Mode[]][] = [
  ["Church modes", ["major", "dorian", "phrygian", "lydian", "mixolydian", "minor", "locrian"]],
  [
    "Minor and altered scales",
    ["harmonicMinor", "melodicMinor", "harmonicMajor", "phrygianDominant", "lydianDominant"],
  ],
];
export const pickerLabel = (m: Mode) => {
  const { label, pickerLabel }: ModeSpec = MODES[m];
  return pickerLabel ?? label;
};
export const degreeName = (d: Degree) => d.replaceAll("b", "♭").replaceAll("#", "♯");

export function tonicNote(key: Key): Note {
  const name = MODES[key.mode].tonics[key.tonic];
  return { letter: LETTERS.indexOf(name[0]), alt: name[1] === "♭" ? -1 : name[1] === "♯" ? 1 : 0 };
}

export const keyName = (key: Key) => `${noteName(tonicNote(key))} ${MODES[key.mode].label}`;

export function keySignature(key: Key): { major: Note; alts: number[] } {
  const major = transpose(tonicNote(key), ...MODES[key.mode].signature);
  const alts: number[] = [];
  NATURAL.forEach((semitones, step) => {
    const n = transpose(major, step, semitones);
    alts[n.letter] = n.alt;
  });
  return { major, alts };
}

const COMMON_DEGREES = ["1", "b2", "2", "b3", "3", "4", "#4", "5", "b6", "6", "b7", "7"];
const PLAIN_DEGREE = /^(?:[1-7]|b[23567]|#[12456])$/;
export const DEGREE_PATTERN = /^(?:b{0,2}|#{0,2})[1-7]$/;

export function degreeSize(degree: Degree): [steps: number, semitones: number] {
  const step = Number(degree.at(-1)) - 1;
  const alt = (degree.length - 1) * (degree[0] === "b" ? -1 : 1);
  return [step, mod(NATURAL[step] + alt, 12)];
}

function toDegree(step: number, semitones: number): Degree {
  const alt = wrapAlt(semitones - NATURAL[step]);
  return Math.abs(alt) > 2 ? COMMON_DEGREES[semitones] : (alt < 0 ? "b" : "#").repeat(Math.abs(alt)) + (step + 1);
}

/** Keeps the letter that the interval asks for, so a chord that slides down to ♭7 is "b1" and not "7". */
export function moveDegree(degree: Degree, steps: number, semitones: number): Degree {
  const [s, semis] = degreeSize(degree);
  return toDegree(mod(s + steps, 7), mod(semis + semitones, 12));
}

export const degreeNote = (key: Key, degree: Degree) => transpose(tonicNote(key), ...degreeSize(degree));

const INTERVALS = {
  "1": [0, 0],
  b3: [2, 3],
  "3": [2, 4],
  "4": [3, 5],
  b5: [4, 6],
  "5": [4, 7],
  "#5": [4, 8],
  "6": [5, 9],
  bb7: [6, 9],
  b7: [6, 10],
  "7": [6, 11],
  b9: [1, 1],
  "9": [1, 2],
  "#9": [1, 3],
  "11": [3, 5],
  "#11": [3, 6],
  b13: [5, 8],
  "13": [5, 9],
} satisfies Record<string, [number, number]>;
export type Interval = keyof typeof INTERVALS;
export const intervalName = (i: Interval) => i.replaceAll("b", "♭").replaceAll("#", "♯");

export type Family = "maj" | "min" | "dom" | "sus" | "half-dim" | "dim";
type QualitySpec = {
  suffix: string;
  roman: string;
  spoken: string;
  family: Family;
  /** Tones on the staff. The root is always the separate bass note. */
  staff: Interval[];
  /** True when the chord has a perfect 5th that the voicing leaves out. */
  fifth: boolean;
};
const q = (
  suffix: string,
  roman: string,
  spoken: string,
  family: Family,
  staff: Interval[],
  fifth = true,
): QualitySpec => ({ suffix, roman, spoken, family, staff, fifth });

export const QUALITIES = {
  maj7: q("maj7", "maj7", "major 7", "maj", ["3", "7"]),
  maj9: q("maj9", "maj9", "major 9", "maj", ["3", "7", "9"]),
  "6/9": q("6/9", "6/9", "6 9", "maj", ["3", "6", "9"]),
  "maj7#11": q("maj7♯11", "maj7♯11", "major 7 sharp 11", "maj", ["3", "7", "#11"]),
  "maj9#11": q("maj9♯11", "maj9♯11", "major 9 sharp 11", "maj", ["3", "7", "9", "#11"]),
  "maj7#5": q("maj7♯5", "maj7♯5", "major 7 sharp 5", "maj", ["3", "#5", "7"], false),
  m7: q("m7", "7", "minor 7", "min", ["b3", "b7"]),
  m9: q("m9", "9", "minor 9", "min", ["b3", "b7", "9"]),
  m11: q("m11", "11", "minor 11", "min", ["b3", "b7", "9", "11"]),
  m7add11: q("m7add11", "7add11", "minor 7 add 11", "min", ["b3", "b7", "11"]),
  m13: q("m13", "13", "minor 13", "min", ["b3", "b7", "9", "13"]),
  "m6/9": q("m6/9", "6/9", "minor 6 9", "min", ["b3", "6", "9"]),
  mMaj7: q("m(maj7)", "(maj7)", "minor, major 7", "min", ["b3", "7"]),
  mMaj9: q("m(maj9)", "(maj9)", "minor, major 9", "min", ["b3", "7", "9"]),
  m7b5: q("m7♭5", "ø7", "minor 7 flat 5", "half-dim", ["b3", "b5", "b7"], false),
  m9b5: q("m9♭5", "ø9", "minor 9 flat 5", "half-dim", ["b3", "b5", "b7", "9"], false),
  m11b5: q("m11♭5", "ø11", "minor 11 flat 5", "half-dim", ["b3", "b5", "b7", "11"], false),
  dim7: q("dim7", "°7", "diminished 7", "dim", ["b3", "b5", "bb7"], false),
  "7": q("7", "7", "7", "dom", ["3", "b7"]),
  "9": q("9", "9", "9", "dom", ["3", "b7", "9"]),
  "13": q("13", "13", "13", "dom", ["3", "b7", "9", "13"]),
  "9#11": q("9♯11", "9♯11", "9 sharp 11", "dom", ["3", "b7", "9", "#11"]),
  "7#11": q("7♯11", "7♯11", "7 sharp 11", "dom", ["3", "b7", "#11"]),
  "9b13": q("9♭13", "9♭13", "9 flat 13", "dom", ["3", "b7", "9", "b13"]),
  "13b9": q("13♭9", "13♭9", "13 flat 9", "dom", ["3", "b7", "b9", "13"]),
  "7b9b13": q("7♭9♭13", "7♭9♭13", "7 flat 9 flat 13", "dom", ["3", "b7", "b9", "b13"]),
  "7b9": q("7♭9", "7♭9", "7 flat 9", "dom", ["3", "b7", "b9"]),
  "7#9": q("7♯9", "7♯9", "7 sharp 9", "dom", ["3", "b7", "#9"]),
  "7alt": q("7alt", "7alt", "7 altered", "dom", ["3", "b7", "#9", "b13"], false),
  "7sus4": q("7sus4", "7sus4", "7 suspended 4", "sus", ["4", "b7"]),
  "9sus4": q("9sus4", "9sus4", "9 suspended 4", "sus", ["4", "b7", "9"]),
  "13sus4": q("13sus4", "13sus4", "13 suspended 4", "sus", ["4", "b7", "9", "13"]),
  "7b9sus4": q("7♭9sus4", "7♭9sus4", "7 flat 9 suspended 4", "sus", ["4", "b7", "b9"]),
} satisfies Record<string, QualitySpec>;
export type Quality = keyof typeof QUALITIES;

export const familyOf = (c: Chord): Family => QUALITIES[c.quality].family;
export const isDominant = (c: Chord) => familyOf(c) === "dom" || familyOf(c) === "sus";
export const isDiminished = (c: Chord) => familyOf(c) === "dim" || familyOf(c) === "half-dim";
export const sameChord = (a?: Chord, b?: Chord) => !!a && !!b && a.quality === b.quality && rootMotion(a, b) === 0;

/** Respells the root when it, or a chord tone above it, is too hard to read: Edim7, not F♭dim7 with a triple flat. */
export function rootNote(key: Key, c: Chord): Note {
  const root = degreeNote(key, c.degree);
  const plain = PLAIN_DEGREE.test(c.degree) || !["C♭", "F♭", "E♯", "B♯"].includes(noteName(root));
  const readable =
    plain && Math.abs(root.alt) < 2 && allIntervals(c).every((i) => Math.abs(transpose(root, ...INTERVALS[i]).alt) < 3);
  return readable ? root : enharmonic(root);
}

/** The degree of a root at an interval from the root of this chord, as the staff shows it. */
export function degreeFrom(key: Key, c: Chord, steps: number, semitones: number): Degree {
  const root = rootNote(key, c);
  const tonic = tonicNote(key);
  const respelled = root.letter !== degreeNote(key, c.degree).letter;
  const shown = respelled
    ? toDegree(mod(root.letter - tonic.letter, 7), mod(pitchClass(root) - pitchClass(tonic), 12))
    : c.degree;
  return moveDegree(shown, steps, semitones);
}
export const chordNote = (key: Key, c: Chord, i: Interval) => transpose(rootNote(key, c), ...INTERVALS[i]);
export const chordName = (key: Key, c: Chord) => noteName(rootNote(key, c)) + QUALITIES[c.quality].suffix;
export const spokenName = (key: Key, c: Chord) => `${speak(noteName(rootNote(key, c)))} ${QUALITIES[c.quality].spoken}`;

export const staffIntervals = (c: Chord): Interval[] => QUALITIES[c.quality].staff;
export function allIntervals(c: Chord): Interval[] {
  const [third, ...rest] = staffIntervals(c);
  return QUALITIES[c.quality].fifth ? ["1", third, "5", ...rest] : ["1", third, ...rest];
}
export const chordTones = (key: Key, c: Chord) => allIntervals(c).map((i) => chordNote(key, c, i));

const ROMANS = ["I", "II", "III", "IV", "V", "VI", "VII"];
/**
 * Uses the common numeral for an unusual degree, so D♭9♯11 in D Dorian is VII9♯11 and not ♭I9♯11.
 * Besides ♯IV, only diminished chords have a sharp numeral: ♯i°7 passes up to ii.
 */
export function romanBase(c: Chord): string {
  const usual = isDiminished(c) ? PLAIN_DEGREE : /^(?:[1-7]|b[23567]|#4)$/;
  const degree = usual.test(c.degree) ? c.degree : COMMON_DEGREES[degreeSize(c.degree)[1]];
  const numeral = ROMANS[degreeSize(degree)[0]];
  const lower = familyOf(c) === "min" || isDiminished(c);
  return degreeName(degree.slice(0, -1)) + (lower ? numeral.toLowerCase() : numeral);
}
export const roman = (c: Chord) => romanBase(c) + QUALITIES[c.quality].roman;

/** Semitones of the chord tones above the tonic. */
export const semitonesInKey = (c: Chord) =>
  allIntervals(c).map((i) => mod(degreeSize(c.degree)[1] + INTERVALS[i][1], 12));
export const fitsScale = (c: Chord, scale: number[]) => semitonesInKey(c).every((s) => scale.includes(s));
/** Semitones from the root of a up to the root of b. */
export const rootMotion = (a: Chord, b: Chord) => mod(degreeSize(b.degree)[1] - degreeSize(a.degree)[1], 12);

/** The same chord written as a degree of another key. The pitch stays, the spelling may change. */
export function reKey(c: Chord, from: Key, to: Key): Chord {
  const [a, b] = [tonicNote(from), tonicNote(to)];
  return { degree: moveDegree(c.degree, a.letter - b.letter, pitchClass(a) - pitchClass(b)), quality: c.quality };
}
