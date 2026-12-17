import { type Ref, useState } from "react";
import { type Group, GROUPS, keyOptions } from "@/lib/suggest";
import { type Key, keyName, speak } from "@/lib/theory";
import { KeyPicker } from "./KeyPicker";

const TITLES: Record<Group, [title: string, text: string]> = {
  safe: ["Safe", "One note changes at most, so most chords stay."],
  colorful: ["Colorful", "Two or three notes change."],
  spicy: ["Spicy", "Four or more notes change: the jump is the effect."],
};

type Props = {
  ref: Ref<HTMLDialogElement>;
  label: string;
  from: { label: string; key: Key };
  onHear: (key: Key) => void;
  onUse: (key: Key) => void;
};

export function PartSheet({ ref, label, from, onHear, onUse }: Props) {
  const options = keyOptions(from.key);
  const [other, setOther] = useState(from.key);
  const close = (button: HTMLElement) => button.closest("dialog")!.close();

  return (
    <dialog ref={ref} className="sheet" aria-labelledby="sheet-title" aria-describedby="sheet-from">
      <div className="sheet-head">
        <div>
          <h2 id="sheet-title" tabIndex={-1}>
            Key for part {label}
          </h2>
          <p id="sheet-from" className="hint">
            Part {from.label} is in {keyName(from.key)}.
          </p>
        </div>
        <button type="button" onClick={(e) => close(e.currentTarget)}>
          Cancel
        </button>
      </div>
      {GROUPS.map((group) => {
        const [title, text] = TITLES[group];
        return (
          <section key={group} aria-labelledby={`keys-${group}`}>
            <h3 id={`keys-${group}`}>{title}</h3>
            <p className="group-text">{text}</p>
            <ul>
              {options[group].map(({ key, reason }) => {
                const name = keyName(key);
                return (
                  <li key={name} className="suggestion">
                    <p className="key-name">{name}</p>
                    <p className="reason">{reason}</p>
                    <div className="suggestion-actions">
                      <button type="button" aria-label={`Hear ${speak(name)}`} onClick={() => onHear(key)}>
                        Hear
                      </button>
                      <button
                        type="button"
                        aria-label={`Use ${speak(name)} for part ${label}`}
                        onClick={() => onUse(key)}
                      >
                        Use
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <details className="other-key">
        <summary>Other key…</summary>
        <div className="tools">
          <KeyPicker value={other} onChange={setOther} />
          <button type="button" aria-label={`Hear ${speak(keyName(other))}`} onClick={() => onHear(other)}>
            Hear
          </button>
          <button type="button" onClick={() => onUse(other)}>
            Use {keyName(other)}
          </button>
        </div>
      </details>
    </dialog>
  );
}
