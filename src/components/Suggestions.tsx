import { type KeyboardEvent, useRef, useState, useSyncExternalStore } from "react";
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

const columnsQuery = () => matchMedia("(min-width: 60rem)");
const subscribeToColumns = (onChange: () => void) => {
  const query = columnsQuery();
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

type Props = {
  chordKey: Key;
  groups: Record<Group, Suggestion[]>;
  tab: Group;
  onTab: (tab: Group) => void;
  verb: "Add" | "Insert" | "Swap";
  onPreview: (chord: Chord) => void;
  onChoose: (chord: Chord) => void;
};

export function Suggestions({ chordKey, groups, tab, onTab, verb, onPreview, onChoose }: Props) {
  const [expanded, setExpanded] = useState<Partial<Record<Group, boolean>>>({});
  const hasColumns = useSyncExternalStore(subscribeToColumns, () => columnsQuery().matches);
  const container = useRef<HTMLDivElement>(null);

  const openTab = (next: Group) => {
    onTab(next);
    requestAnimationFrame(() => {
      const element = container.current!;
      element.querySelector<HTMLElement>(`#tab-${next}`)?.focus({ preventScroll: true });
      if (element.getBoundingClientRect().top < 0) element.scrollIntoView();
    });
  };
  const onTabKey = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const index = GROUPS.indexOf(tab);
    const next = {
      ArrowLeft: GROUPS.at(index - 1),
      ArrowRight: GROUPS[(index + 1) % GROUPS.length],
      Home: GROUPS[0],
      End: GROUPS.at(-1),
    }[event.key];
    if (!next) return;
    event.preventDefault();
    openTab(next);
  };

  return (
    <div ref={container} className={hasColumns ? "groups" : undefined}>
      {!hasColumns && (
        <div role="tablist" aria-label="Suggestion groups" className="tabs" onKeyDown={onTabKey}>
          {GROUPS.map((group) => (
            <button
              key={group}
              type="button"
              role="tab"
              id={`tab-${group}`}
              aria-selected={group === tab}
              aria-controls={group === tab ? `panel-${group}` : undefined}
              tabIndex={group === tab ? 0 : -1}
              onClick={() => openTab(group)}
            >
              {TITLES[group][0]}
            </button>
          ))}
        </div>
      )}
      {GROUPS.filter((group) => hasColumns || group === tab).map((group) => {
        const all = groups[group].slice(0, MAX_COUNT);
        const [title, text] = TITLES[group];
        return (
          <section
            key={group}
            id={`panel-${group}`}
            role={hasColumns ? undefined : "tabpanel"}
            aria-labelledby={hasColumns ? `group-${group}` : `tab-${group}`}
          >
            {hasColumns && <h3 id={`group-${group}`}>{title}</h3>}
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
