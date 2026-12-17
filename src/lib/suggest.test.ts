import { describe, expect, it } from "vitest";
import {
  BORROW_SOURCES,
  contextFor,
  DIATONIC,
  GROUPS,
  keyOptions,
  roleSentences,
  type Suggestion,
  suggest,
} from "./suggest";
import {
  allIntervals,
  type Chord,
  chordName,
  chordNote,
  chordTones,
  type Degree,
  degreeNote,
  degreeSize,
  fitsScale,
  type Interval,
  isDiminished,
  type Key,
  keyName,
  type Mode,
  MODES,
  noteName,
  pitchClass,
  QUALITIES,
  type Quality,
  rootMotion,
  rootNote,
  semitonesInKey,
  transpose,
} from "./theory";

const C = (mode: Mode): Key => ({ tonic: 0, mode });
const chord = (degree: Degree, quality: Quality): Chord => ({ degree, quality });
const modes = Object.keys(MODES) as Mode[];
const find = (key: Key, list: Suggestion[], name: string) => list.find((s) => chordName(key, s.chord) === name);
const swap = (key: Key, previous: Chord, replaced: Chord, next: Chord) =>
  suggest(contextFor(key, [previous, replaced, next], "swap", 1));

describe("suggestions", () => {
  it("keeps the safe group inside the mode; only the minor V borrows the leading tone", () => {
    for (const mode of modes)
      for (const [degree, qualities] of DIATONIC[mode])
        for (const quality of qualities) {
          const harmonic = mode === "minor" && quality === "7b9";
          const scale = harmonic ? [0, 2, 3, 5, 7, 8, 11] : MODES[mode].scale;
          expect(fitsScale({ degree, quality }, scale), `${mode} ${degree} ${quality}`).toBe(true);
        }
  });

  it("offers each required technique with its Roman numeral", () => {
    const key = C("major");
    const add = suggest(contextFor(key, [chord("1", "maj9")], "add", 0));
    expect(find(key, add.safe, "Dm9")?.roman).toBe("ii9");
    expect(find(key, add.colorful, "Fm9")?.reason).toContain("Borrowed from C minor: brings in A♭ and E♭.");
    expect(find(key, add.colorful, "A7♭9")?.roman).toBe("V7♭9/ii");
    expect(find(key, add.colorful, "B♭9")?.reason).toContain("Backdoor dominant");
    expect(find(key, add.colorful, "C♯dim7")?.reason).toContain("Same notes as A7♭9 without its root");
    expect(find(key, add.spicy, "D♭9♯11")?.roman).toBe("♭II9♯11 (subV)");
    expect(find(key, add.spicy, "G7alt")?.reason).toContain("♯9 (A♯) and ♭13 (E♭)");
    expect(find(key, add.spicy, "Emaj9")?.reason).toContain("share only E");
  });

  it("uses both neighbours for a swap", () => {
    const key = C("major");
    const result = swap(key, chord("2", "m9"), chord("5", "13"), chord("1", "maj9"));
    expect(find(key, result.spicy, "D♭9♯11")?.reason).toContain("Tritone sub of the G13 it replaces");
    expect(find(key, result.colorful, "A7♭9")).toBeUndefined();
    const toDominant = swap(key, chord("1", "maj9"), chord("6", "m9"), chord("5", "13"));
    expect(find(key, toDominant.colorful, "D13")?.roman).toBe("V13/V");
    const toA7 = swap(key, chord("1", "maj9"), chord("3", "m7"), chord("6", "7b9"));
    expect(find(key, toA7.colorful, "Em7♭5")?.reason).toContain("ii–V pair with A7♭9");
  });

  it("gives Dorian and Mixolydian their own chords", () => {
    const dorian = suggest(contextFor(C("dorian"), [chord("1", "m9")], "add", 0));
    expect(chordName(C("dorian"), dorian.safe[0].chord)).toBe("F13");
    expect(find(C("dorian"), dorian.colorful, "Fm9")?.reason).toContain("Borrowed from C minor: brings in A♭.");
    const mixolydian = suggest(contextFor(C("mixolydian"), [chord("1", "13")], "add", 0));
    expect(find(C("mixolydian"), mixolydian.safe, "B♭maj9")).toBeDefined();
    expect(find(C("mixolydian"), mixolydian.safe, "Gm9")).toBeDefined();
    expect(find(C("mixolydian"), mixolydian.spicy, "C7♯9")).toBeDefined();
  });

  it("names only notes of the chord in a role, and only shared notes of the home chord", () => {
    const tones = (text: string) => [...text.matchAll(/\{([b#]?\d)\}/g)].map(([, d]) => degreeSize(d)[1]);
    for (const mode of modes) {
      const [[degree, [quality]]] = DIATONIC[mode];
      const home = semitonesInKey(chord(degree, quality));
      for (const [d, qualities, role] of DIATONIC[mode]) {
        expect(roleSentences(role, chord(d, qualities[0])).join(" "), `${mode} ${d}`).toBe(role);
        for (const q of qualities) {
          const sentences = roleSentences(role, chord(d, q));
          expect(sentences.length, `${mode} ${d} ${q}`).toBeGreaterThan(0);
          for (const sentence of sentences) {
            for (const t of tones(sentence)) expect(semitonesInKey(chord(d, q)), sentence).toContain(t);
            if (sentence.includes("with the home chord"))
              for (const t of tones(sentence)) expect(home, sentence).toContain(t);
          }
          const interval = {
            "3rd": ["3", "b3"],
            "5th": ["5", "b5"],
            "♯5": ["#5"],
            "major 7th": ["7"],
            "♭9": ["b9"],
            "♯11": ["#11"],
            "7th": ["b7"],
          };
          for (const [, name, d2] of sentences
            .join(" ")
            .matchAll(/[Ii]ts (3rd|5th|♯5|major 7th|♭9|♯11|7th)[^.{]*\{([b#]?\d)\}/g)) {
            const intervals = interval[name as keyof typeof interval] as Interval[];
            const found = allIntervals(chord(d, q)).filter((i) => intervals.includes(i));
            expect(
              found.map((i) => noteName(chordNote(C(mode), chord(d, q), i))),
              `${mode} ${d} ${q} ${name}`,
            ).toEqual([noteName(degreeNote(C(mode), d2))]);
          }
        }
      }
    }
  });

  it("starts each scale on its typical home chord", () => {
    const homes = Object.fromEntries(
      modes
        .map((m) => [m, suggest({ key: C(m) }).safe[0]])
        .map(([m, s]) => [m, chordName(C(m as Mode), (s as Suggestion).chord)]),
    );
    expect(homes).toEqual({
      major: "Cmaj9",
      dorian: "Cm9",
      phrygian: "Cm7",
      lydian: "Cmaj9♯11",
      mixolydian: "C13",
      minor: "Cm9",
      locrian: "Cm7♭5",
      harmonicMinor: "Cm(maj9)",
      melodicMinor: "Cm(maj9)",
      harmonicMajor: "Cmaj9",
      phrygianDominant: "C7♭9",
      lydianDominant: "C9♯11",
    });
  });

  it("takes every borrowed chord from the scale that it names", () => {
    for (const { mode, chords } of BORROW_SOURCES)
      for (const [degree, qualities] of chords)
        for (const quality of qualities)
          if (!(mode === "minor" && quality === "7b9"))
            expect(fitsScale({ degree, quality }, MODES[mode].scale), `${mode} ${degree} ${quality}`).toBe(true);
  });

  it("offers V7♭9 to the home chord in major, Dorian and Mixolydian", () => {
    for (const [mode, home] of [
      ["major", "maj9"],
      ["dorian", "m9"],
      ["mixolydian", "13"],
    ] as const) {
      const result = suggest({ key: C(mode), previous: chord("2", "m7"), next: chord("1", home) });
      expect(find(C(mode), result.colorful, "G7♭9")?.reason).toContain(
        "its 3rd B leads up a half step to C. The ♭9 A♭",
      );
    }
  });

  it.each([
    ["dorian", 2, "b7", "maj9", "D♭9♯11"],
    ["dorian", 2, "b3", "maj9", "G♭9♯11"],
    ["dorian", 4, "b7", "maj9", "E♭9♯11"],
    ["locrian", 11, "b2", "maj9", "D♭9♯11"],
  ] as const)("spells the tritone sub from its target: %s %i to %s %s is %s", (mode, tonic, degree, quality, name) => {
    const key = { mode, tonic };
    expect(find(key, suggest({ key, next: chord(degree, quality) }).spicy, name)?.reason).toContain("Tritone sub");
  });

  it.each([
    ["dorian", 2, "b3", "D♭maj9"],
    ["phrygian", 4, "b6", "E♭maj9"],
  ] as const)("spells the mediant from its anchor: %s %i after %s is %s", (mode, tonic, degree, name) => {
    const key = { mode, tonic };
    expect(find(key, suggest({ key, previous: chord(degree, "maj9") }).spicy, name)?.reason).toContain("mediant");
  });

  it("does not say the same thing twice", () => {
    const key: Key = { tonic: 10, mode: "phrygian" };
    const result = suggest({ key, next: chord("1", "m7") });
    expect(find(key, result.safe, "C♭maj9")?.reason).toBe(
      "Built on C♭, the Phrygian color note. Slides down a half step to B♭.",
    );
  });

  it(
    "states only true reasons with readable notes, in all scales, tonics and neighbour pairs",
    { timeout: 120_000 },
    () => {
      for (const mode of modes) {
        const chords = DIATONIC[mode].map(([degree, [quality]]) => chord(degree, quality));
        const extra = [
          chord("b2", "9#11"),
          chord("b1", "9#11"),
          chord("6", "7b9"),
          chord("4", "9sus4"),
          chord("#4", "dim7"),
        ];
        const neighbours = [undefined, ...chords, ...extra];
        neighbours.forEach((previous, p) =>
          neighbours.forEach((next, n) => {
            // One neighbour alone runs in all 12 tonics. Each pair runs in 3; together the pairs cover all 12.
            for (let tonic = previous && next ? (p + n) % 4 : 0; tonic < 12; tonic += previous && next ? 4 : 1) {
              const key = { tonic, mode };
              const result = suggest({ key, previous, next });
              for (const group of GROUPS) {
                for (const s of result[group]) check(key, s, previous, next);
                if (next?.quality !== "dim7") expect(result[group].length, `${mode} ${group}`).toBeGreaterThan(0);
              }
            }
          }),
        );
      }
    },
  );
});

const NUMERALS = ["I", "♭II", "II", "♭III", "III", "IV", "♯IV", "♭V", "V", "♭VI", "VI", "♭VII", "VII"];
const SHARP_NUMERALS = ["♯I", "♯II", "♯V", "♯VI"];
const NUMERAL = "([♭♯]*(?:VII|VI|IV|V|III|II|I))";
const SIZES = [0, 2, 4, 5, 7, 9, 11];
const ROMANS = ["I", "II", "III", "IV", "V", "VI", "VII"];
const numeralSize = (numeral: string) =>
  SIZES[ROMANS.indexOf(numeral.replace(/[♭♯]/g, ""))] + (numeral[0] === "♭" ? -1 : numeral[0] === "♯" ? 1 : 0);

/** "V7/ii" counts from ii. "VII9♯11 (subV/♭VII)" counts from the tonic, and its target is a half step lower. */
function checkNumeral(key: Key, c: Chord, text: string, context: string) {
  const find = (pattern: string) => text.match(new RegExp(pattern, "i"));
  const main = find(`^${NUMERAL}`)![1];
  const sub = find(`\\(subV(?:/${NUMERAL})?\\)$`);
  const base = find(`/${NUMERAL}$`)?.[1];
  const allowed = isDiminished(c) ? [...NUMERALS, ...SHARP_NUMERALS] : NUMERALS;
  const size = (numeral?: string) => (numeral ? numeralSize(numeral.toUpperCase()) : 0);
  const lower = QUALITIES[c.quality].family === "min" || isDiminished(c);
  const pitch = (12 + pitchClass(rootNote(key, c)) - key.tonic) % 12;
  expect(allowed, context).toContain(main.toUpperCase());
  for (const name of [sub?.[1], base]) if (name) expect(NUMERALS, context).toContain(name.toUpperCase());
  expect(main, context).toBe(lower ? main.toLowerCase() : main.toUpperCase());
  expect((size(main) + size(base) + 12) % 12, context).toBe(pitch);
  if (sub) expect((size(sub[1]) + 1) % 12, context).toBe(pitch);
}

/** The root must have the letter that the interval asks for, unless that name is hard to read. */
function checkSpelling(key: Key, c: Chord, from: Chord, steps: number, context: string) {
  const strict = transpose(rootNote(key, from), steps, rootMotion(from, c));
  const hard = Math.abs(strict.alt) > 1 || ["F♭", "C♭", "E♯", "B♯"].includes(noteName(strict));
  if (!hard) expect(noteName(rootNote(key, c)), context).toBe(noteName(strict));
  else expect(Math.abs(rootNote(key, c).alt), context).toBeLessThan(2);
}

function check(key: Key, { chord: c, reason, roman }: Suggestion, previous?: Chord, next?: Chord) {
  const context = `${chordName(key, c)} (${roman}): ${reason}`;
  const pcs = (x: Chord) => chordTones(key, x).map(pitchClass);
  const third = pitchClass(chordNote(key, c, "3"));
  const neighbour = (name: string) => [previous, next].find((n) => n && chordName(key, n) === name)!;
  checkNumeral(key, c, roman, context);
  for (const n of chordTones(key, c)) expect(Math.abs(n.alt), context).toBeLessThanOrEqual(2);
  expect(reason).not.toMatch(/undefined|NaN|\{/);

  for (const [, notes, other] of reason.matchAll(/Shares ([^.]+) with ([A-G][^.]*)\./g)) {
    const theirs = chordTones(key, neighbour(other)).map(noteName);
    for (const n of notes.split(/, | and /)) {
      expect(theirs, context).toContain(n);
      expect(chordTones(key, c).map(noteName), context).toContain(n);
    }
  }
  if (next && /Secondary dominant|Altered dominant|The ♭9 \S+ makes/.test(reason)) {
    expect(rootMotion(c, next), context).toBe(5);
    expect((third + 1) % 12, context).toBe(pitchClass(rootNote(key, next)));
  }
  if (reason.startsWith("Tritone sub")) {
    if (next) expect(rootMotion(c, next), context).toBe(11);
    const [, a, b] = reason.match(/same tritone (\S+) and ([^.]+)\./)!;
    const original = [pitchClass(chordNote(key, c, "b7")), third];
    expect([a, b].map(parseNote), context).toEqual(original);
  }
  if (reason.startsWith("Backdoor") && next) expect(rootMotion(c, next), context).toBe(2);
  if (reason.startsWith("Passing")) {
    const up = reason.includes("step up");
    expect(rootMotion(previous!, c), context).toBe(up ? 1 : 11);
    if (next) expect(rootMotion(c, next), context).toBe(up ? 1 : 11);
    const dominant = reason.match(/Same notes as ([A-G][♭♯]*)7♭9/)?.[1];
    if (dominant) {
      const root = parseNote(dominant);
      expect(pcs(c).sort(), context).toEqual([4, 7, 10, 1].map((i) => (root + i) % 12).sort());
    }
  }
  if (next && reason.startsWith("Tritone sub")) checkSpelling(key, c, next, 1, context);
  if (next && /Secondary dominant|Altered dominant|The ♭9 \S+ makes|ii–V pair/.test(reason))
    checkSpelling(key, c, next, 4, context);
  if (reason.startsWith("Passing")) checkSpelling(key, c, previous!, 0, context);
  if (reason.startsWith("Side-slip")) checkSpelling(key, c, previous!, 1, context);
  if (reason.startsWith("Chromatic mediant")) {
    const anchor = (previous ?? next)!;
    checkSpelling(key, c, anchor, rootMotion(anchor, c) < 6 ? 2 : 5, context);
  }
  const borrowed = reason.match(/orrowed from \S+ ([^:]+): brings in ([^.]+)\./);
  if (borrowed) {
    const home = MODES[key.mode].scale.map((s) => (s + key.tonic) % 12);
    for (const n of borrowed[2].split(/, | and /)) {
      expect(home, context).not.toContain(parseNote(n));
      expect(pcs(c), context).toContain(parseNote(n));
    }
  }
}

function parseNote(name: string): number {
  const alt = [...name.slice(1)].reduce((sum, a) => sum + (a === "♭" ? -1 : 1), 0);
  return pitchClass({ letter: "CDEFGAB".indexOf(name[0]), alt });
}

describe("keys for a new part", () => {
  const names = (key: Key) => {
    const options = keyOptions(key);
    return GROUPS.map((group) => options[group].map((o) => keyName(o.key)));
  };

  it.each([
    [
      C("major"),
      ["G major", "F major", "A minor", "C Mixolydian", "E minor"],
      ["C minor", "D major"],
      ["E major", "A♭ major", "G♭ major", "D♭ major"],
    ],
    [
      { tonic: 9, mode: "minor" } as Key,
      ["E minor", "D minor", "C major", "A Dorian", "F major"],
      ["A major", "B minor"],
      ["C♯ minor", "F minor", "E♭ minor", "B♭ minor"],
    ],
    [
      { tonic: 2, mode: "dorian" } as Key,
      ["A Dorian", "G Dorian", "C major", "D minor"],
      ["D major", "B♭ major", "E Dorian"],
      ["F♯ Dorian", "B♭ Dorian", "A♭ Dorian", "E♭ Dorian"],
    ],
  ])("follows the circle of fifths from %o", (key, ...expected) => {
    expect(names(key)).toEqual(expected);
  });

  it("explains each key with facts", () => {
    const [dominant] = keyOptions(C("major")).safe;
    expect(dominant.reason).toBe("The classic lift. One note changes. The home chords share G.");
  });

  const far = ["A bold jump", "A bold drop", "As far as it goes", "The pop key change"];
  const isFar = (reason: string) => far.some((text) => reason.startsWith(text));

  it("offers every group for every key, sorted by changed notes, never the main key and never one key twice", () => {
    const changed = (reason: string) => {
      const word = reason.match(/(\w+) notes? changes?\./)?.[1];
      return word ? ["One", "Two", "Three", "Four", "Five", "Six", "Seven"].indexOf(word) + 1 : 0;
    };
    const ranges = { safe: [0, 1], colorful: [2, 3], spicy: [4, 7] };
    for (const mode of modes)
      for (let tonic = 0; tonic < 12; tonic++) {
        const main = { tonic, mode };
        const options = keyOptions(main);
        const all = GROUPS.flatMap((group) => options[group].map((o) => keyName(o.key)));
        expect(all).not.toContain(keyName(main));
        expect(new Set(all).size).toBe(all.length);
        for (const group of GROUPS) {
          expect(options[group].length, `${keyName(main)} ${group}`).toBeGreaterThan(0);
          for (const { key, reason } of options[group]) {
            const [min, max] = ranges[group];
            if (!isFar(reason))
              expect(changed(reason), `${keyName(main)} → ${keyName(key)}`).toBeGreaterThanOrEqual(min);
            expect(changed(reason), `${keyName(main)} → ${keyName(key)}`).toBeLessThanOrEqual(max);
          }
        }
      }
  });

  it("never puts a far move below Spicy", () => {
    for (const mode of modes)
      for (let tonic = 0; tonic < 12; tonic++) {
        const options = keyOptions({ tonic, mode });
        for (const group of ["safe", "colorful"] as const)
          for (const { key, reason } of options[group]) expect(isFar(reason), keyName(key)).toBe(false);
        expect(options.spicy.filter((o) => isFar(o.reason)).length, keyName({ tonic, mode })).toBeGreaterThan(0);
      }
  });
});
