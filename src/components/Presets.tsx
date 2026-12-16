import { type Preset, PRESETS } from "@/lib/presets";
import { type Mode, MODE_GROUPS, pickerLabel } from "@/lib/theory";

type Props = { mode: Mode; onLoad: (preset: Preset) => void };

function PresetList({ mode, onLoad }: Props) {
  return (
    <section>
      <h3>{pickerLabel(mode)}</h3>
      <ul>
        {PRESETS.filter((p) => p.mode === mode).map((p) => (
          <li key={p.name}>
            <button type="button" onClick={() => onLoad(p)}>
              {p.name}
              {p.chords.length !== 4 && <small> {p.chords.length} bars</small>}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function Presets({ mode, onLoad }: Props) {
  return (
    <>
      <div className="presets current">
        <PresetList mode={mode} onLoad={onLoad} />
      </div>
      <details>
        <summary>Progressions in other scales</summary>
        <div className="presets">
          {MODE_GROUPS.flatMap(([, modes]) => modes)
            .filter((m) => m !== mode)
            .map((m) => (
              <PresetList key={m} mode={m} onLoad={onLoad} />
            ))}
        </div>
      </details>
    </>
  );
}
