import { useEffect, useRef, useState } from "react";

import { SAMPLE_KRS_FILE_NAME, loadSampleFile } from "../lib/demo";
import { extractKRS, type ExtractProgress, type KRSRecord } from "../lib/extractKRS";
import Modal from "./Modal";
import { AlertIcon } from "./Icons";

interface SampleModalProps {
  /** Kembali ke pilihan sumber. */
  onBack: () => void;
  onExtracted: (fileName: string, records: KRSRecord[]) => void;
}

// Membaca contoh KRS bawaan (mode demo): ambil file, lalu ekstraksi seperti
// pada file yang diunggah. Dimulai otomatis begitu pop-up terbuka.
export default function SampleModal({ onBack, onExtracted }: SampleModalProps) {
  const [progress, setProgress] = useState<ExtractProgress>({
    label: "Mengambil contoh KRS...",
    value: 0,
  });
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const lastStarted = useRef(-1);

  useEffect(() => {
    // Satu proses per percobaan (React StrictMode memanggil efek dua kali).
    if (lastStarted.current === attempt) return;
    lastStarted.current = attempt;

    (async () => {
      try {
        const file = await loadSampleFile();
        const records = await extractKRS(file, setProgress);

        onExtracted(file.name, records);
      } catch (err) {
        console.error(err);
        setError(
          err instanceof Error
            ? err.message
            : "Contoh KRS tidak berhasil dibaca. Coba lagi."
        );
      }
    })();
  }, [attempt, onExtracted]);

  function retry() {
    setError("");
    setProgress({ label: "Mengambil contoh KRS...", value: 0 });
    setAttempt((current) => current + 1);
  }

  return (
    <Modal size="md" labelledBy="sample-title" describedBy="sample-desc">
      <div className="modal__header">
        <div>
          <h2 id="sample-title" className="modal__title">
            Membaca contoh KRS
          </h2>
          <p id="sample-desc" className="modal__subtitle">
            {SAMPLE_KRS_FILE_NAME}
          </p>
        </div>
      </div>

      {error ? (
        <p className="form-error" role="alert">
          <AlertIcon size={16} />
          <span>{error}</span>
        </p>
      ) : (
        <div className="dropzone dropzone--busy" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <p className="dropzone__title">{progress.label}</p>

          <div
            className="progress"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress.value * 100)}
          >
            <div
              className="progress__bar"
              style={{ width: `${Math.round(progress.value * 100)}%` }}
            />
          </div>

          <p className="dropzone__hint">
            Proses ini berjalan di browser dan bisa memakan waktu sekitar
            setengah menit.
          </p>
        </div>
      )}

      {error && (
        <div className="modal__footer modal__footer--end">
          <button type="button" className="btn btn--outline" onClick={onBack}>
            Kembali
          </button>
          <button type="button" className="btn btn--primary" onClick={retry}>
            Coba lagi
          </button>
        </div>
      )}
    </Modal>
  );
}