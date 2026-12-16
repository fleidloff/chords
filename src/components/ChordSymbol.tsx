import { type Chord, type Key, noteName, QUALITIES, rootNote } from "@/lib/theory";

export function ChordSymbol({ chordKey, chord }: { chordKey: Key; chord: Chord }) {
  return (
    <span className="symbol">
      {noteName(rootNote(chordKey, chord))}
      <span className="suffix">{QUALITIES[chord.quality].suffix}</span>
    </span>
  );
}
