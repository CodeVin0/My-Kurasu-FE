import { useEffect, useState } from "react";

import "./App.css";

import ConfirmModal from "./components/ConfirmModal";
import { CalendarCheckIcon, UploadIcon } from "./components/Icons";
import SuccessModal from "./components/SuccessModal";
import UploadModal from "./components/UploadModal";
import type { KRSRecord } from "./lib/extractKRS";

// Urutan layar: beranda -> upload -> berhasil -> konfirmasi data
type Stage = "idle" | "upload" | "success" | "confirm";

export default function App() {
  const [stage, setStage] = useState<Stage>("idle");
  const [fileName, setFileName] = useState("");
  const [records, setRecords] = useState<KRSRecord[]>([]);
  const [toast, setToast] = useState("");

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(""), 4000);

    return () => window.clearTimeout(timer);
  }, [toast]);

  function handleExtracted(name: string, data: KRSRecord[]) {
    setFileName(name);
    setRecords(data);
    setStage("success");
  }

  function handleConfirm(confirmed: KRSRecord[]) {
    // Data final yang sudah diperiksa pengguna.
    // Langkah berikutnya (pilih format dan tema desain) dimulai dari sini.
    console.info("KRS terkonfirmasi", confirmed);

    setStage("idle");
    setToast(`Data ${confirmed.length} mata kuliah tersimpan.`);
  }

  return (
    <div className="page">
      <header className="topbar">
        <a className="brand" href="/" aria-label="RE-KRS, ke beranda">
          <span className="brand__mark">
            <CalendarCheckIcon size={20} />
          </span>
          RE-KRS
        </a>

        <nav className="topbar__actions" aria-label="Akun">
          <button type="button" className="btn btn--light-outline btn--sm">
            Login
          </button>
          <button type="button" className="btn btn--white btn--sm">
            Register
          </button>
        </nav>
      </header>

      <main className="hero">
        <h1 className="hero__title">Re-Design your messy KRS</h1>

        <p className="hero__text">
          Click this button and upload your KRS schedule with .pdf file format
        </p>

        <button
          type="button"
          className="btn btn--white btn--lg"
          onClick={() => setStage("upload")}
        >
          Upload KRS
          <UploadIcon size={18} />
        </button>
      </main>

      {stage === "upload" && (
        <UploadModal
          onCancel={() => setStage("idle")}
          onExtracted={handleExtracted}
        />
      )}

      {stage === "success" && (
        <SuccessModal
          fileName={fileName}
          courseCount={records.length}
          onContinue={() => setStage("confirm")}
        />
      )}

      {stage === "confirm" && (
        <ConfirmModal
          fileName={fileName}
          records={records}
          onBack={() => setStage("upload")}
          onConfirm={handleConfirm}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
