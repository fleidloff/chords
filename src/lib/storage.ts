import { createState, MAX_CHORDS, type PlacedChord, type State, TEMPO } from "./state";
import { type Chord, DEGREE_PATTERN, type Key, type Mode, MODES, QUALITIES, type Quality } from "./theory";

export const STORAGE_KEY = "chord-finder";
const VERSION = 1;
/** More than MAX_PARTS, so a file from a later build that allows more parts still loads. */
const MAX_SAVED_PARTS = 16;

export const emptyState = () =>
  createState([{ key: { tonic: 0, mode: "major" }, chords: [] }], { tempo: TEMPO.initial, loop: true });

const plain = (chords: PlacedChord[]) => chords.map(({ degree, quality }) => ({ degree, quality }));

/** The main part stays at the top level, so a song with one part is saved exactly as before parts existed. */
export function serialize({ song, settings: { range, ...settings } }: State): string {
  const [main, ...more] = song.parts;
  return JSON.stringify({
    version: VERSION,
    key: main.key,
    chords: plain(main.chords),
    ...settings,
    ...(more.length && { parts: more.map(({ key, chords }) => ({ key, chords: plain(chords) })) }),
    ...(more.length && range && { range }),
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

const toPart = (data: unknown): { key: Key; chords: Chord[] } | undefined => {
  if (!isRecord(data) || !isRecord(data.key)) return undefined;
  const { key, chords } = data;
  if (!isIntegerIn(key.tonic, 0, 11) || typeof key.mode !== "string" || !Object.hasOwn(MODES, key.mode))
    return undefined;
  if (!Array.isArray(chords) || !chords.every(isChord)) return undefined;
  return {
    key: { tonic: key.tonic, mode: key.mode as Mode },
    chords: chords.map((c) => ({
      degree: c.degree,
      quality: c.quality as Quality,
    })),
  };
};

/** Returns undefined when the text is not a valid saved progression. */
export function parse(text: string): State | undefined {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(data) || data.version !== VERSION) return undefined;
  const { tempo, loop, range, parts: more = [] } = data;
  if (!isIntegerIn(tempo, TEMPO.min, TEMPO.max) || typeof loop !== "boolean") return undefined;
  if (!Array.isArray(more) || more.length >= MAX_SAVED_PARTS) return undefined;
  const parts = [data, ...more].map(toPart);
  if (!parts.every((p) => p !== undefined)) return undefined;
  if (parts.reduce((total, p) => total + p.chords.length, 0) > MAX_CHORDS) return undefined;
  return createState(parts, { tempo, loop, ...(range === "part" && { range }) });
}
