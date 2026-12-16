import { Fragment, type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Accidental, BarlineType, Formatter, Renderer, Stave, StaveNote, VexFlow, Voice } from "vexflow/core";
import { barShortcut, MAX_CHORDS, type PlacedChord } from "@/lib/state";
import { type Key, keySignature, letterName, noteName, speak, spokenName } from "@/lib/theory";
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
  end: BarlineType;
};

function Line({ chordKey, voicings, width, scale, barWidth, first, end }: LineProps) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = container.current!;
    const renderer = new Renderer(element, Renderer.Backends.SVG);
    renderer.resize(width * scale, STAFF_HEIGHT * scale);
    const context = renderer.getContext();
    context.scale(scale, scale);
    const opening = { key: chordKey, time: first };
    const signature = keySignature(chordKey).alts;
    if (!voicings.length)
      createStave(0, width - PLUS_WIDTH, opening)
        .setEndBarType(end)
        .setContext(context)
        .draw();
    let x = 0;
    voicings.forEach(({ notes }, i) => {
      const staveWidth = barWidth + (i ? 0 : openingWidth(chordKey, first));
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
  }, [chordKey, voicings, width, scale, barWidth, first, end]);
  return <div ref={container} className="notation" aria-hidden="true" />;
}

type Props = {
  adding: boolean;
  chordKey: Key;
  chords: PlacedChord[];
  voicings: Voicing[];
  loop: boolean;
  selected: number;
  playingId?: number;
  onSelect: (index: number) => void;
  onMove: (index: number, by: -1 | 1) => void;
  onDelete: (index: number) => void;
  onAppend: () => void;
};

export function Staff(props: Props) {
  const { chordKey, chords, voicings, loop, selected, adding, playingId, onSelect, onMove, onDelete, onAppend } = props;
  const [available, setWidth] = useState(0);
  const scale = available < PHONE.width ? PHONE.scale : 1;
  const width = Math.floor(available / scale);
  const measure = useCallback((element: HTMLOListElement) => {
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const openings = useMemo(() => [openingWidth(chordKey, true), openingWidth(chordKey, false)], [chordKey]);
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
    const index = Number(bar);
    if (shortcut === "delete") onDelete(index);
    else if (shortcut === "left" || shortcut === "right") onMove(index, shortcut === "left" ? -1 : 1);
    else {
      const neighbour = index + (shortcut === "previous" ? -1 : 1);
      if (chords[neighbour]) onSelect(neighbour);
    }
  };

  return (
    <ol ref={measure} className="staff" aria-label="Progression" onKeyDown={onKeyDown}>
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
                end={!last || !chords.length ? BarlineType.SINGLE : loop ? BarlineType.REPEAT_END : BarlineType.END}
              />
              {line.map(({ notes, bass }, i) => {
                const index = l * perLine + i;
                const chord = chords[index];
                const staffNotes = notes.map((n) => speak(noteName(n))).join(", ");
                return (
                  <Fragment key={chord.id}>
                    <button
                      type="button"
                      data-bar={index}
                      className={chord.id === playingId ? "bar playing" : "bar"}
                      style={{
                        left: (opening + i * barWidth - (i ? 0 : BAR_PADDING)) * scale,
                        width: (barWidth + (i ? 0 : BAR_PADDING)) * scale,
                      }}
                      aria-current={index === selected}
                      aria-label={`Bar ${index + 1}: ${spokenName(chordKey, chord)}. Staff: ${staffNotes}. Bass: ${speak(noteName(bass))}.`}
                      onClick={() => onSelect(index)}
                    >
                      <ChordSymbol chordKey={chordKey} chord={chord} />
                      <span className="bass">{noteName(bass)}</span>
                    </button>
                    {index === selected && (
                      <button
                        type="button"
                        className="remove"
                        style={{ left: (opening + (i + 1) * barWidth) * scale }}
                        aria-label={`Remove ${spokenName(chordKey, chord)} from bar ${index + 1}`}
                        title="Remove this chord"
                        onClick={() => onDelete(index)}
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
                  style={{ left: plusLeft * scale, width: PLUS_WIDTH * scale }}
                  aria-label={chords.length ? "Add a chord at the end" : "Add the first chord"}
                  title={chords.length ? "Add a chord at the end" : "Add the first chord"}
                  aria-pressed={adding}
                  disabled={chords.length >= MAX_CHORDS}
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
