import { type Action, contextFor, DIATONIC } from "./suggest";
import { type Chord, type Key, type Mode, reKey, sameChord } from "./theory";
import { voiceAll, type Voicing } from "./voicing";

/** The total across all parts. */
export const MAX_CHORDS = 64;
export const MAX_PARTS = 2;
export const TEMPO = { min: 40, max: 220, initial: 120 };
const HISTORY_LIMIT = 200;

export type PlacedChord = Chord & { id: number };
export type Part = { id: number; key: Key; chords: PlacedChord[] };
/** parts[0] is the main part. It is never removed. */
export type Song = { parts: Part[] };
/** range "part" loops only the active part. It counts only while the song has more than one part. */
export type Settings = { tempo: number; loop: boolean; range?: "part" };
type Snapshot = { song: Song; selectedId?: number; partId: number };
export type State = {
  song: Song;
  past: Snapshot[];
  future: Snapshot[];
  selectedId?: number;
  partId: number;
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
  | { type: "append"; partId?: number }
  | { type: "action"; action: Action }
  | { type: "settings"; settings: Partial<Settings> }
  | { type: "addPart"; key: Key }
  | { type: "removePart"; id: number }
  | { type: "part"; id: number };

const place = (chords: Chord[], firstId = 1): PlacedChord[] =>
  chords.map(({ degree, quality }, i) => ({ degree, quality, id: firstId + i }));

export function createState(parts: { key: Key; chords: Chord[] }[], settings: Settings): State {
  let firstId = 1;
  const placed = parts.map(({ key, chords }, i) => {
    const part = { id: i + 1, key, chords: place(chords, firstId) };
    firstId += chords.length;
    return part;
  });
  return {
    song: { parts: placed },
    past: [],
    future: [],
    partId: 1,
    action: "add",
    settings,
  };
}

export const partLabel = (index: number) => String.fromCharCode(65 + index);
export const allChords = (song: Song) => song.parts.flatMap((p) => p.chords);
/** Every bar of the song in playing order, with the key of its part. */
export const songBars = (song: Song) =>
  song.parts.flatMap(({ key, chords }) => chords.map((chord) => ({ key, chord })));

export const activePart = ({ song, partId }: Pick<State, "song" | "partId">): Part =>
  song.parts.find((p) => p.id === partId) ?? song.parts[0];

export const loopsPart = ({ song, settings }: Pick<State, "song" | "settings">) =>
  settings.loop && settings.range === "part" && song.parts.length > 1;

/** The bars the player gets: the active part with "Loop part", otherwise the whole song. */
export const playedChords = (state: Pick<State, "song" | "partId" | "settings">) =>
  loopsPart(state) ? activePart(state).chords : allChords(state.song);

type Position = Pick<State, "song" | "partId" | "selectedId">;

export function selectedIndex(state: Position): number {
  const { chords } = activePart(state);
  const index = chords.findIndex((c) => c.id === state.selectedId);
  return index < 0 ? chords.length - 1 : index;
}

export function reduce(state: State, event: Event): State {
  const { song } = state;
  const part = activePart(state);
  const { chords } = part;
  const index = selectedIndex(state);
  const snapshots = [state, ...state.past, ...state.future];
  const nextId = 1 + Math.max(0, ...snapshots.flatMap((s) => allChords(s.song).map((c) => c.id)));
  const nextPartId = 1 + Math.max(0, ...snapshots.flatMap((s) => s.song.parts.map((p) => p.id)));
  const isFull = allChords(song).length >= MAX_CHORDS;
  const commitSong = (parts: Part[], selectedId = state.selectedId, partId = part.id): State => ({
    ...state,
    song: { parts },
    past: [...state.past, { song, selectedId: state.selectedId, partId: part.id }].slice(-HISTORY_LIMIT),
    future: [],
    selectedId,
    partId,
  });
  const commit = (change: Partial<Part>, selectedId?: number, target = part) =>
    commitSong(
      song.parts.map((p) => (p === target ? { ...p, ...change } : p)),
      selectedId ?? state.selectedId,
      target.id,
    );
  const insert = (chord: Chord) =>
    isFull ? state : commit({ chords: chords.toSpliced(index + 1, 0, ...place([chord], nextId)) }, nextId);
  const owner = (id: number) => song.parts.find((p) => p.chords.some((c) => c.id === id));

  switch (event.type) {
    case "choose":
      if (state.action === "add" || !chords.length) return insert(event.chord);
      if (sameChord(chords[index], event.chord)) return state;
      return commit({ chords: chords.with(index, ...(place([event.chord], chords[index].id) as [PlacedChord])) });
    case "repeat":
      return chords.length ? insert(chords[index]) : state;
    case "delete": {
      const target = owner(event.id);
      if (!target) return state;
      const list = target.chords;
      const at = list.findIndex((c) => c.id === event.id);
      return commit({ chords: list.toSpliced(at, 1) }, (list[at + 1] ?? list[at - 1])?.id, target);
    }
    case "move": {
      const target = owner(event.id);
      if (!target) return state;
      const list = target.chords;
      const from = list.findIndex((c) => c.id === event.id);
      const other = list[from + event.by];
      if (!other) return state;
      return commit({ chords: list.with(from + event.by, list[from]).with(from, other) }, event.id, target);
    }
    case "clear":
      return chords.length ? commit({ chords: [] }) : state;
    case "load":
      if (allChords(song).length - chords.length + event.chords.length > MAX_CHORDS) return state;
      return {
        ...commit(
          {
            key: { ...part.key, mode: event.mode },
            chords: place(event.chords, nextId),
          },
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
        future: [{ song, selectedId: state.selectedId, partId: state.partId }, ...state.future],
      };
    }
    case "redo": {
      const [next, ...future] = state.future;
      if (!next) return state;
      return {
        ...state,
        ...next,
        past: [...state.past, { song, selectedId: state.selectedId, partId: state.partId }],
        future,
      };
    }
    case "select": {
      const target = owner(event.id);
      return target ? { ...state, selectedId: event.id, partId: target.id, action: "swap" } : state;
    }
    case "append": {
      const target = song.parts.find((p) => p.id === event.partId) ?? part;
      return {
        ...state,
        partId: target.id,
        selectedId: target.chords.at(-1)?.id,
        action: "add",
      };
    }
    case "action":
      return { ...state, action: event.action };
    case "settings":
      return { ...state, settings: { ...state.settings, ...event.settings } };
    case "addPart":
      if (song.parts.length >= MAX_PARTS) return state;
      return {
        ...commitSong([...song.parts, { id: nextPartId, key: event.key, chords: [] }], undefined, nextPartId),
        action: "add",
      };
    case "removePart": {
      const at = song.parts.findIndex((p) => p.id === event.id);
      if (at < 1) return state;
      return {
        ...commitSong(song.parts.toSpliced(at, 1), undefined, song.parts[at - 1].id),
        action: "add",
        settings: { ...state.settings, range: undefined },
      };
    }
    case "part":
      if (event.id === part.id || !song.parts.some((p) => p.id === event.id)) return state;
      return {
        ...state,
        partId: event.id,
        selectedId: undefined,
        action: "add",
      };
  }
}

/** The suggestion context of the active part. A neighbour across a part boundary is written in this part's key. */
export function suggestionContext(state: Position, action: Action) {
  const { parts } = state.song;
  const part = activePart(state);
  const at = parts.indexOf(part);
  const [before, after] = [parts[at - 1], parts[at + 1]];
  const previous = before?.chords.at(-1);
  const next = after?.chords[0];
  return contextFor(part.key, part.chords, action, selectedIndex(state), {
    previous: previous && reKey(previous, before.key, part.key),
    next: next && reKey(next, after.key, part.key),
  });
}

/** The chord as it sounds after the user chooses it, between its neighbours, which may be in another part. */
export function previewChoice(state: State, chord: Chord): Voicing[] {
  const after = reduce(state, { type: "choose", chord });
  const bars = songBars(after.song);
  const id = activePart(after).chords[selectedIndex(after)]?.id;
  const index = bars.findIndex((b) => b.chord.id === id);
  return voiceAll(bars).slice(Math.max(0, index - 1), index + 2);
}

/** How a move to another key sounds: the last chord of the song, then the V and the home chord of the new key. */
export function keyPreview(song: Song, key: Key): Voicing[] {
  const entries = DIATONIC[key.mode];
  const [home, dominant] = [entries[0], entries.find(([degree]) => degree === "5") ?? entries[4]];
  const bar = ([degree, [quality]]: (typeof entries)[number]) => ({
    key,
    chord: { degree, quality },
  });
  return voiceAll([...songBars(song).slice(-1), bar(dominant), bar(home)]);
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
