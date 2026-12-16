import { createState, MAX_CHORDS, type State, TEMPO } from "./state";
import { type Chord, DEGREE_PATTERN, type Mode, MODES, QUALITIES, type Quality } from "./theory";

export const STORAGE_KEY = "chord-finder";
const VERSION = 1;

export const emptyState = () => createState({ tonic: 0, mode: "major" }, [], { tempo: TEMPO.initial, loop: true });

export function serialize({ song, settings }: State): string {
  return JSON.stringify({
    version: VERSION,
    key: song.key,
    chords: song.chords.map(({ degree, quality }) => ({ degree, quality })),
    ...settings,
  });
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isIntegerIn = (v: unknown, min: number, max: number): v is number =>
  Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const isChord = (v: unknown): v is Chord =>
  isRecord(v) &&
  typeof v.degree === "string" &&
  DEGREE_PATTERN.test(v.degree) &&
  typeof v.quality === "string" &&
  Object.hasOwn(QUALITIES, v.quality);

/** Returns undefined when the text is not a valid saved progression. */
export function parse(text: string): State | undefined {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(data) || data.version !== VERSION || !isRecord(data.key)) return undefined;
  const { key, chords, tempo, loop } = data;
  if (!isIntegerIn(key.tonic, 0, 11) || typeof key.mode !== "string" || !Object.hasOwn(MODES, key.mode))
    return undefined;
  if (!Array.isArray(chords) || chords.length > MAX_CHORDS || !chords.every(isChord)) return undefined;
  if (!isIntegerIn(tempo, TEMPO.min, TEMPO.max) || typeof loop !== "boolean") return undefined;
  return createState(
    { tonic: key.tonic, mode: key.mode as Mode },
    chords.map((c) => ({ degree: c.degree, quality: c.quality as Quality })),
    { tempo, loop },
  );
}
