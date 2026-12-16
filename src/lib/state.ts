import { type Action } from "./suggest";
import { type Chord, type Key, type Mode, sameChord } from "./theory";
import { voiceAll, type Voicing } from "./voicing";

export const MAX_CHORDS = 64;
export const TEMPO = { min: 40, max: 220, initial: 120 };
const HISTORY_LIMIT = 200;

export type PlacedChord = Chord & { id: number };
export type Song = { key: Key; chords: PlacedChord[] };
export type Settings = { tempo: number; loop: boolean };
type Snapshot = { song: Song; selectedId?: number };
export type State = {
  song: Song;
  past: Snapshot[];
  future: Snapshot[];
  selectedId?: number;
  action: Action;
  settings: Settings;
};

export type Event =
  | { type: "choose"; chord: Chord }
  | { type: "repeat" }
  | { type: "delete"; id: number }
  | { type: "move"; id: number; by: -1 | 1 }
  | { type: "clear" }
  | { type: "load"; mode: Mode; chords: Chord[] }
  | { type: "key"; key: Key }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "select"; id: number }
  | { type: "append" }
  | { type: "action"; action: Action }
  | { type: "settings"; settings: Partial<Settings> };

const place = (chords: Chord[], firstId = 1): PlacedChord[] =>
  chords.map(({ degree, quality }, i) => ({ degree, quality, id: firstId + i }));

export function createState(key: Key, chords: Chord[], settings: Settings): State {
  return { song: { key, chords: place(chords) }, past: [], future: [], action: "add", settings };
}

export function selectedIndex(state: State): number {
  const index = state.song.chords.findIndex((c) => c.id === state.selectedId);
  return index < 0 ? state.song.chords.length - 1 : index;
}

export function reduce(state: State, event: Event): State {
  const { song } = state;
  const { chords } = song;
  const index = selectedIndex(state);
  const nextId =
    1 + Math.max(0, ...[state, ...state.past, ...state.future].flatMap((s) => s.song.chords.map((c) => c.id)));
  const commit = (change: Partial<Song>, selectedId = state.selectedId): State => ({
    ...state,
    song: { ...song, ...change },
    past: [...state.past, { song, selectedId: state.selectedId }].slice(-HISTORY_LIMIT),
    future: [],
    selectedId,
  });
  const insert = (chord: Chord) =>
    chords.length >= MAX_CHORDS
      ? state
      : commit({ chords: chords.toSpliced(index + 1, 0, ...place([chord], nextId)) }, nextId);

  switch (event.type) {
    case "choose":
      if (state.action === "add" || !chords.length) return insert(event.chord);
      if (sameChord(chords[index], event.chord)) return state;
      return commit({ chords: chords.with(index, ...(place([event.chord], chords[index].id) as [PlacedChord])) });
    case "repeat":
      return chords.length ? insert(chords[index]) : state;
    case "delete": {
      const at = chords.findIndex((c) => c.id === event.id);
      if (at < 0) return state;
      return commit({ chords: chords.toSpliced(at, 1) }, (chords[at + 1] ?? chords[at - 1])?.id);
    }
    case "move": {
      const from = chords.findIndex((c) => c.id === event.id);
      const other = chords[from + event.by];
      if (from < 0 || !other) return state;
      return commit({ chords: chords.with(from + event.by, chords[from]).with(from, other) }, event.id);
    }
    case "clear":
      return chords.length ? commit({ chords: [] }) : state;
    case "load":
      return {
        ...commit(
          { key: { ...song.key, mode: event.mode }, chords: place(event.chords, nextId) },
          nextId + event.chords.length - 1,
        ),
        action: "add",
      };
    case "key":
      return commit({ key: event.key });
    case "undo": {
      const previous = state.past.at(-1);
      if (!previous) return state;
      return {
        ...state,
        ...previous,
        past: state.past.slice(0, -1),
        future: [{ song, selectedId: state.selectedId }, ...state.future],
      };
    }
    case "redo": {
      const [next, ...future] = state.future;
      if (!next) return state;
      return { ...state, ...next, past: [...state.past, { song, selectedId: state.selectedId }], future };
    }
    case "select":
      return { ...state, selectedId: event.id, action: "swap" };
    case "append":
      return { ...state, selectedId: chords.at(-1)?.id, action: "add" };
    case "action":
      return { ...state, action: event.action };
    case "settings":
      return { ...state, settings: { ...state.settings, ...event.settings } };
  }
}

/** The chord as it sounds after the user chooses it, between its neighbours. */
export function previewChoice(state: State, chord: Chord): Voicing[] {
  const after = reduce(state, { type: "choose", chord });
  const index = selectedIndex(after);
  return voiceAll(after.song.key, after.song.chords).slice(Math.max(0, index - 1), index + 2);
}

/** What a key does on a focused bar. Enter keeps its native meaning: it presses the button. */
export function barShortcut(
  event: Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">,
): "previous" | "next" | "left" | "right" | "delete" | undefined {
  if (event.ctrlKey || event.metaKey || event.shiftKey) return undefined;
  if (event.key === "ArrowLeft") return event.altKey ? "left" : "previous";
  if (event.key === "ArrowRight") return event.altKey ? "right" : "next";
  if (event.key === "Delete" || event.key === "Backspace") return "delete";
  return undefined;
}

/** The next bar to play. The position is kept by id, so edits while playing do not skip a chord. */
export function nextPosition(lastId: number | undefined, orderThen: number[], now: number[]): number {
  if (lastId === undefined) return 0;
  const index = now.indexOf(lastId);
  if (index >= 0) return index + 1;
  if (!orderThen.some((id) => now.includes(id))) return 0;
  const follower = orderThen.slice(orderThen.indexOf(lastId) + 1).find((id) => now.includes(id));
  return follower === undefined ? now.length : now.indexOf(follower);
}
