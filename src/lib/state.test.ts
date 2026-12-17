import { describe, expect, it } from "vitest";
import { PRESETS } from "./presets";
import {
  activePart,
  allChords,
  barShortcut,
  createState,
  type Event,
  MAX_CHORDS,
  nextPosition,
  playedChords,
  previewChoice,
  reduce,
  selectedIndex,
  songBars,
  type State,
  suggestionContext,
} from "./state";
import { emptyState, parse, serialize } from "./storage";
import { GROUPS, suggest } from "./suggest";
import { type Chord, chordName, noteName } from "./theory";
import { voiceAll } from "./voicing";

const run = (state: State, ...events: Event[]) => events.reduce(reduce, state);
const names = (s: State) => activePart(s).chords.map((c) => chordName(activePart(s).key, c));
const add = (degree: string, quality: Chord["quality"]): Event => ({
  type: "choose",
  chord: { degree, quality },
});
const song = () => run(emptyState(), add("2", "m9"), add("5", "13"), add("1", "maj9"));

describe("previewChoice", () => {
  it("plays every suggestion exactly as the song has it after the choice", () => {
    for (const preset of PRESETS) {
      const loaded = run(emptyState(), {
        type: "load",
        mode: preset.mode,
        chords: preset.chords,
      });
      activePart(loaded).chords.forEach(({ id }, index) => {
        for (const action of ["add", "swap"] as const) {
          const state = run(loaded, { type: "select", id }, { type: "action", action });
          const groups = suggest(suggestionContext(state, action));
          for (const { chord } of GROUPS.flatMap((group) => groups[group].slice(0, 3))) {
            const { song } = run(state, { type: "choose", chord });
            const at = action === "add" ? index + 1 : index;
            const heard = previewChoice(state, chord);
            expect(heard[at ? 1 : 0]).toEqual(voiceAll(songBars(song))[at]);
            expect(heard).toHaveLength(1 + (at ? 1 : 0) + (allChords(song)[at + 1] ? 1 : 0));
          }
        }
      });
    }
  });

  it("plays the first chord of an empty song alone", () => {
    expect(previewChoice({ ...emptyState(), action: "swap" }, { degree: "1", quality: "m9" })).toHaveLength(1);
  });
});

describe("editing", () => {
  it("adds after the selected chord, swaps, moves and deletes", () => {
    const start = song();
    expect(names(start)).toEqual(["Dm9", "G13", "Cmaj9"]);
    const middle = run(start, {
      type: "select",
      id: activePart(start).chords[0].id,
    });
    expect(names(run(middle, { type: "action", action: "add" }, add("b6", "13")))).toEqual([
      "Dm9",
      "A♭13",
      "G13",
      "Cmaj9",
    ]);
    expect(names(run(middle, add("4", "maj9")))).toEqual(["Fmaj9", "G13", "Cmaj9"]);
    const moved = run(middle, {
      type: "move",
      id: activePart(start).chords[0].id,
      by: 1,
    });
    expect(names(moved)).toEqual(["G13", "Dm9", "Cmaj9"]);
    expect(selectedIndex(moved)).toBe(1);
    expect(names(run(moved, { type: "delete", id: activePart(start).chords[0].id }))).toEqual(["G13", "Cmaj9"]);
    expect(names(run(middle, { type: "repeat" }))).toEqual(["Dm9", "Dm9", "G13", "Cmaj9"]);
  });

  it("transposes with the tonic and keeps every chord when the mode changes", () => {
    const start = song();
    expect(names(run(start, { type: "key", key: { tonic: 3, mode: "major" } }))).toEqual(["Fm9", "B♭13", "E♭maj9"]);
    expect(names(run(start, { type: "key", key: { tonic: 0, mode: "dorian" } }))).toEqual(names(start));
  });

  it("undoes and redoes every change, including clear and a loaded preset", () => {
    const start = song();
    for (const event of [
      { type: "clear" },
      { type: "load", ...PRESETS[0] },
      { type: "delete", id: activePart(start).chords[1].id },
    ] as Event[]) {
      const changed = reduce(start, event);
      const undone = reduce(changed, { type: "undo" });
      expect(undone.song).toEqual(start.song);
      expect(reduce(undone, { type: "redo" }).song).toEqual(changed.song);
    }
  });

  it("goes back to the selected bar when an add is undone", () => {
    const start = run(emptyState(), { type: "load", ...PRESETS[0] });
    const first = activePart(start).chords[0].id;
    const added = run(start, { type: "select", id: first }, { type: "action", action: "add" }, add("6", "7b9"));
    expect(selectedIndex(added)).toBe(1);
    const undone = reduce(added, { type: "undo" });
    expect(selectedIndex(undone)).toBe(0);
    expect(selectedIndex(reduce(undone, { type: "redo" }))).toBe(1);
  });

  it("appends after the last chord, whatever is selected", () => {
    const start = song();
    const appended = run(
      start,
      { type: "select", id: activePart(start).chords[0].id },
      { type: "append" },
      add("6", "m9"),
    );
    expect(names(appended)).toEqual(["Dm9", "G13", "Cmaj9", "Am9"]);
  });

  it("removes the chord with the given id, not the selected one", () => {
    const start = song();
    const result = run(
      start,
      { type: "select", id: activePart(start).chords[0].id },
      { type: "delete", id: activePart(start).chords[1].id },
    );
    expect(names(result)).toEqual(["Dm9", "Cmaj9"]);
  });

  it("stops at the maximum length", () => {
    const full = createState(
      [
        {
          key: { tonic: 0, mode: "major" },
          chords: Array(MAX_CHORDS).fill({ degree: "1", quality: "maj9" }),
        },
      ],
      { tempo: 90, loop: true },
    );
    expect(reduce(full, add("2", "m9"))).toBe(full);
  });
});

describe("keyboard on a bar", () => {
  const press = (key: string, modifiers = {}) =>
    barShortcut({ key, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...modifiers });
  it("maps keys to actions and leaves the rest to the browser", () => {
    expect(press("ArrowLeft")).toBe("previous");
    expect(press("ArrowRight", { altKey: true })).toBe("right");
    expect(press("Delete")).toBe("delete");
    expect(press("Backspace")).toBe("delete");
    for (const key of ["Enter", "Tab", " "]) expect(press(key)).toBeUndefined();
    expect(press("ArrowLeft", { metaKey: true })).toBeUndefined();
  });
});

describe("playing position", () => {
  const order = [1, 2, 3, 4];
  it.each([
    ["nothing changed", 2, [1, 2, 3, 4], 2],
    ["an earlier bar is removed", 2, [2, 3, 4], 1],
    ["a bar is inserted before", 2, [1, 9, 2, 3, 4], 3],
    ["the playing bar moves", 2, [1, 3, 2, 4], 3],
    ["the playing bar is removed", 2, [1, 3, 4], 1],
    ["the playing bar and the next one are removed", 2, [1, 4], 1],
    ["the last bar plays and is removed", 4, [1, 2, 3], 3],
    ["another progression is loaded", 2, [5, 6, 7], 0],
    ["playing starts", undefined, [1, 2, 3, 4], 0],
  ])("%s", (_, last, now, expected) => {
    expect(nextPosition(last, order, now)).toBe(expected);
  });
});

describe("storage", () => {
  it("restores every preset", () => {
    for (const preset of PRESETS) {
      const state = run(emptyState(), { type: "load", ...preset });
      const restored = parse(serialize(state))!;
      expect(activePart(restored).key).toEqual(activePart(state).key);
      expect(names(restored)).toEqual(names(state));
    }
  });

  it("loads data from the first version and keeps its tempo", () => {
    const saved = `{"version":1,"key":{"tonic":3,"mode":"dorian"},"chords":[{"degree":"1","quality":"m9"},{"degree":"4","quality":"13"}],"tempo":90,"loop":false}`;
    const state = parse(saved)!;
    expect(names(state)).toEqual(["E♭m9", "A♭13"]);
    expect(state.settings).toEqual({ tempo: 90, loop: false });
    expect(emptyState().settings.tempo).toBe(120);
  });

  it("loads the degree names of older builds and the new ones", () => {
    const data = JSON.parse(serialize(song()));
    for (const degree of ["7", "b5", "#6", "b1", "bb3", "#3"])
      expect(parse(JSON.stringify({ ...data, chords: [{ degree, quality: "9#11" }] })), degree).toBeDefined();
    for (const degree of ["bbb3", "b#3", "b", "8", "0"])
      expect(parse(JSON.stringify({ ...data, chords: [{ degree, quality: "9#11" }] })), degree).toBeUndefined();
  });

  it("rejects broken data", () => {
    const good = JSON.parse(serialize(song()));
    const broken = [
      "",
      "{",
      "null",
      "[]",
      ...[
        { version: 2 },
        { key: null },
        { key: { tonic: 12, mode: "major" } },
        { key: { tonic: 1.5, mode: "major" } },
        { key: { tonic: 0, mode: "toString" } },
        { chords: "x" },
        { chords: [null] },
        { chords: [{ degree: "8", quality: "m9" }] },
        { chords: [{ degree: "1", quality: "constructor" }] },
        { chords: Array(MAX_CHORDS + 1).fill({ degree: "1", quality: "m9" }) },
        { tempo: "90" },
        { tempo: 9999 },
        { loop: 1 },
      ].map((change) => JSON.stringify({ ...good, ...change })),
    ];
    expect(parse(JSON.stringify(good))).toBeDefined();
    for (const text of broken) expect(parse(text), text).toBeUndefined();
  });
});

describe("parts", () => {
  const Eb: Event = { type: "addPart", key: { tonic: 3, mode: "major" } };
  const withB = () => run(song(), Eb, add("2", "m9"), add("5", "7"));
  const partNames = (s: State) => s.song.parts.map((p) => p.chords.map((c) => chordName(p.key, c)));
  const ids = (s: State) => allChords(s.song).map((c) => c.id);

  it("adds an empty part B, makes it active, and undo and redo remove it and bring it back", () => {
    const added = run(song(), Eb);
    expect(added.song.parts).toHaveLength(2);
    expect(activePart(added)).toEqual({
      id: 2,
      key: { tonic: 3, mode: "major" },
      chords: [],
    });
    const undone = reduce(added, { type: "undo" });
    expect(undone.song.parts).toHaveLength(1);
    expect(activePart(undone).id).toBe(1);
    expect(reduce(undone, { type: "redo" })).toMatchObject({
      song: added.song,
      partId: 2,
    });
    expect(reduce(added, Eb)).toBe(added);
  });

  it("edits only the active part", () => {
    const start = withB();
    expect(partNames(start)).toEqual([
      ["Dm9", "G13", "Cmaj9"],
      ["Fm9", "B♭7"],
    ]);
    const changed = run(start, add("1", "maj9"), {
      type: "key",
      key: { tonic: 5, mode: "major" },
    });
    expect(partNames(changed)).toEqual([
      ["Dm9", "G13", "Cmaj9"],
      ["Gm9", "C7", "Fmaj9"],
    ]);
    expect(partNames(run(start, { type: "clear" }))).toEqual([["Dm9", "G13", "Cmaj9"], []]);
  });

  it("removes part B with its chords, and undo brings back the same chords and ids", () => {
    const start = withB();
    const removed = run(start, { type: "removePart", id: 2 });
    expect(partNames(removed)).toEqual([["Dm9", "G13", "Cmaj9"]]);
    expect(activePart(removed).id).toBe(1);
    const undone = reduce(removed, { type: "undo" });
    expect(undone.song).toEqual(start.song);
    expect(activePart(undone).id).toBe(2);
    expect(run(start, { type: "removePart", id: 1 })).toBe(start);
  });

  it("keeps chord ids unique across parts after add, delete and undo", () => {
    const start = withB();
    const deleted = run(start, { type: "delete", id: activePart(start).chords[0].id }, add("6", "m7"));
    const undone = run(deleted, { type: "undo" }, { type: "undo" }, add("4", "maj9"));
    for (const s of [start, deleted, undone]) expect(new Set(ids(s)).size).toBe(ids(s).length);
  });

  it("switches to the part of a selected chord and back with the part event", () => {
    const start = withB();
    const first = start.song.parts[0].chords[0].id;
    const selected = reduce(start, { type: "select", id: first });
    expect(selected.partId).toBe(1);
    expect(selectedIndex(selected)).toBe(0);
    const switched = reduce(selected, { type: "part", id: 2 });
    expect(switched).toMatchObject({
      partId: 2,
      action: "add",
      selectedId: undefined,
    });
    expect(switched.past).toBe(selected.past);
  });

  it("counts the chord limit across all parts", () => {
    const half = Array(MAX_CHORDS / 2).fill({ degree: "1", quality: "maj9" });
    const full = createState(
      [
        { key: { tonic: 0, mode: "major" }, chords: half },
        { key: { tonic: 3, mode: "major" }, chords: half },
      ],
      { tempo: 90, loop: true },
    );
    expect(reduce(full, add("2", "m9"))).toBe(full);
  });

  it("suggests the first chord of B after the last chord of A, at the same pitch", () => {
    const context = suggestionContext(run(song(), Eb), "add");
    expect(context.key).toEqual({ tonic: 3, mode: "major" });
    expect(chordName(context.key, context.previous!)).toBe("Cmaj9");
    const backInA = suggestionContext(run(withB(), { type: "part", id: 1 }), "add");
    expect(chordName(backInA.key, backInA.next!)).toBe("Fm9");
  });

  it("voices each bar in the key of its part", () => {
    const { song } = withB();
    const voicings = voiceAll(songBars(song));
    expect(voicings.map((v) => noteName(v.bass))).toEqual(["D", "G", "C", "F", "B♭"]);
  });

  it("saves a song with part B and loads its keys and chords", () => {
    const start = withB();
    const restored = parse(serialize(start))!;
    expect(partNames(restored)).toEqual(partNames(start));
    expect(restored.song.parts.map((p) => p.key)).toEqual(start.song.parts.map((p) => p.key));
    expect(new Set(ids(restored)).size).toBe(5);
  });
});

describe("repeat with parts", () => {
  const Eb: Event = { type: "addPart", key: { tonic: 3, mode: "major" } };
  const repeat = (loop: boolean, range?: "part"): Event => ({ type: "settings", settings: { loop, range } });
  const withB = () => run(song(), Eb, add("2", "m9"), add("5", "7"));
  const played = (s: State) => playedChords(s).map((c) => c.id);
  const [a, b] = [
    [1, 2, 3],
    [4, 5],
  ];

  it("plays the whole song once or in a loop, and only the active part with Loop part", () => {
    expect(played(run(withB(), repeat(false)))).toEqual([...a, ...b]);
    expect(played(run(withB(), repeat(true)))).toEqual([...a, ...b]);
    const partLoop = run(withB(), repeat(true, "part"));
    expect(played(partLoop)).toEqual(b);
    expect(played(run(partLoop, { type: "part", id: 1 }))).toEqual(a);
    expect(played(run(partLoop, { type: "select", id: 2 }))).toEqual(a);
  });

  it("forgets Loop part when part B is removed, also after undo and for a new part", () => {
    const removed = run(withB(), repeat(true, "part"), { type: "removePart", id: 2 });
    expect(removed.settings).toEqual({ tempo: 120, loop: true });
    expect(serialize(removed)).toBe(serialize(run(song(), repeat(true))));
    expect(played(run(removed, { type: "undo" }))).toEqual([...a, ...b]);
    expect(played(run(removed, Eb, add("1", "maj9")))).toEqual([...a, 6]);
  });

  it("plays nothing with Loop part on an empty part", () => {
    expect(played(run(song(), Eb, repeat(true, "part")))).toEqual([]);
  });

  it("saves Loop part only while it is chosen and the song has parts", () => {
    const partLoop = run(withB(), repeat(true, "part"));
    expect(JSON.parse(serialize(partLoop)).range).toBe("part");
    expect(played(parse(serialize(partLoop))!)).toEqual(a);
    const songLoop = run(partLoop, repeat(true));
    expect(serialize(songLoop)).not.toContain("range");
    expect(parse(serialize(songLoop))!.settings).toEqual({ tempo: 120, loop: true });
    expect(parse(serialize(partLoop).replace('"part"', '"verse"'))!.settings).toEqual({ tempo: 120, loop: true });
  });
});

describe("storage of parts", () => {
  const v1 = `{"version":1,"key":{"tonic":3,"mode":"dorian"},"chords":[{"degree":"1","quality":"m9"},{"degree":"4","quality":"13"}],"tempo":90,"loop":false}`;
  const part = (tonic: number) => ({
    key: { tonic, mode: "major" },
    chords: [{ degree: "1", quality: "maj9" }],
  });

  it("writes a file without parts exactly as it was read", () => {
    expect(serialize(parse(v1)!)).toBe(v1);
    expect(serialize(run(parse(v1)!, { type: "addPart", key: { tonic: 0, mode: "major" } }, { type: "undo" }))).toBe(
      v1,
    );
  });

  it("loads more parts than this build can add, so a later build's file still loads", () => {
    const data = { ...JSON.parse(v1), parts: [part(5), part(7)] };
    expect(parse(JSON.stringify(data))?.song.parts).toHaveLength(3);
  });

  it("rejects a broken extra part and too many chords in total", () => {
    const good = JSON.parse(v1);
    for (const parts of [
      "x",
      [null],
      [{ ...part(0), key: { tonic: 12, mode: "major" } }],
      [{ ...part(0), chords: [{ degree: "8", quality: "m9" }] }],
      [
        {
          ...part(0),
          chords: Array(MAX_CHORDS - 1).fill({ degree: "1", quality: "m9" }),
        },
      ],
      Array(16).fill(part(0)),
    ])
      expect(parse(JSON.stringify({ ...good, parts })), JSON.stringify(parts).slice(0, 60)).toBeUndefined();
  });
});
