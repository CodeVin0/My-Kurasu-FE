import { useEffect, useState, type ReactNode } from "react";

import { totalSks } from "../lib/courseFormat";
import {
  COLUMN_OPTIONS,
  FORMAT_OPTIONS,
  LAYOUT_OPTIONS,
  type ColumnKey,
  type DesignSettings,
} from "../lib/designOptions";
import { generatePdf } from "../lib/generatePdf";
import { generateText } from "../lib/generateText";
import { sortBySchedule } from "../lib/sortSchedule";
import { loadSettings, saveSettings, type SavedKRS } from "../lib/storage";
import { THEMES, findTheme } from "../lib/themes";
import ResultModal, { type ResultState } from "./ResultModal";

// Nama file hasil unduhan.
const FILE_NAME = "Kartu Rencana Studi";

interface DesignPageProps {
  saved: SavedKRS;
  onEditData: () => void;
  onReupload: () => void;
}

interface StepProps {
  number: number;
  title: string;
  hint: string;
  muted?: boolean;
  note?: string;
  children: ReactNode;
}

function Step({ number, title, hint, muted, note, children }: StepProps) {
  return (
    <section className={`step${muted ? " step--muted" : ""}`}>
      <p className="step__label">LANGKAH {number}</p>
      <h2 className="step__title">{title}</h2>
      <p className="step__hint">{muted && note ? note : hint}</p>
      {children}
    </section>
  );
}

// Pratinjau mini untuk tema polos (tanpa gambar latar).
function FormalPreview() {
  return (
    <span className="formal-preview" aria-hidden="true">
      <span className="formal-preview__head" />
      {Array.from({ length: 9 }, (_, index) => (
        <span
          key={index}
          className={`formal-preview__row${index % 2 ? " is-tinted" : ""}`}
        />
      ))}
    </span>
  );
}

export default function DesignPage({
  saved,
  onEditData,
  onReupload,
}: DesignPageProps) {
  const [settings, setSettings] = useState<DesignSettings>(loadSettings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ResultState | null>(null);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const { records } = saved;
  const isText = settings.format === "text";
  const selectedCount = Object.values(settings.columns).filter(Boolean).length;

  function update(patch: Partial<DesignSettings>) {
    setSettings((current) => ({ ...current, ...patch }));
  }

  function toggleColumn(key: ColumnKey) {
    setSettings((current) => ({
      ...current,
      columns: { ...current.columns, [key]: !current.columns[key] },
    }));
  }

  async function handleGenerate() {
    if (busy || selectedCount === 0) return;

    setBusy(true);
    setError("");

    try {
      // Selalu urut dari hari dan jam paling awal, apa pun asal datanya.
      const ordered = sortBySchedule(records, (record) => record.waktu);

      if (settings.format === "text") {
        setResult({
          kind: "text",
          text: generateText(ordered, settings),
          fileName: `${FILE_NAME}.txt`,
        });
      } else {
        const theme = findTheme(settings.themeId);
        const { blob, previews } = await generatePdf(ordered, settings, theme);

        setResult({
          kind: "pdf",
          blob,
          pages: previews,
          fileName: `${FILE_NAME}.pdf`,
        });
      }
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "Desain gagal dibuat. Coba lagi sebentar."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="design">
      <div className="design__head">
        <div>
          <h1 className="design__title">Atur desain KRS kamu</h1>
          <p className="design__meta">
            {saved.fileName}, {records.length} mata kuliah, {totalSks(records)}{" "}
            SKS
          </p>
        </div>

        <div className="design__actions">
          <button
            type="button"
            className="btn btn--light-outline btn--sm"
            onClick={onEditData}
          >
            Edit data
          </button>
          <button
            type="button"
            className="btn btn--light-outline btn--sm"
            onClick={onReupload}
          >
            Ganti KRS
          </button>
        </div>
      </div>

      <div className="card">
        {/* Langkah 1 */}
        <Step number={1} title="Format file" hint="Pilih format hasil desain.">
          <div className="chip-grid" role="radiogroup" aria-label="Format file">
            {FORMAT_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={settings.format === option.value}
                className={`chip${settings.format === option.value ? " is-selected" : ""}`}
                disabled={!option.available}
                onClick={() => update({ format: option.value })}
              >
                {option.label}
                {!option.available && <small className="chip__tag">Segera</small>}
              </button>
            ))}
          </div>
        </Step>

        {/* Langkah 2 */}
        <Step
          number={2}
          title="Tata letak"
          hint={
            LAYOUT_OPTIONS.find((option) => option.value === settings.layout)
              ?.hint ?? ""
          }
        >
          <div
            className="chip-grid chip-grid--two"
            role="radiogroup"
            aria-label="Tata letak"
          >
            {LAYOUT_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={settings.layout === option.value}
                className={`chip${settings.layout === option.value ? " is-selected" : ""}`}
                onClick={() => update({ layout: option.value })}
              >
                {option.label}
              </button>
            ))}
          </div>
        </Step>

        {/* Langkah 3 */}
        <Step
          number={3}
          title="Tema"
          hint="Geser ke samping untuk melihat tema lain. Foto tema menjadi latar hasil desain."
          muted={isText}
          note="Tema tidak dipakai untuk format teks."
        >
          <div className="theme-row" role="radiogroup" aria-label="Tema">
            {THEMES.map((theme) => {
              const selected = settings.themeId === theme.id;

              return (
                <label
                  key={theme.id}
                  className={`theme-card${selected ? " is-selected" : ""}`}
                >
                  <input
                    type="radio"
                    name="theme"
                    className="sr-only"
                    checked={selected}
                    disabled={isText}
                    onChange={() => update({ themeId: theme.id })}
                  />

                  <span className="theme-card__thumb">
                    {theme.background ? (
                      <img src={theme.background} alt="" loading="lazy" />
                    ) : (
                      <FormalPreview />
                    )}
                  </span>

                  <span className="theme-card__name">{theme.name}</span>
                </label>
              );
            })}
          </div>
        </Step>

        {/* Langkah 4 */}
        <Step
          number={4}
          title="Data yang ditampilkan"
          hint="Centang kolom yang ingin dimasukkan."
        >
          <div className="check-grid">
            {COLUMN_OPTIONS.map((option) => (
              <label key={option.key} className="check">
                <input
                  type="checkbox"
                  checked={settings.columns[option.key]}
                  onChange={() => toggleColumn(option.key)}
                />
                {option.label}
              </label>
            ))}
          </div>

          {selectedCount === 0 && (
            <p className="step__warning" role="alert">
              Pilih minimal satu kolom.
            </p>
          )}
        </Step>

        {/* Langkah 5 */}
        <Step
          number={5}
          title="Orientasi"
          hint="Pilih arah halaman hasil desain."
          muted={isText}
          note="Orientasi tidak dipakai untuk format teks."
        >
          <div className="radio-row" role="radiogroup" aria-label="Orientasi">
            <label className="radio">
              <input
                type="radio"
                name="orientation"
                checked={settings.orientation === "portrait"}
                disabled={isText}
                onChange={() => update({ orientation: "portrait" })}
              />
              Potret (20:9)
            </label>

            <label className="radio radio--soon">
              <input type="radio" name="orientation" disabled />
              Landscape
              <small className="chip__tag">Segera</small>
            </label>
          </div>
        </Step>

        {error && (
          <p className="form-error form-error--plain" role="alert">
            {error}
          </p>
        )}

        <div className="card__footer">
          <button
            type="button"
            className="btn btn--primary btn--lg"
            onClick={handleGenerate}
            disabled={busy || selectedCount === 0}
          >
            {busy ? "Membuat..." : "Generate"}
          </button>
        </div>
      </div>

      {result && (
        <ResultModal result={result} onClose={() => setResult(null)} />
      )}
    </main>
  );
}