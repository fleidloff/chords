import { Fragment, type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Accidental, BarlineType, Formatter, Renderer, Stave, StaveNote, VexFlow, Voice } from "vexflow/core";
import { barShortcut, type PlacedChord } from "@/lib/state";
import { type Key, keyName, keySignature, letterName, noteName, speak, spokenName } from "@/lib/theory";
import { needsAccidental, staffLine, type Voicing } from "@/lib/voicing";
import { ChordSymbol } from "./ChordSymbol";

VexFlow.setFonts("Petaluma");

const MIN_BAR_WIDTH = 118;
const MAX_BARS_PER_LINE = 4;
const BAR_PADDING = 12;
const PLUS_WIDTH = 52;
const PHONE = { width: 520, scale: 0.8 };
const OPENING_GAP = 8;
const STAVE_Y = -8;
const STAFF_HEIGHT = 104;
const ACCIDENTALS: Record<number, string> = { [-2]: "bb", [-1]: "b", 0: "n", 1: "#", 2: "##" };

const vexKey = (key: Key) => {
  const { major } = keySignature(key);
  return letterName(major) + (major.alt < 0 ? "b" : major.alt > 0 ? "#" : "");
};

function createStave(x: number, width: number, opening?: { key: Key; time: boolean }) {
  const stave = new Stave(x, STAVE_Y, width).setBegBarType(BarlineType.NONE);
  if (opening) {
    stave.addClef("treble").addKeySignature(vexKey(opening.key));
    if (opening.time) stave.addTimeSignature("4/4");
    stave.setNoteStartX(stave.getNoteStartX() + OPENING_GAP);
  }
  return stave;
}

const openingWidth = (key: Key, time: boolean) => Math.ceil(createStave(0, 400, { key, time }).getNoteStartX());

type LineProps = {
  chordKey: Key;
  voicings: Voicing[];
  width: number;
  scale: number;
  barWidth: number;
  first: boolean;
  time: boolean;
  end: BarlineType;
};

function Line({ chordKey, voicings, width, scale, barWidth, first, time, end }: LineProps) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = container.current!;
    const renderer = new Renderer(element, Renderer.Backends.SVG);
    renderer.resize(width * scale, STAFF_HEIGHT * scale);
    const context = renderer.getContext();
    context.scale(scale, scale);
    const opening = { key: chordKey, time: first && time };
    const signature = keySignature(chordKey).alts;
    if (!voicings.length)
      createStave(0, width - PLUS_WIDTH, opening)
        .setEndBarType(end)
        .setContext(context)
        .draw();
    let x = 0;
    voicings.forEach(({ notes }, i) => {
      const staveWidth = barWidth + (i ? 0 : openingWidth(chordKey, first && time));
      const stave = createStave(x, staveWidth - (i === voicings.length - 1 ? 1 : 0), i ? undefined : opening);
      stave
        .setEndBarType(i === voicings.length - 1 ? end : BarlineType.SINGLE)
        .setContext(context)
        .draw();
      const pitches = [...notes].sort((a, b) => staffLine(a) - staffLine(b));
      const note = new StaveNote({ keys: pitches.map((n) => `${letterName(n)}/${n.octave}`), duration: "w" });
      pitches.forEach((n, index) => {
        if (needsAccidental(n, signature)) note.addModifier(new Accidental(ACCIDENTALS[n.alt]), index);
      });
      const voice = new Voice({ numBeats: 4, beatValue: 4 }).addTickables([note]);
      new Formatter().joinVoices([voice]).format([voice], barWidth - 40);
      voice.draw(context, stave);
      x += staveWidth;
    });
    return () => element.replaceChildren();
  }, [chordKey, voicings, width, scale, barWidth, first, time, end]);
  return <div ref={container} className="notation" aria-hidden="true" />;
}

type Props = {
  /** The part letter, only when the song has more than one part. */
  part?: string;
  /** The first part shows the time signature. */
  first: boolean;
  /** The last part ends with the repeat or end barline, the others with a double barline. */
  last: boolean;
  dimmed: boolean;
  adding: boolean;
  full: boolean;
  chordKey: Key;
  chords: PlacedChord[];
  voicings: Voicing[];
  /** The part ends with a repeat sign. */
  loop: boolean;
  /** -1 when the selected bar is in another part. */
  selected: number;
  playingId?: number;
  onSelect: (id: number) => void;
  onStep: (id: number, by: -1 | 1) => void;
  onMove: (id: number, by: -1 | 1) => void;
  onDelete: (id: number) => void;
  onAppend: () => void;
};

export function Staff(props: Props) {
  const { part, first, last: lastPart, dimmed, adding, full, chordKey, chords, voicings, loop, selected } = props;
  const { playingId, onSelect, onStep, onMove, onDelete, onAppend } = props;
  const ofPart = part ? ` of part ${part}` : "";
  const finalBar = loop ? BarlineType.REPEAT_END : lastPart ? BarlineType.END : BarlineType.DOUBLE;
  const [available, setWidth] = useState(0);
  const scale = available < PHONE.width ? PHONE.scale : 1;
  const width = Math.floor(available / scale);
  const measure = useCallback((element: HTMLOListElement) => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const openings = useMemo(() => [openingWidth(chordKey, first), openingWidth(chordKey, false)], [chordKey, first]);
  const perLine = Math.max(1, Math.min(MAX_BARS_PER_LINE, Math.floor((width - openings[0]) / MIN_BAR_WIDTH)));
  const lines = useMemo(
    () =>
      Array.from({ length: Math.max(1, Math.ceil(voicings.length / perLine)) }, (_, i) =>
        voicings.slice(i * perLine, (i + 1) * perLine),
      ),
    [voicings, perLine],
  );

  const onKeyDown = (event: KeyboardEvent<HTMLOListElement>) => {
    const bar = (event.target as HTMLElement).closest<HTMLElement>("[data-bar]")?.dataset.bar;
    const shortcut = barShortcut(event);
    if (bar === undefined || !shortcut) return;
    event.preventDefault();
    const id = Number(bar);
    if (shortcut === "delete") onDelete(id);
    else if (shortcut === "left" || shortcut === "right") onMove(id, shortcut === "left" ? -1 : 1);
    else onStep(id, shortcut === "previous" ? -1 : 1);
  };

  return (
    <ol
      ref={measure}
      className={dimmed ? "staff dimmed" : "staff"}
      aria-label={part ? `Part ${part}, ${speak(keyName(chordKey))}` : "Progression"}
      onKeyDown={onKeyDown}
    >
      {width > 0 &&
        lines.map((line, l) => {
          const opening = openings[l ? 1 : 0];
          const last = l === lines.length - 1;
          const room = last && line.length === perLine ? PLUS_WIDTH : 0;
          const barWidth = Math.floor((width - opening - room) / perLine);
          const plusLeft = line.length ? opening + line.length * barWidth : width - PLUS_WIDTH;
          return (
            <li key={l} className={chords.length ? "line" : "line empty"}>
              <Line
                chordKey={chordKey}
                voicings={line}
                width={width}
                scale={scale}
                barWidth={barWidth}
                first={l === 0}
                time={first}
                end={!last || !chords.length ? BarlineType.SINGLE : finalBar}
              />
              {line.map(({ notes, bass }, i) => {
                const index = l * perLine + i;
                const chord = chords[index];
                const staffNotes = notes.map((n) => speak(noteName(n))).join(", ");
                return (
                  <Fragment key={chord.id}>
                    <button
                      type="button"
                      data-bar={chord.id}
                      className={chord.id === playingId ? "bar playing" : "bar"}
                      style={{
                        left: (opening + i * barWidth - (i ? 0 : BAR_PADDING)) * scale,
                        width: (barWidth + (i ? 0 : BAR_PADDING)) * scale,
                      }}
                      aria-current={index === selected}
                      aria-label={`${part ? `Part ${part}, bar` : "Bar"} ${index + 1}: ${spokenName(chordKey, chord)}. Staff: ${staffNotes}. Bass: ${speak(noteName(bass))}.`}
                      onClick={() => onSelect(chord.id)}
                    >
                      <ChordSymbol chordKey={chordKey} chord={chord} />
                      <span className="bass">{noteName(bass)}</span>
                    </button>
                    {index === selected && (
                      <button
                        type="button"
                        className="remove"
                        style={{
                          left: (opening + (i + 1) * barWidth) * scale,
                        }}
                        aria-label={`Remove ${spokenName(chordKey, chord)} from bar ${index + 1}${ofPart}`}
                        title="Remove this chord"
                        onClick={() => onDelete(chord.id)}
                      >
                        ×
                      </button>
                    )}
                  </Fragment>
                );
              })}
              {last && (
                <button
                  type="button"
                  className="plus"
                  style={{
                    left: plusLeft * scale,
                    width: PLUS_WIDTH * scale,
                  }}
                  aria-label={(chords.length ? "Add a chord at the end" : "Add the first chord") + ofPart}
                  title={(chords.length ? "Add a chord at the end" : "Add the first chord") + ofPart}
                  aria-pressed={adding}
                  disabled={full}
                  onClick={onAppend}
                >
                  <span>+</span>
                </button>
              )}
            </li>
          );
        })}
    </ol>
  );
}
