import { useState } from "react";
import { type Group, GROUPS, type Suggestion } from "@/lib/suggest";
import { type Chord, type Key, spokenName } from "@/lib/theory";
import { ChordSymbol } from "./ChordSymbol";

const TITLES: Record<Group, [title: string, text: string]> = {
  safe: ["Safe", "From the key"],
  colorful: ["Colorful", "Borrowed chords, secondary dominants, passing chords"],
  spicy: ["Spicy", "Tritone subs, mediants, altered dominants"],
};
const INITIAL_COUNT = 5;
const MAX_COUNT = 16;

type Props = {
  chordKey: Key;
  groups: Record<Group, Suggestion[]>;
  verb: "Add" | "Insert" | "Swap";
  onPreview: (chord: Chord) => void;
  onChoose: (chord: Chord) => void;
};

export function Suggestions({ chordKey, groups, verb, onPreview, onChoose }: Props) {
  const [expanded, setExpanded] = useState<Partial<Record<Group, boolean>>>({});
  return (
    <div className="groups">
      {GROUPS.map((group) => {
        const all = groups[group].slice(0, MAX_COUNT);
        const [title, text] = TITLES[group];
        return (
          <section key={group} aria-labelledby={`group-${group}`}>
            <h3 id={`group-${group}`}>{title}</h3>
            <p className="group-text">{text}</p>
            {!all.length && <p>Nothing in this group fits between these two chords.</p>}
            <ul>
              {(expanded[group] ? all : all.slice(0, INITIAL_COUNT)).map(({ chord, roman, reason }) => {
                const spoken = spokenName(chordKey, chord);
                return (
                  <li key={chord.degree + chord.quality} className="suggestion">
                    <p className="suggestion-name">
                      <ChordSymbol chordKey={chordKey} chord={chord} />
                      <span className="roman">{roman}</span>
                    </p>
                    <p className="reason">{reason}</p>
                    <div className="suggestion-actions">
                      <button type="button" aria-label={`Hear ${spoken}`} onClick={() => onPreview(chord)}>
                        Hear
                      </button>
                      <button type="button" aria-label={`${verb} ${spoken}`} onClick={() => onChoose(chord)}>
                        {verb}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            {all.length > INITIAL_COUNT && (
              <button
                type="button"
                className="quiet"
                aria-expanded={!!expanded[group]}
                onClick={() => setExpanded({ ...expanded, [group]: !expanded[group] })}
              >
                {expanded[group]
                  ? `Show fewer ${group} chords`
                  : `Show ${all.length - INITIAL_COUNT} more ${group} chords`}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}
