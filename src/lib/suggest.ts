import {
  chordName,
  chordNote,
  chordTones,
  degreeNote,
  degreeSize,
  type Chord,
  type Degree,
  type Family,
  familyOf,
  fitsScale,
  type Interval,
  intervalName,
  isDiminished,
  isDominant,
  type Key,
  keyName,
  type Mode,
  MODE_GROUPS,
  MODES,
  degreeFrom,
  noteName,
  pitchClass,
  type Quality,
  QUALITIES,
  roman,
  romanBase,
  rootMotion,
  rootNote,
  sameChord,
  semitonesInKey,
  staffIntervals,
  tonicNote,
} from "./theory";

export const GROUPS = ["safe", "colorful", "spicy"] as const;
export type Group = (typeof GROUPS)[number];
export type Suggestion = { chord: Chord; roman: string; reason: string };
export type Action = "add" | "swap";

type Device =
  | "diatonic"
  | "variant"
  | "borrowed"
  | "backdoor"
  | "secondary"
  | "related-ii"
  | "diminished"
  | "tritone-sub"
  | "altered"
  | "mediant"
  | "side-slip"
  | "blues";
type Candidate = Suggestion & {
  group: Group;
  device: Device;
  weight: number;
  /** The reason already explains the step from the previous or to the next chord. */
  explains?: ("previous" | "next")[];
};
type Context = { key: Key; previous?: Chord; next?: Chord; replaced?: Chord };

type DiatonicEntry = [degree: Degree, qualities: Quality[], role: string];

/**
 * The first entry holds the home chord. "{b3}" stands for the spelled note on that degree and must be in the chord;
 * a sentence is left out for a quality without that note. "{>1}" names a note that the chord points to.
 */
export const DIATONIC: Record<Mode, DiatonicEntry[]> = {
  major: [
    ["1", ["maj9", "6/9", "maj7"], "Home chord of {key}."],
    ["2", ["m9", "m11", "m7"], "Subdominant: prepares the V chord."],
    ["3", ["m7", "m7add11"], "Stands in for the home chord. Shares {3}, {5} and {7} with the home chord."],
    ["4", ["maj9", "maj7#11", "6/9"], "Subdominant: moves away from home."],
    ["5", ["13", "9sus4", "9", "13sus4"], "Dominant: pulls back to {>1}."],
    ["6", ["m9", "m11", "m7"], "Relative minor. Shares {1}, {3} and {5} with the home chord."],
    ["7", ["m7b5", "m11b5"], "Dominant sound without the root {>5}: pulls to {>1}."],
  ],
  dorian: [
    ["1", ["m9", "m13", "m11", "m6/9"], "Home chord of {key}."],
    ["2", ["m7", "m7add11"], "A whole step above home. Its 5th {6} is the Dorian color note."],
    ["b3", ["maj9", "maj7#11"], "Shares {b3}, {5} and {b7} with the home chord."],
    ["4", ["13", "9", "9sus4"], "The Dorian IV: it does not need to resolve. Its 3rd {6} is the Dorian color note."],
    ["5", ["m9", "m7"], "Minor v: no leading tone, so the groove stays modal."],
    ["6", ["m7b5", "m11b5"], "Built on {6}, the Dorian color note. Shares {1}, {b3} and {5} with the home chord."],
    ["b7", ["maj9", "6/9"], "A whole step below home. Its major 7th {6} is the Dorian color note."],
  ],
  phrygian: [
    ["1", ["m7", "m7add11"], "Home chord of {key}."],
    ["1", ["7b9sus4"], "Suspended home chord. Its ♭9 {b2} is the Phrygian color note."],
    ["b2", ["maj9", "maj7#11", "6/9"], "Built on {b2}, the Phrygian color note. Slides down a half step to {>1}."],
    ["b3", ["9", "13"], "Dominant-type chord a minor third above home. Its 7th {b2} is the Phrygian color note."],
    ["4", ["m9", "m11"], "Minor chord a fourth above home."],
    ["5", ["m7b5", "m11b5"], "No dominant pull, because its 5th is lowered to {b2}."],
    ["b6", ["maj9", "6/9"], "Major chord a major third below home. Shares {1}, {b3} and {5} with the home chord."],
    ["b7", ["m9", "m11"], "Minor chord a whole step below home. Its 3rd {b2} is the Phrygian color note."],
  ],
  lydian: [
    ["1", ["maj9#11", "maj7#11", "maj9", "6/9"], "Home chord of {key}. Its ♯11 {#4} is the Lydian color note."],
    ["2", ["9", "13"], "Major chord a whole step above home. Its 3rd {#4} is the Lydian color note."],
    ["3", ["m9", "m7", "m11"], "Shares {3}, {5} and {7} with the home chord."],
    ["#4", ["m7b5", "m11b5"], "Built on {#4}, the Lydian color note. Shares {1} and {3} with the home chord."],
    [
      "5",
      ["maj9", "6/9"],
      "Major chord a fifth above home, without a dominant pull. Its major 7th {#4} is the Lydian color note.",
    ],
    ["6", ["m9", "m11", "m13"], "Shares {1}, {3} and {5} with the home chord."],
    ["7", ["m7", "m7add11"], "Minor chord a half step below home. Its 5th {#4} is the Lydian color note."],
  ],
  mixolydian: [
    ["1", ["13", "9", "9sus4", "13sus4"], "Home chord of {key}: it does not need to resolve."],
    ["2", ["m9", "m7"], "Minor chord a whole step above home."],
    ["3", ["m7b5", "m11b5"], "Shares {3}, {5} and {b7} with the home chord."],
    ["4", ["maj9", "6/9"], "Subdominant: major chord a fourth above home."],
    ["5", ["m9", "m11"], "Minor v: its 3rd {b7} is the Mixolydian color note."],
    ["6", ["m7", "m7add11"], "Shares {1}, {3} and {5} with the home chord."],
    ["b7", ["maj9", "6/9", "maj7#11"], "Built on {b7}, the Mixolydian color note."],
  ],
  minor: [
    ["1", ["m9", "m11", "m7"], "Home chord of {key}."],
    ["2", ["m7b5", "m11b5"], "Prepares the V chord in minor."],
    ["b3", ["maj9", "6/9"], "Relative major. Shares {b3}, {5} and {b7} with the home chord."],
    ["4", ["m9", "m11", "m7"], "Subdominant: moves away from home and stays dark."],
    ["5", ["7b9"], "Dominant of {key}. Its 3rd {7} is the raised leading tone from harmonic minor."],
    ["5", ["m7", "7b9sus4"], "Dominant without the leading tone: a softer pull to {>1}."],
    ["b6", ["maj9", "maj7#11"], "Shares {1}, {b3} and {5} with the home chord."],
    ["b7", ["13", "9", "9sus4"], "Dominant of the relative major {>b3}."],
  ],
  locrian: [
    ["1", ["m7b5", "m11b5"], "Home chord of {key}: unstable, because its 5th is lowered to {b5}."],
    ["b2", ["maj9", "6/9"], "Major chord a half step above home. Slides down to {>1}."],
    ["b3", ["m9", "m11"], "Minor chord a minor third above home. Its 3rd {b5} is the Locrian color note."],
    ["4", ["m7", "m7add11"], "Minor chord a fourth above home. Shares {1} and {b3} with the home chord."],
    ["b5", ["maj9", "maj7#11", "6/9"], "Built on {b5}, the Locrian color note, a tritone from home."],
    ["b6", ["13", "9"], "Dominant-type chord a major third below home. Shares {1}, {b3} and {b5} with the home chord."],
    ["b7", ["m9", "m11"], "Minor chord a whole step below home."],
  ],
  harmonicMinor: [
    ["1", ["mMaj9", "mMaj7"], "Home chord of {key}. Its major 7th {7} is the raised leading tone."],
    ["2", ["m7b5", "m11b5"], "Prepares the V chord in minor."],
    ["b3", ["maj7#5"], "Its ♯5 {7} is the raised leading tone. Shares {b3}, {5} and {7} with the home chord."],
    ["4", ["m9", "m7"], "Subdominant: moves away from home and stays dark."],
    ["5", ["7b9b13", "7b9"], "Dominant of {key}. Its 3rd {7} leads up a half step to {>1}."],
    ["b6", ["maj7#11", "maj7"], "A half step above the V chord. Shares {1}, {b3} and {5} with the home chord."],
    ["7", ["dim7"], "Same notes as {>5}7♭9 without its root: pulls to {>1}."],
  ],
  melodicMinor: [
    ["1", ["mMaj9", "m6/9", "mMaj7"], "Home chord of {key}. Its major 7th {7} gives the melodic minor color."],
    ["2", ["m7", "m7add11"], "Minor chord a whole step above home. Its 5th is the raised 6th {6}."],
    ["2", ["7b9sus4"], "Suspended chord a whole step above home. Its ♭9 is {b3}."],
    ["b3", ["maj7#5"], "Its ♯5 {7} is the raised leading tone. Shares {b3}, {5} and {7} with the home chord."],
    ["4", ["9#11", "13", "9"], "Dominant-type IV: it does not need to resolve. Its 3rd is the raised 6th {6}."],
    ["5", ["9", "9b13", "9sus4"], "Dominant of {key}. Its 3rd {7} leads up a half step to {>1}."],
    ["6", ["m7b5", "m9b5"], "Built on the raised 6th {6}. Shares {1}, {b3} and {5} with the home chord."],
    ["7", ["m7b5"], "Same notes as {>5}9 without its root: pulls to {>1}."],
  ],
  harmonicMajor: [
    ["1", ["maj9", "maj7"], "Home chord of {key}."],
    ["2", ["m7b5", "m9b5"], "Prepares the V chord. Its 5th {b6} is the harmonic major color note."],
    ["3", ["m7"], "Shares {3}, {5} and {7} with the home chord."],
    [
      "4",
      ["mMaj9", "m6/9", "mMaj7"],
      "Minor subdominant in a major key. Its 3rd {b6} is the harmonic major color note.",
    ],
    ["5", ["13b9", "7b9"], "Dominant of {key}. Its 3rd {7} leads up a half step to {>1}. Its ♭9 is {b6}."],
    ["b6", ["maj7#5"], "Built on {b6}, the harmonic major color note. Shares {1}, {3} and {5} with the home chord."],
    ["7", ["dim7"], "Same notes as {>5}7♭9 without its root: pulls to {>1}."],
  ],
  phrygianDominant: [
    [
      "1",
      ["7b9", "7b9b13"],
      "Home chord of {key}: it does not need to resolve. Its ♭9 {b2} over the major 3rd {3} gives the Spanish color.",
    ],
    ["1", ["7b9sus4"], "Suspended home chord."],
    ["b2", ["maj7#11", "maj7"], "Major chord a half step above home. Slides down to {>1}."],
    ["3", ["dim7"], "Home chord without its root. Shares {3}, {5}, {b7} and {b2} with the home chord."],
    ["4", ["mMaj9", "mMaj7"], "Minor chord a fourth above home. Its major 7th is {3}."],
    ["5", ["m7b5", "m11b5"], "No dominant pull, because its 5th is lowered to {b2}."],
    ["b6", ["maj7#5"], "Shares {1}, {3} and {5} with the home chord."],
    ["b7", ["m9", "m7"], "Minor chord a whole step below home. Its 3rd is {b2}."],
  ],
  lydianDominant: [
    [
      "1",
      ["9#11", "7#11", "13", "9"],
      "Home chord of {key}: it does not need to resolve. Its ♯11 {#4} gives the Lydian color.",
    ],
    ["2", ["9", "9b13"], "Major chord a whole step above home. Its 3rd {#4} gives the Lydian color."],
    ["3", ["m7b5", "m9b5"], "Shares {3}, {5} and {b7} with the home chord."],
    ["#4", ["m7b5"], "Built on {#4}, the Lydian color note. Shares {1} and {3} with the home chord."],
    ["5", ["mMaj9", "m6/9"], "Minor v: no dominant pull. Its major 7th {#4} gives the Lydian color."],
    ["6", ["m7", "m7add11"], "Shares {1}, {3} and {5} with the home chord."],
    ["b7", ["maj7#5"], "Built on {b7}, a whole step below home. Its ♯5 {#4} gives the Lydian color."],
  ],
};

/** Scales where a V chord leads home. In the others a vamp keeps the color, so dominants rank lower. */
const TONAL: Mode[] = ["major", "minor", "harmonicMinor", "melodicMinor", "harmonicMajor"];
const isModal = (key: Key) => !TONAL.includes(key.mode);

type Source = { mode: Mode; chords: [Degree, Quality[]][] };
const wholeScale = (mode: Mode): Source => ({
  mode,
  chords: DIATONIC[mode].map(([degree, qualities]) => [degree, qualities.slice(0, 3)]),
});
/** Common sources of modal interchange, the most common ones first. */
export const BORROW_SOURCES: Source[] = [
  wholeScale("minor"),
  wholeScale("dorian"),
  wholeScale("mixolydian"),
  wholeScale("major"),
  {
    mode: "phrygian",
    chords: [
      ["b2", ["maj9", "maj7#11"]],
      ["b7", ["m9"]],
    ],
  },
  {
    mode: "lydian",
    chords: [
      ["1", ["maj9#11"]],
      ["2", ["9"]],
      ["#4", ["m7b5"]],
    ],
  },
  {
    mode: "harmonicMinor",
    chords: [
      ["5", ["7b9b13"]],
      ["7", ["dim7"]],
      ["b6", ["maj7#11"]],
    ],
  },
  {
    mode: "melodicMinor",
    chords: [
      ["1", ["mMaj9"]],
      ["4", ["9#11"]],
      ["b3", ["maj7#5"]],
    ],
  },
  {
    mode: "harmonicMajor",
    chords: [
      ["4", ["mMaj9"]],
      ["5", ["13b9"]],
    ],
  },
  { mode: "lydianDominant", chords: [["1", ["9#11"]]] },
];

const VARIANTS: Partial<Record<Family, Quality[]>> = {
  maj: ["maj9", "6/9", "maj7#11", "maj9#11", "maj7"],
  min: ["m9", "m11", "m7add11", "m13", "m6/9", "m7"],
  dom: ["13", "9", "9#11", "9sus4", "13sus4", "7b9", "13b9", "7b9b13", "9b13", "7"],
  sus: ["13", "9", "9sus4", "13sus4", "7b9", "7sus4"],
};

const list = (items: string[]) =>
  items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

const STEP_NAMES: Record<number, string> = {
  1: "up a half step",
  2: "up a whole step",
  3: "up a minor third",
  4: "up a major third",
  6: "by a tritone",
  7: "down a fourth",
  8: "down a major third",
  9: "down a minor third",
  10: "down a whole step",
};

function sharedTones(key: Key, a: Chord, b: Chord): string[] {
  const names = chordTones(key, a).map(noteName);
  return chordTones(key, b)
    .map(noteName)
    .filter((n) => names.includes(n));
}

function describeMotion(key: Key, from: Chord, to: Chord, view: "previous" | "next"): string {
  const other = chordName(key, view === "previous" ? from : to);
  const motion = rootMotion(from, to);
  const arrives = view === "next";
  if (motion === 5 && isDominant(from))
    return arrives ? `Resolves down a fifth to ${other}.` : `Resolves ${other} down a fifth.`;
  if (motion === 5) return arrives ? `The root falls a fifth to ${other}.` : `The root falls a fifth from ${other}.`;
  if (motion === 11) return `The root slides down a half step ${arrives ? "to" : "from"} ${other}.`;
  if (motion === 0) return `Same root as ${other}.`;
  const shared = sharedTones(key, from, to);
  if (shared.length > 1) return `Shares ${list(shared)} with ${other}.`;
  return `The root moves ${STEP_NAMES[motion]} ${arrives ? "to" : "from"} ${other}.`;
}

const MOTION_SCORE = [-1.5, 1.2, 1.5, 1, 1, 3, -0.5, 0.8, 1, 1.5, 1.2, 1];

/** The sentences of a role that are true for this chord. */
export function roleSentences(role: string, chord: Chord): string[] {
  const tones = semitonesInKey(chord);
  return role
    .split(/(?<=\.) /)
    .filter((sentence) => [...sentence.matchAll(/\{([b#]?\d)\}/g)].every(([, d]) => tones.includes(degreeSize(d)[1])));
}

function diatonic({ key }: Context): Candidate[] {
  return DIATONIC[key.mode].flatMap(([degree, qualities, role]) =>
    qualities.map((quality, i) => {
      const chord = { degree, quality };
      const text = roleSentences(role, chord)
        .join(" ")
        .replace("{key}", keyName(key))
        .replace(/\{>?([b#]?\d)\}/g, (_, d: Degree) => noteName(degreeNote(key, d)));
      const sus = staffIntervals(chord).includes("4")
        ? ` The 4th ${noteName(chordNote(key, chord, "4"))} replaces the 3rd.`
        : "";
      return {
        chord,
        roman: roman(chord),
        reason: text + sus,
        group: "safe" as const,
        device: "diatonic" as const,
        weight: i === 0 ? 2 : 1 - i * 0.2,
      };
    }),
  );
}

function variants({ key, replaced }: Context): Candidate[] {
  if (!replaced) return [];
  const scale = MODES[key.mode].scale;
  const allowed = [...scale, ...semitonesInKey(replaced)];
  return (VARIANTS[familyOf(replaced)] ?? [])
    .map((quality) => ({ degree: replaced.degree, quality }))
    .filter((chord) => fitsScale(chord, allowed))
    .map((chord) => {
      const plain: Interval[] = ["3", "b3", "7", "b7"];
      const colors = staffIntervals(chord)
        .filter((i) => !plain.includes(i))
        .map((i) => `${intervalName(i)} (${noteName(chordNote(key, chord, i))})`);
      return {
        chord,
        roman: roman(chord),
        reason: colors.length
          ? `Same root as ${chordName(key, replaced)} in another color: ${list(colors)}.`
          : `Same root as ${chordName(key, replaced)}, reduced to the 3rd and the 7th.`,
        group: fitsScale(chord, scale) ? ("safe" as const) : ("colorful" as const),
        device: "variant" as const,
        weight: 1.5,
        explains: ["previous"],
      };
    });
}

function borrowed({ key, next }: Context): Candidate[] {
  const home = MODES[key.mode].scale;
  const tonic = noteName(tonicNote(key));
  return BORROW_SOURCES.flatMap((source, rank) =>
    source.chords.flatMap(([degree, qualities]) =>
      qualities
        .map((quality) => ({ degree, quality }))
        .filter((chord) => fitsScale(chord, MODES[source.mode].scale) && !fitsScale(chord, home))
        .map((chord, i): Candidate => {
          const semitones = semitonesInKey(chord);
          const foreign = chordTones(key, chord).filter((_, t) => !home.includes(semitones[t]));
          const origin = `orrowed from ${tonic} ${MODES[source.mode].label}`;
          const backdoor =
            degree === "b7" &&
            familyOf(chord) === "dom" &&
            home.includes(4) &&
            !home.includes(1) &&
            (!next || (next.degree === "1" && ["maj", "dom", "sus"].includes(familyOf(next))));
          return {
            chord,
            roman: roman(chord),
            reason: backdoor
              ? `Backdoor dominant, b${origin}: resolves up a whole step to ${next ? chordName(key, next) : tonic}.`
              : `B${origin}: brings in ${list(foreign.map(noteName))}.`,
            group: "colorful",
            device: backdoor ? "backdoor" : "borrowed",
            weight: (backdoor ? 3.5 : 2) - rank * 0.12 - i * 0.6,
            explains: backdoor ? ["next"] : [],
          };
        }),
    ),
  );
}

function targets({ key, next }: Context): Chord[] {
  if (next) return familyOf(next) === "dim" ? [] : [next];
  const seen = new Set<Degree>();
  return DIATONIC[key.mode]
    .map(([degree, [quality]]) => ({ degree, quality }))
    .filter((c) => !isDiminished(c) && !seen.has(c.degree) && seen.add(c.degree));
}

function dominants(context: Context): Candidate[] {
  const { key, next, replaced } = context;
  return targets(context).flatMap((target) => {
    const result: Candidate[] = [];
    const toTonic = target.degree === "1";
    const targetName = chordName(key, target);
    const suffix = toTonic ? "" : `/${romanBase(target)}`;
    const goThere = next ? "" : ` Go to ${targetName} next.`;
    const urgency = next ? 2.5 : isModal(key) ? -1 : 0;
    const v = degreeFrom(key, target, 4, 7);
    const plain: Chord = { degree: v, quality: "7" };
    const third = noteName(chordNote(key, plain, "3"));

    if (!toTonic) {
      const dark = familyOf(target) === "min" || familyOf(target) === "half-dim";
      (dark ? (["7b9"] as const) : (["13", "9"] as const)).forEach((quality, i) =>
        result.push({
          chord: { degree: v, quality },
          roman: `V${QUALITIES[quality].roman}${suffix}`,
          reason: `Secondary dominant of ${targetName}: its 3rd ${third} leads up a half step to ${noteName(rootNote(key, target))}.${goThere}`,
          group: "colorful",
          device: "secondary",
          weight: 1.6 + urgency - i * 0.6,
          explains: ["next"],
        }),
      );
    }

    if (toTonic) {
      const chord: Chord = { degree: v, quality: "7b9" };
      result.push({
        chord,
        roman: "V7♭9",
        reason: `Dominant of ${targetName}: its 3rd ${third} leads up a half step to ${noteName(rootNote(key, target))}. The ♭9 ${noteName(chordNote(key, chord, "b9"))} makes the pull darker.${goThere}`,
        group: "colorful",
        device: "secondary",
        weight: 1.8 + urgency,
        explains: ["next"],
      });
    }

    if (toTonic || next)
      (["7alt", "7#9"] as const).forEach((quality, i) => {
        const chord = { degree: v, quality };
        const tensions = staffIntervals(chord)
          .filter((t) => t.startsWith("#") || t.startsWith("b1"))
          .map((t) => `${intervalName(t)} (${noteName(chordNote(key, chord, t))})`);
        result.push({
          chord,
          roman: `V${QUALITIES[quality].roman}${suffix}`,
          reason: `Altered dominant of ${targetName}: ${list(tensions)} ${tensions.length > 1 ? "add" : "adds"} tension before the resolution.${goThere}`,
          group: "spicy",
          device: "altered",
          weight: 2.2 + urgency - i * 0.6,
          explains: ["next"],
        });
      });

    const original =
      replaced && next && familyOf(replaced) === "dom" && rootMotion(replaced, next) === 5
        ? `the ${chordName(key, replaced)} it replaces`
        : chordName(key, plain);
    (["9#11", "13"] as const).forEach((quality, i) => {
      const chord: Chord = { degree: degreeFrom(key, target, 1, 1), quality };
      result.push({
        chord,
        roman: `${roman(chord)} (subV${suffix})`,
        reason: `Tritone sub of ${original}: same tritone ${third} and ${noteName(chordNote(key, plain, "b7"))}. The root ${next ? "slides" : "wants to slide"} down a half step to ${targetName}.`,
        group: "spicy",
        device: "tritone-sub",
        weight: (toTonic ? 2.6 : 0.4) + urgency - i * 0.8,
        explains: ["next"],
      });
    });
    return result;
  });
}

function relatedTwo({ key, next }: Context): Candidate[] {
  if (!next || !isDominant(next)) return [];
  const dark = staffIntervals(next).some((i) => i === "b9" || i === "b13");
  const chord: Chord = { degree: degreeFrom(key, next, 4, 7), quality: dark ? "m7b5" : "m9" };
  const goal: Chord = { degree: degreeFrom(key, next, 3, 5), quality: dark ? "m7" : "maj7" };
  return [
    {
      chord,
      roman: `ii${QUALITIES[chord.quality].roman}${goal.degree === "1" ? "" : `/${romanBase(goal)}`}`,
      reason: `Forms a ii–V pair with ${chordName(key, next)}: the root falls a fifth.`,
      group: "colorful",
      device: "related-ii",
      weight: 2.1,
      explains: ["next"],
    },
  ];
}

function passingDiminished({ key, previous, next }: Context): Candidate[] {
  if (!previous || isDiminished(previous)) return [];
  const result: Candidate[] = [];
  const from = noteName(rootNote(key, previous));
  const at = (motion: number) => (next ? [next] : targets({ key })).find((c) => rootMotion(previous, c) === motion);
  const push = (target: Chord, alteration: number, direction: string) => {
    const dominant: Chord = { degree: degreeFrom(key, target, 4, 7), quality: "7b9" };
    const chord: Chord = { degree: degreeFrom(key, previous, 0, alteration), quality: "dim7" };
    const rootless = alteration > 0 ? ` Same notes as ${chordName(key, dominant)} without its root.` : "";
    result.push({
      chord,
      roman: roman(chord),
      reason: `Passing diminished: fills the step ${direction} from ${from} to ${noteName(rootNote(key, target))}.${rootless}${next ? "" : ` Go to ${chordName(key, target)} next.`}`,
      group: "colorful",
      device: "diminished",
      weight: !next ? 2.2 : alteration > 0 || previous.degree === "3" ? 4.5 : 2,
      explains: ["previous", "next"],
    });
  };
  const above = at(2);
  if (above) push(above, 1, "up");
  const below = at(10);
  if (below && (next || previous.degree === "3")) push(below, -1, "down");
  return result;
}

const MEDIANTS: [steps: number, semitones: number][] = [
  [2, 4],
  [2, 3],
  [5, 8],
  [5, 9],
];

function mediants({ key, previous, next }: Context): Candidate[] {
  const anchor = previous ?? next;
  if (!anchor || !QUALITIES[anchor.quality].fifth || familyOf(anchor) === "sus") return [];
  const third = familyOf(anchor) === "min" ? 3 : 4;
  return MEDIANTS.map(([steps, semitones]) => ({
    motion: semitones,
    chord: { degree: degreeFrom(key, anchor, steps, semitones), quality: anchor.quality },
  }))
    .filter(({ chord }) => !fitsScale(chord, MODES[key.mode].scale))
    .map(({ chord, motion }): Candidate => {
      const root = pitchClass(rootNote(key, chord));
      const triad = [root, (root + third) % 12, (root + 7) % 12];
      const common = (["1", third === 3 ? "b3" : "3", "5"] as const)
        .map((i) => chordNote(key, anchor, i))
        .find((n) => triad.includes(pitchClass(n)))!;
      return {
        chord,
        roman: roman(chord),
        reason: `Chromatic mediant of ${chordName(key, anchor)}: same chord type, root ${STEP_NAMES[motion]}${previous ? "" : " from it"}. The two triads share only ${noteName(common)}.`,
        group: "spicy",
        device: "mediant",
        weight: 1.9,
        explains: [previous ? "previous" : "next"],
      };
    });
}

function sideSlip({ key, previous, next }: Context): Candidate[] {
  if (!previous || isDiminished(previous) || (next && rootMotion(previous, next) !== 0)) return [];
  const chord = { degree: degreeFrom(key, previous, 1, 1), quality: previous.quality };
  if (fitsScale(chord, MODES[key.mode].scale)) return [];
  const name = chordName(key, previous);
  return [
    {
      chord,
      roman: roman(chord),
      reason: `Side-slip: ${name} moved up a half step. ${next ? `Slides back to ${chordName(key, next)}.` : `Slide back to ${name} next.`}`,
      group: "spicy",
      device: "side-slip",
      weight: isModal(key) ? 2 : 0.5,
      explains: ["previous", "next"],
    },
  ];
}

function bluesTonic({ key }: Context): Candidate[] {
  if (!["dorian", "mixolydian", "lydianDominant"].includes(key.mode)) return [];
  const chord: Chord = { degree: "1", quality: "7#9" };
  return [
    {
      chord,
      roman: roman(chord),
      reason: `Funk and blues home chord: the major 3rd ${noteName(chordNote(key, chord, "3"))} clashes with the ♯9 ${noteName(chordNote(key, chord, "#9"))}.`,
      group: "spicy",
      device: "blues",
      weight: 2.4,
    },
  ];
}

const id = (c: Chord) => `${degreeSize(c.degree)[1]}:${c.quality}`;

function score(c: Candidate, { key, previous, next, replaced }: Context): number {
  const motionScore = (a: Chord, b: Chord) =>
    MOTION_SCORE[rootMotion(a, b)] + (rootMotion(a, b) === 11 && isDominant(a) ? 1 : 0);
  return (
    c.weight +
    (previous ? motionScore(previous, c.chord) : c.chord.degree === "1" ? 3 : 0) +
    (next ? motionScore(c.chord, next) : 0) +
    (replaced ? sharedTones(key, replaced, c.chord).length * 0.4 : 0)
  );
}

function rank(candidates: { candidate: Candidate; score: number }[]): Candidate[] {
  const left = [...candidates];
  const ranked: Candidate[] = [];
  const value = (entry: { candidate: Candidate; score: number }) =>
    entry.score -
    ranked.filter((r) => r.chord.degree === entry.candidate.chord.degree).length * 1.5 -
    ranked.filter((r) => r.device === entry.candidate.device && r.device !== "diatonic").length * 0.8;
  while (left.length) {
    const best = left.reduce((a, b) => (value(b) > value(a) ? b : a));
    ranked.push(best.candidate);
    left.splice(left.indexOf(best), 1);
  }
  return ranked;
}

/** edges: the chords just before and after this list, already written in this key. */
export function contextFor(
  key: Key,
  chords: Chord[],
  action: Action,
  index: number,
  edges: { previous?: Chord; next?: Chord } = {},
): Context {
  const previous = action === "add" ? chords[index] : chords[index - 1];
  return {
    key,
    previous: previous ?? edges.previous,
    next: chords[index + 1] ?? edges.next,
    ...(action === "swap" && { replaced: chords[index] }),
  };
}

export function suggest(context: Context): Record<Group, Suggestion[]> {
  const { key, previous, next, replaced } = context;
  const chromatic = [
    ...variants(context),
    ...borrowed(context),
    ...dominants(context),
    ...relatedTwo(context),
    ...passingDiminished(context),
    ...mediants(context),
    ...sideSlip(context),
    ...bluesTonic(context),
  ].sort((a, b) => b.weight - a.weight);
  const unique = new Map<string, Candidate>();
  for (const c of [...diatonic(context), ...chromatic]) if (!unique.has(id(c.chord))) unique.set(id(c.chord), c);

  const scored = [...unique.values()]
    .filter(({ chord }) => ![previous, next, replaced].some((c) => sameChord(c, chord)))
    .map((c) => {
      const sentences = new Set([c.reason]);
      if (
        previous &&
        !c.explains?.includes("previous") &&
        !(previous.degree === "1" && c.reason.includes("with the home chord"))
      )
        sentences.add(describeMotion(key, previous, c.chord, "previous"));
      if (next && !c.explains?.includes("next")) {
        const motion = describeMotion(key, c.chord, next, "next");
        const repeated =
          (motion.startsWith("The root slides down") && /slides down/i.test(c.reason)) ||
          (motion.startsWith("Shares") &&
            (previous || (next.degree === "1" && c.reason.includes("with the home chord"))));
        if (!repeated) sentences.add(motion);
      }
      return { candidate: { ...c, reason: [...sentences].join(" ") }, score: score(c, context) };
    });
  const group = (name: Group) =>
    rank(scored.filter((s) => s.candidate.group === name)).map(({ chord, roman, reason }) => ({
      chord,
      roman,
      reason,
    }));
  return { safe: group("safe"), colorful: group("colorful"), spicy: group("spicy") };
}

export type KeyOption = { key: Key; reason: string };

const NEIGHBOUR_MODE: Record<Mode, Mode> = {
  major: "mixolydian",
  mixolydian: "major",
  minor: "dorian",
  dorian: "minor",
  lydian: "major",
  phrygian: "minor",
  locrian: "phrygian",
  harmonicMinor: "minor",
  melodicMinor: "minor",
  harmonicMajor: "major",
  phrygianDominant: "phrygian",
  lydianDominant: "mixolydian",
};
const NUMBER_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven"];
const isMajorLike = (mode: Mode) => MODES[mode].degrees.includes("3");
const scaleNotes = (key: Key) => MODES[key.mode].degrees.map((d) => degreeNote(key, d));
const homeTriad = (key: Key) => [0, 2, 4].map((i) => degreeNote(key, MODES[key.mode].degrees[i]));

const changedNotes = (from: Key, to: Key) => {
  const old = scaleNotes(from).map(pitchClass);
  return scaleNotes(to).filter((n) => !old.includes(pitchClass(n))).length;
};
/** Few changed notes keep most chords as pivots. Many make the move itself the effect. */
const tierOf = (changed: number): Group => (changed <= 1 ? "safe" : changed <= 3 ? "colorful" : "spicy");

function keyReason(from: Key, to: Key, text: string): string {
  const changed = changedNotes(from, to);
  const notes = changed ? `${NUMBER_WORDS[changed]} ${changed > 1 ? "notes change" : "note changes"}.` : "Same notes.";
  const home = homeTriad(from).map(pitchClass);
  const shared = homeTriad(to).filter((n) => home.includes(pitchClass(n)));
  const tones = shared.length
    ? `The home chords share ${list(shared.map(noteName))}.`
    : "The home chords share no note.";
  return [text, notes, tones].join(" ");
}

/** Keys for a new part. A key goes to the farther of its own group and the group its changed notes call for. */
export function keyOptions(main: Key): Record<Group, KeyOption[]> {
  const { tonic, mode } = main;
  const at = (semitones: number, m: Mode = mode): Key => ({ tonic: (tonic + semitones) % 12, mode: m });
  const altered = MODE_GROUPS[1][1].includes(mode);
  const base = NEIGHBOUR_MODE[mode];
  const candidates: [Key, string, Group?][] = [
    [at(7), "The classic lift."],
    [at(5), "Softer: it moves away from home."],
    mode === "major"
      ? [at(9, "minor"), "The relative minor."]
      : [at(MODES[mode].signature[1], "major"), altered ? "Nearly the same notes, in major." : "The relative major."],
    ...(altered
      ? ([
          [at(7, base), "The classic lift, in the plain scale."],
          [at(5, base), "Softer, in the plain scale."],
        ] as [Key, string][])
      : []),
    [at(0, isMajorLike(mode) ? "minor" : "major"), "Same home note, opposite mood."],
    [at(0, base), "Same home note, another color."],
    [isMajorLike(mode) ? at(4, "minor") : at(8, "major"), "A close relative a third away."],
    [at(2), "Lifts the energy without a jolt."],
    [at(4), "A bold jump up a major third.", "spicy"],
    [at(8), "A bold drop down a major third.", "spicy"],
    [at(6), "As far as it goes.", "spicy"],
    [at(1), "The pop key change: a big push.", "spicy"],
  ];
  const result: Record<Group, KeyOption[]> = { safe: [], colorful: [], spicy: [] };
  const seen = [main];
  for (const [key, text, least = "safe"] of candidates) {
    if (seen.some((k) => k.tonic === key.tonic && k.mode === key.mode)) continue;
    seen.push(key);
    const tier = GROUPS[Math.max(GROUPS.indexOf(least), GROUPS.indexOf(tierOf(changedNotes(main, key))))];
    result[tier].push({ key, reason: keyReason(main, key, text) });
  }
  return result;
}
