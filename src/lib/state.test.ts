import { describe, expect, it } from "vitest";
import { PRESETS } from "./presets";
import {
  barShortcut,
  createState,
  type Event,
  MAX_CHORDS,
  nextPosition,
  previewChoice,
  reduce,
  selectedIndex,
  type State,
} from "./state";
import { emptyState, parse, serialize } from "./storage";
import { contextFor, GROUPS, suggest } from "./suggest";
import { type Chord, chordName } from "./theory";
import { voiceAll } from "./voicing";

const run = (state: State, ...events: Event[]) => events.reduce(reduce, state);
const names = (s: State) => s.song.chords.map((c) => chordName(s.song.key, c));
const add = (degree: string, quality: Chord["quality"]): Event => ({ type: "choose", chord: { degree, quality } });
const song = () => run(emptyState(), add("2", "m9"), add("5", "13"), add("1", "maj9"));

describe("previewChoice", () => {
  it("plays every suggestion exactly as the song has it after the choice", () => {
    for (const preset of PRESETS) {
      const loaded = run(emptyState(), { type: "load", mode: preset.mode, chords: preset.chords });
      loaded.song.chords.forEach(({ id }, index) => {
        for (const action of ["add", "swap"] as const) {
          const state = run(loaded, { type: "select", id }, { type: "action", action });
          const groups = suggest(contextFor(state.song.key, state.song.chords, action, index));
          for (const { chord } of GROUPS.flatMap((group) => groups[group].slice(0, 3))) {
            const { song } = run(state, { type: "choose", chord });
            const at = action === "add" ? index + 1 : index;
            const heard = previewChoice(state, chord);
            expect(heard[at ? 1 : 0]).toEqual(voiceAll(song.key, song.chords)[at]);
            expect(heard).toHaveLength(1 + (at ? 1 : 0) + (song.chords[at + 1] ? 1 : 0));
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
    const middle = run(start, { type: "select", id: start.song.chords[0].id });
    expect(names(run(middle, { type: "action", action: "add" }, add("b6", "13")))).toEqual([
      "Dm9",
      "A♭13",
      "G13",
      "Cmaj9",
    ]);
    expect(names(run(middle, add("4", "maj9")))).toEqual(["Fmaj9", "G13", "Cmaj9"]);
    const moved = run(middle, { type: "move", id: start.song.chords[0].id, by: 1 });
    expect(names(moved)).toEqual(["G13", "Dm9", "Cmaj9"]);
    expect(selectedIndex(moved)).toBe(1);
    expect(names(run(moved, { type: "delete", id: start.song.chords[0].id }))).toEqual(["G13", "Cmaj9"]);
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
      { type: "delete", id: start.song.chords[1].id },
    ] as Event[]) {
      const changed = reduce(start, event);
      const undone = reduce(changed, { type: "undo" });
      expect(undone.song).toEqual(start.song);
      expect(reduce(undone, { type: "redo" }).song).toEqual(changed.song);
    }
  });

  it("goes back to the selected bar when an add is undone", () => {
    const start = run(emptyState(), { type: "load", ...PRESETS[0] });
    const first = start.song.chords[0].id;
    const added = run(start, { type: "select", id: first }, { type: "action", action: "add" }, add("6", "7b9"));
    expect(selectedIndex(added)).toBe(1);
    const undone = reduce(added, { type: "undo" });
    expect(selectedIndex(undone)).toBe(0);
    expect(selectedIndex(reduce(undone, { type: "redo" }))).toBe(1);
  });

  it("appends after the last chord, whatever is selected", () => {
    const start = song();
    const appended = run(start, { type: "select", id: start.song.chords[0].id }, { type: "append" }, add("6", "m9"));
    expect(names(appended)).toEqual(["Dm9", "G13", "Cmaj9", "Am9"]);
  });

  it("removes the chord with the given id, not the selected one", () => {
    const start = song();
    const result = run(
      start,
      { type: "select", id: start.song.chords[0].id },
      { type: "delete", id: start.song.chords[1].id },
    );
    expect(names(result)).toEqual(["Dm9", "Cmaj9"]);
  });

  it("stops at the maximum length", () => {
    const full = createState({ tonic: 0, mode: "major" }, Array(MAX_CHORDS).fill({ degree: "1", quality: "maj9" }), {
      tempo: 90,
      loop: true,
    });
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
      expect(restored.song.key).toEqual(state.song.key);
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
