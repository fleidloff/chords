import { useEffect, useEffectEvent, useMemo, useReducer, useRef, useState } from "react";
import { Player } from "@/lib/audio";
import { type Preset } from "@/lib/presets";
import { type Event, MAX_CHORDS, previewChoice, reduce, selectedIndex, TEMPO } from "@/lib/state";
import { emptyState, parse, serialize, STORAGE_KEY } from "@/lib/storage";
import { contextFor, type Group, suggest } from "@/lib/suggest";
import { toggleTheme } from "@/lib/theme";
import {
  type Chord,
  chordName,
  degreeName,
  type Key,
  keyName,
  type Mode,
  MODE_GROUPS,
  MODES,
  pickerLabel,
} from "@/lib/theory";
import { voiceAll } from "@/lib/voicing";
import { Presets } from "./Presets";
import { Staff } from "./Staff";
import { Suggestions } from "./Suggestions";

/** Space plays from a bar and from the page. All other controls keep their own use of Space. */
const isFreeForSpace = (target: EventTarget | null) =>
  target instanceof Element && (target.matches(".bar") || !target.closest("button, input, select, summary, a"));

const tabs = () => document.querySelector("[role=tablist]");
/** How many pixels of the element are below the visible page. Zero without an element: wide screens have no tabs. */
const hiddenBelow = (element: Element | null) =>
  element ? Math.max(0, element.getBoundingClientRect().bottom - window.innerHeight) : 0;

function restore() {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    if (text === null) return { state: emptyState(), notice: "" };
    const state = parse(text);
    if (state) return { state, notice: "" };
    return { state: emptyState(), notice: "The saved progression could not be read. You start with an empty page." };
  } catch {
    return {
      state: emptyState(),
      notice: "This browser blocks storage. Your progression is lost when you close the page.",
    };
  }
}

export function App() {
  const [initial] = useState(restore);
  const [state, dispatch] = useReducer(reduce, initial.state);
  const [notice, setNotice] = useState(initial.notice);
  const [playingId, setPlayingId] = useState<number>();
  const [player] = useState(() => new Player(setPlayingId));
  const [tempoDraft, setTempoDraft] = useState<string>();
  const [tab, setTab] = useState<Group>("safe");
  const presetMenu = useRef<HTMLDetailsElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const suggestionsTitle = useRef<HTMLHeadingElement>(null);

  const { song, settings, action } = state;
  const { key, chords } = song;
  const selected = selectedIndex(state);
  const isEmpty = !chords.length;
  const isFull = chords.length >= MAX_CHORDS;
  const mode = isEmpty ? "add" : action;
  const atEnd = mode === "add" && selected === chords.length - 1;
  const selectedName = isEmpty ? "" : chordName(key, chords[selected]);

  const voicings = useMemo(() => voiceAll(key, chords), [key, chords]);
  const context = useMemo(() => contextFor(key, chords, mode, selected), [key, chords, mode, selected]);
  const groups = useMemo(() => suggest(context), [context]);

  useEffect(
    () => player.update({ bars: chords.map(({ id }, i) => ({ id, voicing: voicings[i] })), ...settings }),
    [player, chords, voicings, settings],
  );
  useEffect(() => () => player.stop(), [player]);

  useEffect(() => {
    if (song === initial.state.song && settings === initial.state.settings) return;
    try {
      localStorage.setItem(STORAGE_KEY, serialize({ ...state, song, settings }));
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only the song and the settings are saved
  }, [song, settings]);

  const focusSelected = () =>
    requestAnimationFrame(() =>
      (editor.current?.querySelector<HTMLElement>(".bar[aria-current=true]") ?? editor.current)?.focus({
        preventScroll: true,
      }),
    );
  const edit = (event: Event, message: string) => {
    dispatch(event);
    setNotice(message);
  };

  const select = (index: number) => {
    dispatch({ type: "select", id: chords[index].id });
    if (playingId === undefined) player.preview([voicings[index]]);
    else player.start(chords[index].id);
    focusSelected();
    requestAnimationFrame(() => {
      const distance = hiddenBelow(tabs());
      const bar = editor.current?.querySelector(`[data-bar="${index}"]`);
      if (distance > 0 && bar && bar.getBoundingClientRect().top > distance) window.scrollBy(0, distance);
    });
  };
  const preview = (chord: Chord) => player.preview(previewChoice(state, chord));
  const choose = (chord: Chord) => {
    const name = chordName(key, chord);
    edit(
      { type: "choose", chord },
      mode === "add"
        ? `${atEnd ? "Added" : "Inserted"} ${name} as bar ${selected + 2}.`
        : `Bar ${selected + 1} is now ${name}.`,
    );
    focusSelected();
  };
  const remove = (index: number) => {
    edit(
      { type: "delete", id: chords[index].id },
      `Removed ${chordName(key, chords[index])} from bar ${index + 1}. Undo brings it back.`,
    );
    focusSelected();
  };
  const move = (index: number, by: -1 | 1) => {
    if (!chords[index + by]) return;
    edit(
      { type: "move", id: chords[index].id, by },
      `Moved ${chordName(key, chords[index])} to bar ${index + by + 1}.`,
    );
  };
  const moveFromKeyboard = (index: number, by: -1 | 1) => {
    move(index, by);
    focusSelected();
  };
  const append = () => {
    dispatch({ type: "append" });
    setNotice(
      isEmpty ? "Choose the first chord." : `Choose the next chord after ${chordName(key, chords[chords.length - 1])}.`,
    );
    requestAnimationFrame(() => {
      const title = suggestionsTitle.current!;
      title.focus({ preventScroll: true });
      if (title.getBoundingClientRect().top > window.innerHeight * 0.6 || hiddenBelow(tabs()) > 0)
        title.scrollIntoView();
    });
  };
  const load = (preset: Preset) => {
    edit(
      { type: "load", mode: preset.mode, chords: preset.chords },
      `Loaded “${preset.name}” in ${keyName({ ...key, mode: preset.mode })}.${isEmpty ? "" : " Undo brings back your chords."}`,
    );
    if (presetMenu.current) presetMenu.current.open = false;
    focusSelected();
  };
  const changeKey = (next: Key) => {
    const respelled = chords.some((c) => chordName(key, c) !== chordName(next, c));
    const verb =
      next.tonic !== key.tonic
        ? "Your chords moved with it"
        : respelled
          ? "Your chords sound the same, but some names are spelled in another way"
          : "Your chords stay the same";
    edit({ type: "key", key: next }, `Key: ${keyName(next)}.${isEmpty ? "" : ` ${verb}.`}`);
  };
  const undo = () => state.past.length && edit({ type: "undo" }, "Undone.");
  const redo = () => state.future.length && edit({ type: "redo" }, "Redone.");
  const togglePlay = () => {
    if (playingId === undefined) player.start();
    else player.stop();
  };

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const letter = event.key.toLowerCase();
    if ((event.metaKey || event.ctrlKey) && !event.altKey && (letter === "z" || letter === "y")) {
      if (event.target instanceof HTMLInputElement && event.target.type === "number") return;
      event.preventDefault();
      if (letter === "y" || event.shiftKey) redo();
      else undo();
      if (event.target instanceof HTMLElement && event.target.matches(".bar")) focusSelected();
    } else if (event.key === " " && !isEmpty && isFreeForSpace(event.target)) {
      event.preventDefault();
      if (!event.repeat) togglePlay();
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    // Firefox presses a button when Space goes up, so a bar must not see that either.
    const release = (event: KeyboardEvent) => {
      if (event.key === " " && isFreeForSpace(event.target)) event.preventDefault();
    };
    window.addEventListener("keydown", listener);
    window.addEventListener("keyup", release);
    return () => {
      window.removeEventListener("keydown", listener);
      window.removeEventListener("keyup", release);
    };
  }, []);

  return (
    <>
      <button type="button" className="theme quiet" onClick={toggleTheme}>
        Light / dark
      </button>

      <div className="toolbar">
        <div className="tools" role="group" aria-label="Key">
          <label>
            Key{" "}
            <select value={key.tonic} onChange={(e) => changeKey({ ...key, tonic: Number(e.target.value) })}>
              {MODES[key.mode].tonics.map((name, tonic) => (
                <option key={tonic} value={tonic}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <select
            aria-label="Scale"
            aria-describedby="scale-sound mode-hint"
            value={key.mode}
            onChange={(e) => changeKey({ ...key, mode: e.target.value as Mode })}
          >
            {MODE_GROUPS.map(([label, modes]) => (
              <optgroup key={label} label={label}>
                {modes.map((m) => (
                  <option key={m} value={m}>
                    {pickerLabel(m)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="tools" role="group" aria-label="Playback">
          <button type="button" className="play" onClick={togglePlay} disabled={isEmpty}>
            {playingId === undefined ? "Play" : "Stop"}
          </button>
          <label>
            Tempo{" "}
            <input
              type="number"
              inputMode="numeric"
              min={TEMPO.min}
              max={TEMPO.max}
              value={tempoDraft ?? settings.tempo}
              onChange={(e) => {
                setTempoDraft(e.target.value);
                const tempo = Number(e.target.value);
                if (Number.isInteger(tempo) && tempo >= TEMPO.min && tempo <= TEMPO.max)
                  dispatch({ type: "settings", settings: { tempo } });
              }}
              onBlur={() => setTempoDraft(undefined)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={settings.loop}
              onChange={(e) => dispatch({ type: "settings", settings: { loop: e.target.checked } })}
            />{" "}
            Loop
          </label>
        </div>
        <div className="tools" role="group" aria-label="Edit history">
          <button type="button" onClick={undo} disabled={!state.past.length}>
            Undo
          </button>
          <button type="button" onClick={redo} disabled={!state.future.length}>
            Redo
          </button>
          <button
            type="button"
            onClick={() => {
              edit({ type: "clear" }, "Cleared. Undo brings back your chords.");
              focusSelected();
            }}
            disabled={isEmpty}
          >
            Clear
          </button>
        </div>
      </div>
      <p id="scale-sound" className="scale">
        <b>{MODES[key.mode].degrees.map(degreeName).join(" ")}</b> {MODES[key.mode].sound}
      </p>
      <p id="mode-hint" className="hint">
        A new key moves your chords with it. A new scale keeps your chords and changes the key signature and the
        suggestions.
      </p>

      <div ref={editor} tabIndex={-1} className="editor">
        <Staff
          chordKey={key}
          chords={chords}
          voicings={voicings}
          loop={settings.loop}
          selected={selected}
          adding={atEnd}
          playingId={playingId}
          onSelect={select}
          onMove={moveFromKeyboard}
          onDelete={remove}
          onAppend={append}
        />
      </div>

      <p role="status" className="notice">
        {notice}
      </p>

      {isEmpty ? (
        <section aria-labelledby="presets-title">
          <h2 id="presets-title">Start from a progression</h2>
          <p>Pick one of these, or press the plus to choose your first chord.</p>
          <Presets mode={key.mode} onLoad={load} />
        </section>
      ) : (
        <>
          <div className="tools chord-tools" role="group" aria-label={`Bar ${selected + 1}`}>
            <button type="button" className="danger" onClick={() => remove(selected)}>
              Remove {selectedName}
            </button>
            <button type="button" onClick={() => move(selected, -1)} disabled={selected === 0}>
              Move left
            </button>
            <button type="button" onClick={() => move(selected, 1)} disabled={selected === chords.length - 1}>
              Move right
            </button>
            <button
              type="button"
              disabled={isFull}
              onClick={() => edit({ type: "repeat" }, `Repeated ${selectedName} in bar ${selected + 2}.`)}
            >
              Repeat
            </button>
          </div>
          <details ref={presetMenu}>
            <summary>Load another progression</summary>
            <Presets mode={key.mode} onLoad={load} />
          </details>
        </>
      )}

      <section aria-labelledby="suggestions-title">
        <h2 id="suggestions-title" ref={suggestionsTitle} tabIndex={-1}>
          {isEmpty
            ? "First chord"
            : mode === "swap"
              ? `Swap ${selectedName} in bar ${selected + 1}`
              : atEnd
                ? `Next chord after ${selectedName}`
                : `Insert between ${selectedName} and ${chordName(key, chords[selected + 1])}`}
        </h2>
        {!isEmpty && (
          <fieldset className="action">
            <legend className="visually-hidden">What to do with a suggestion</legend>
            {(["swap", "add"] as const).map((value) => (
              <label key={value}>
                <input
                  type="radio"
                  name="action"
                  checked={mode === value}
                  onChange={() => dispatch({ type: "action", action: value })}
                />
                {value === "swap"
                  ? `Swap ${selectedName}`
                  : selected === chords.length - 1
                    ? "Add at the end"
                    : `Insert after ${selectedName}`}
              </label>
            ))}
          </fieldset>
        )}
        {isFull && mode === "add" ? (
          <p>The page is full with {MAX_CHORDS} bars. Delete a chord to add a new one, or swap this one.</p>
        ) : (
          <Suggestions
            chordKey={key}
            groups={groups}
            tab={tab}
            onTab={setTab}
            verb={mode === "swap" ? "Swap" : atEnd ? "Add" : "Insert"}
            onPreview={preview}
            onChoose={choose}
          />
        )}
      </section>

      <p className="hint shortcuts">
        Keyboard, on a bar: left and right arrows go to the next bar, Alt with an arrow moves the chord, Delete removes
        it, Enter lets you hear it. Space plays and stops. Ctrl or ⌘ with Z undoes.
      </p>
    </>
  );
}
