import { Fragment, useEffect, useEffectEvent, useMemo, useReducer, useRef, useState } from "react";
import { Player } from "@/lib/audio";
import { type Preset } from "@/lib/presets";
import {
  activePart,
  allChords,
  type Event,
  keyPreview,
  loopsPart,
  MAX_CHORDS,
  MAX_PARTS,
  partLabel,
  playedChords,
  previewChoice,
  reduce,
  selectedIndex,
  songBars,
  type State,
  suggestionContext,
  TEMPO,
} from "@/lib/state";
import { emptyState, parse, serialize, STORAGE_KEY } from "@/lib/storage";
import { type Group, suggest } from "@/lib/suggest";
import { toggleTheme } from "@/lib/theme";
import { type Chord, chordName, degreeName, type Key, keyName, MODES } from "@/lib/theory";
import { voiceAll } from "@/lib/voicing";
import { KeyPicker } from "./KeyPicker";
import { PartSheet } from "./PartSheet";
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
  const sheet = useRef<HTMLDialogElement>(null);
  const lastPartLabel = useRef<HTMLDivElement>(null);

  const { song, settings, action, partId, selectedId } = state;
  const { parts } = song;
  const part = activePart(state);
  const { key, chords } = part;
  const label = partLabel(parts.indexOf(part));
  const hasParts = parts.length > 1;
  const inPart = hasParts ? ` in part\u00a0${label}` : "";
  const ofPart = hasParts ? ` of part\u00a0${label}` : "";
  const selected = selectedIndex(state);
  const isEmpty = !chords.length;
  const isFull = allChords(song).length >= MAX_CHORDS;
  const mode = isEmpty ? "add" : action;
  const atEnd = mode === "add" && selected === chords.length - 1;
  const selectedName = isEmpty ? "" : chordName(key, chords[selected]);
  const canAddPart = parts.length < MAX_PARTS && parts[0].chords.length > 0;
  const partLoop = loopsPart(state);

  const bars = useMemo(() => songBars(song), [song]);
  const voicings = useMemo(() => voiceAll(bars), [bars]);
  const partVoicings = useMemo(
    () =>
      parts.map((p, i) => {
        const start = allChords({ parts: parts.slice(0, i) }).length;
        return voicings.slice(start, start + p.chords.length);
      }),
    [parts, voicings],
  );
  const context = useMemo(
    () => suggestionContext({ song, partId, selectedId }, mode),
    [song, partId, selectedId, mode],
  );
  const groups = useMemo(() => suggest(context), [context]);

  const playback = (target: Pick<State, "song" | "partId" | "settings">) => {
    const ids = new Set(playedChords(target).map((c) => c.id));
    const played = bars.flatMap(({ chord }, i) => (ids.has(chord.id) ? [{ id: chord.id, voicing: voicings[i] }] : []));
    return { bars: played, tempo: settings.tempo, loop: settings.loop };
  };
  useEffect(
    () => player.update(playback({ song, partId, settings })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- playback reads only these
    [player, song, partId, settings, bars, voicings],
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

  /** The part, its letter and the bar index of a chord, which may be in another part than the active one. */
  const locate = (id: number) => {
    const at = parts.findIndex((p) => p.chords.some((c) => c.id === id));
    const owner = parts[at];
    const index = owner.chords.findIndex((c) => c.id === id);
    const of = hasParts ? ` of part\u00a0${partLabel(at)}` : "";
    return { owner, index, of, name: chordName(owner.key, owner.chords[index]) };
  };
  const focusTitle = () =>
    requestAnimationFrame(() => {
      const title = suggestionsTitle.current!;
      title.focus({ preventScroll: true });
      if (title.getBoundingClientRect().top > window.innerHeight * 0.6 || hiddenBelow(tabs()) > 0)
        title.scrollIntoView();
    });

  const select = (id: number) => {
    dispatch({ type: "select", id });
    if (playingId === undefined) player.preview([voicings[bars.findIndex((b) => b.chord.id === id)]]);
    else {
      player.update(playback({ song, settings, partId: locate(id).owner.id }));
      player.start(id);
    }
    focusSelected();
    requestAnimationFrame(() => {
      const distance = hiddenBelow(tabs());
      const bar = editor.current?.querySelector(`[data-bar="${id}"]`);
      if (distance > 0 && bar && bar.getBoundingClientRect().top > distance) window.scrollBy(0, distance);
    });
  };
  const step = (id: number, by: -1 | 1) => {
    const next = bars[bars.findIndex((b) => b.chord.id === id) + by];
    if (next) select(next.chord.id);
  };
  const preview = (chord: Chord) => player.preview(previewChoice(state, chord));
  const choose = (chord: Chord) => {
    const name = chordName(key, chord);
    edit(
      { type: "choose", chord },
      mode === "add"
        ? `${atEnd ? "Added" : "Inserted"} ${name} as bar ${selected + 2}${ofPart}.`
        : `Bar ${selected + 1}${ofPart} is now ${name}.`,
    );
    focusSelected();
  };
  const remove = (id: number) => {
    const { index, name, of } = locate(id);
    edit({ type: "delete", id }, `Removed ${name} from bar ${index + 1}${of}. Undo brings it back.`);
    focusSelected();
  };
  const move = (id: number, by: -1 | 1) => {
    const { owner, index, name, of } = locate(id);
    if (!owner.chords[index + by]) return;
    edit({ type: "move", id, by }, `Moved ${name} to bar ${index + by + 1}${of}.`);
  };
  const moveFromKeyboard = (id: number, by: -1 | 1) => {
    move(id, by);
    focusSelected();
  };
  const append = (id: number) => {
    const target = parts.find((p) => p.id === id)!;
    const letter = partLabel(parts.indexOf(target));
    const last = target.chords.at(-1);
    dispatch({ type: "append", partId: id });
    setNotice(
      last
        ? `Choose the next chord after ${chordName(target.key, last)}${hasParts ? ` in part\u00a0${letter}` : ""}.`
        : `Choose the first chord${hasParts ? ` of part\u00a0${letter}` : ""}.`,
    );
    focusTitle();
  };
  const load = (preset: Preset) => {
    edit(
      { type: "load", mode: preset.mode, chords: preset.chords },
      `Loaded “${preset.name}” in ${keyName({ ...key, mode: preset.mode })}${inPart}.${isEmpty ? "" : " Undo brings back your chords."}`,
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
    edit({ type: "key", key: next }, `Key${ofPart}: ${keyName(next)}.${isEmpty ? "" : ` ${verb}.`}`);
  };
  const openSheet = () => {
    const dialog = sheet.current!;
    dialog.showModal();
    dialog.scrollTop = 0;
    dialog.querySelector("h2")!.focus();
  };
  const addPart = (next: Key) => {
    sheet.current!.close();
    edit(
      { type: "addPart", key: next },
      `Added part\u00a0${partLabel(parts.length)} in ${keyName(next)}. Undo removes it.`,
    );
    requestAnimationFrame(() => {
      suggestionsTitle.current!.focus({ preventScroll: true });
      lastPartLabel.current?.scrollIntoView();
    });
  };
  const removePart = (index: number) => {
    const count = parts[index].chords.length;
    edit(
      { type: "removePart", id: parts[index].id },
      `Removed part\u00a0${partLabel(index)}${count ? ` and its ${count === 1 ? "chord" : `${count} chords`}` : ""}. Undo brings it back.`,
    );
    focusSelected();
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

      {hasParts && (
        <div className="segments" role="radiogroup" aria-label="Part">
          {parts.map((p, i) => (
            <label key={p.id}>
              <input
                type="radio"
                name="part"
                checked={p === part}
                onChange={() => dispatch({ type: "part", id: p.id })}
              />
              <b>{partLabel(i)}</b> <span>{keyName(p.key)}</span>
            </label>
          ))}
        </div>
      )}
      <div className="toolbar">
        <div className="tools" role="group" aria-label={hasParts ? `Key of part ${label}` : "Key"}>
          <KeyPicker value={key} onChange={changeKey} describedBy="scale-sound mode-hint" />
        </div>
        <div className="tools" role="group" aria-label="Playback">
          <button type="button" className="play" onClick={togglePlay} disabled={!bars.length}>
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
          {hasParts ? (
            <label>
              Repeat{" "}
              <select
                value={partLoop ? "part" : settings.loop ? "song" : "once"}
                onChange={(e) =>
                  dispatch({
                    type: "settings",
                    settings: {
                      loop: e.target.value !== "once",
                      range: e.target.value === "part" ? "part" : undefined,
                    },
                  })
                }
              >
                <option value="once">Play once</option>
                <option value="song">Loop song</option>
                <option value="part">Loop part {label}</option>
              </select>
            </label>
          ) : (
            <label>
              <input
                type="checkbox"
                checked={settings.loop}
                onChange={(e) => dispatch({ type: "settings", settings: { loop: e.target.checked } })}
              />{" "}
              Loop
            </label>
          )}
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
              edit(
                { type: "clear" },
                hasParts
                  ? `Cleared part\u00a0${label}. Undo brings back its chords.`
                  : "Cleared. Undo brings back your chords.",
              );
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
        {parts.map((p, i) => (
          <Fragment key={p.id}>
            {hasParts && (
              <div className="part-label" ref={i === parts.length - 1 ? lastPartLabel : undefined}>
                <p aria-hidden="true">
                  <b>{partLabel(i)}</b> · {keyName(p.key)}
                </p>
                {i > 0 && (
                  <button type="button" className="danger" onClick={() => removePart(i)}>
                    Remove part {partLabel(i)}
                  </button>
                )}
              </div>
            )}
            <Staff
              part={hasParts ? partLabel(i) : undefined}
              first={i === 0}
              last={i === parts.length - 1}
              dimmed={hasParts && p !== part}
              chordKey={p.key}
              chords={p.chords}
              voicings={partVoicings[i]}
              loop={partLoop ? p === part : settings.loop && i === parts.length - 1}
              selected={p === part ? selected : -1}
              adding={p === part && atEnd}
              full={isFull}
              playingId={playingId}
              onSelect={select}
              onStep={step}
              onMove={moveFromKeyboard}
              onDelete={remove}
              onAppend={() => append(p.id)}
            />
          </Fragment>
        ))}
      </div>

      <p role="status" className="notice">
        {notice}
      </p>

      {isEmpty ? (
        <section aria-labelledby="presets-title">
          <h2 id="presets-title">Start from a progression{inPart}</h2>
          <p>Pick one of these, or press the plus to choose your first chord.</p>
          <Presets mode={key.mode} onLoad={load} />
        </section>
      ) : (
        <>
          <div className="tools chord-tools" role="group" aria-label={`Bar ${selected + 1}${ofPart}`}>
            <button type="button" className="danger" onClick={() => remove(chords[selected].id)}>
              Remove {selectedName}
            </button>
            <button type="button" onClick={() => move(chords[selected].id, -1)} disabled={selected === 0}>
              Move left
            </button>
            <button
              type="button"
              onClick={() => move(chords[selected].id, 1)}
              disabled={selected === chords.length - 1}
            >
              Move right
            </button>
            <button
              type="button"
              disabled={isFull}
              onClick={() => edit({ type: "repeat" }, `Repeated ${selectedName} in bar ${selected + 2}${ofPart}.`)}
            >
              Repeat
            </button>
          </div>
          <div className="more">
            <details ref={presetMenu}>
              <summary>Load another progression</summary>
              <Presets mode={key.mode} onLoad={load} />
            </details>
            {canAddPart && (
              <button type="button" className="quiet add-part" aria-haspopup="dialog" onClick={openSheet}>
                Add part
              </button>
            )}
          </div>
        </>
      )}

      <section aria-labelledby="suggestions-title">
        <h2 id="suggestions-title" ref={suggestionsTitle} tabIndex={-1}>
          {isEmpty
            ? `First chord${ofPart}`
            : mode === "swap"
              ? `Swap ${selectedName} in bar ${selected + 1}${ofPart}`
              : atEnd
                ? `Next chord after ${selectedName}${inPart}`
                : `Insert between ${selectedName} and ${chordName(key, chords[selected + 1])}${inPart}`}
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
          <p>
            The {hasParts ? "song" : "page"} is full with {MAX_CHORDS} bars. Delete a chord to add a new one, or swap
            this one.
          </p>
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

      {canAddPart && (
        <PartSheet
          key={keyName(parts.at(-1)!.key)}
          ref={sheet}
          label={partLabel(parts.length)}
          from={{ label: partLabel(parts.length - 1), key: parts.at(-1)!.key }}
          onHear={(next) => player.preview(keyPreview(song, next))}
          onUse={addPart}
        />
      )}

      <p className="hint shortcuts">
        Keyboard, on a bar: left and right arrows go to the next bar, Alt with an arrow moves the chord, Delete removes
        it, Enter lets you hear it. Space plays and stops. Ctrl or ⌘ with Z undoes.
      </p>
    </>
  );
}
