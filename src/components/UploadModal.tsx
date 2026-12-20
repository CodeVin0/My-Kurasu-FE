import { useRef, useState, type DragEvent } from "react";

import { extractKRS, type ExtractProgress, type KRSRecord } from "../lib/extractKRS";
import Modal from "./Modal";
import { AlertIcon, CloseIcon, FileIcon, UploadIcon } from "./Icons";

const MAX_BYTES = 10 * 1024 * 1024;

interface UploadModalProps {
  onCancel: () => void;
  onExtracted: (fileName: string, records: KRSRecord[]) => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;

  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

export default function UploadModal({
  onCancel,
  onExtracted,
}: UploadModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  // Tidak null = sedang membaca PDF
  const [progress, setProgress] = useState<ExtractProgress | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const busy = progress !== null;

  function pick(candidate: File | null | undefined) {
    if (!candidate) return;

    const isPdf =
      candidate.type === "application/pdf" ||
      candidate.name.toLowerCase().endsWith(".pdf");

    if (!isPdf) {
      setError("Hanya file .pdf yang diterima. Pilih file KRS dalam format PDF.");
      return;
    }

    if (candidate.size > MAX_BYTES) {
      setError("Ukuran file lebih dari 10 MB. Pilih file yang lebih kecil.");
      return;
    }

    setError("");
    setFile(candidate);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);

    if (!busy) pick(event.dataTransfer.files[0]);
  }

  async function handleUpload() {
    if (!file || busy) return;

    setError("");
    setProgress({ label: "Membaca PDF...", value: 0 });

    try {
      const records = await extractKRS(file, setProgress);

      onExtracted(file.name, records);
    } catch (err) {
      console.error(err);

      setError(
        err instanceof Error
          ? err.message
          : "KRS tidak berhasil dibaca. Coba upload ulang."
      );
      setProgress(null);
    }
  }

  return (
    <Modal
      size="md"
      labelledBy="upload-title"
      describedBy="upload-desc"
      onClose={busy ? undefined : onCancel}
    >
      <div className="modal__header">
        <div>
          <h2 id="upload-title" className="modal__title">
            Upload KRS kamu
          </h2>
          <p id="upload-desc" className="modal__subtitle">
            Hanya file dengan format .pdf yang diterima.
          </p>
        </div>

        <button
          type="button"
          className="icon-button"
          onClick={onCancel}
          disabled={busy}
          aria-label="Tutup"
        >
          <CloseIcon size={16} />
        </button>
      </div>

      {busy ? (
        <div className="dropzone dropzone--busy" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          <p className="dropzone__title">{progress.label}</p>
          <p className="dropzone__hint">{file?.name}</p>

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
      ) : (
        <div
          className={`dropzone${dragging ? " dropzone--active" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <span className="dropzone__icon">
            {file ? <FileIcon size={22} /> : <UploadIcon size={22} />}
          </span>

          {file ? (
            <>
              <p className="dropzone__title dropzone__title--file">{file.name}</p>
              <p className="dropzone__hint">{formatSize(file.size)}, siap diupload</p>
            </>
          ) : (
            <>
              <p className="dropzone__title">Tarik dan lepas file PDF di sini</p>
              <p className="dropzone__hint">atau</p>
            </>
          )}

          <button
            type="button"
            className="btn btn--primary btn--sm"
            onClick={() => inputRef.current?.click()}
          >
            {file ? "Ganti file" : "Pilih file PDF"}
          </button>

          <p className="dropzone__hint">Ukuran maksimal 10 MB</p>

          <input
            ref={inputRef}
            type="file"
            accept=".pdf,application/pdf"
            hidden
            onChange={(event) => {
              pick(event.target.files?.[0]);
              // Izinkan memilih file yang sama lagi setelah error.
              event.target.value = "";
            }}
          />
        </div>
      )}

      {error && (
        <p className="form-error" role="alert">
          <AlertIcon size={16} />
          <span>{error}</span>
        </p>
      )}

      <div className="modal__footer modal__footer--end">
        <button
          type="button"
          className="btn btn--outline"
          onClick={onCancel}
          disabled={busy}
        >
          Batal
        </button>

        <button
          type="button"
          className="btn btn--primary"
          onClick={handleUpload}
          disabled={!file || busy}
        >
          {busy ? "Memproses..." : "Upload"}
        </button>
      </div>
    </Modal>
  );
}
