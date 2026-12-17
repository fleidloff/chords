import { type Key, type Mode, MODE_GROUPS, MODES, pickerLabel } from "@/lib/theory";

type Props = { value: Key; onChange: (key: Key) => void; describedBy?: string };

export function KeyPicker({ value, onChange, describedBy }: Props) {
  return (
    <>
      <label>
        Key{" "}
        <select value={value.tonic} onChange={(e) => onChange({ ...value, tonic: Number(e.target.value) })}>
          {MODES[value.mode].tonics.map((name, tonic) => (
            <option key={tonic} value={tonic}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <select
        aria-label="Scale"
        aria-describedby={describedBy}
        value={value.mode}
        onChange={(e) => onChange({ ...value, mode: e.target.value as Mode })}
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
    </>
  );
}
