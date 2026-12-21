import { useEffect, useState } from "react";

import "./App.css";

import ConfirmModal from "./components/ConfirmModal";
import DesignPage from "./components/DesignPage";
import Header from "./components/Header";
import { UploadIcon } from "./components/Icons";
import SampleModal from "./components/SampleModal";
import SourceModal from "./components/SourceModal";
import SuccessModal from "./components/SuccessModal";
import UploadModal from "./components/UploadModal";
import { DEMO_MODE } from "./lib/demo";
import type { KRSRecord } from "./lib/extractKRS";
import { loadSavedKRS, saveKRS, type SavedKRS } from "./lib/storage";

// Layar utama: beranda atau halaman pengaturan desain (#desain).
type View = "home" | "design";

// Urutan pop-up di beranda:
//   (mode demo: pilih sumber -> contoh KRS) atau upload -> berhasil -> konfirmasi data
type Stage = "idle" | "source" | "sample" | "upload" | "success" | "confirm";

const DESIGN_HASH = "#desain";

function viewFromLocation(hasSavedData: boolean): View {
  return window.location.hash === DESIGN_HASH && hasSavedData
    ? "design"
    : "home";
}

export default function App() {
  const [saved, setSaved] = useState<SavedKRS | null>(loadSavedKRS);
  const [view, setView] = useState<View>(() => viewFromLocation(saved !== null));
  const [stage, setStage] = useState<Stage>("idle");
  const [editing, setEditing] = useState(false);
  const [toast, setToast] = useState("");

  // Hasil ekstraksi yang sedang diperiksa (belum disimpan)
  const [extracted, setExtracted] = useState<{
    fileName: string;
    records: KRSRecord[];
  } | null>(null);

  // Tombol Back/Forward browser
  useEffect(() => {
    const sync = () => setView(viewFromLocation(loadSavedKRS() !== null));

    window.addEventListener("popstate", sync);

    return () => window.removeEventListener("popstate", sync);
  }, []);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(""), 4000);

    return () => window.clearTimeout(timer);
  }, [toast]);

  function navigate(next: View) {
    window.history.pushState(
      null,
      "",
      next === "design" ? DESIGN_HASH : window.location.pathname
    );
    setView(next);
    window.scrollTo(0, 0);
  }

  // Pintu masuk alur upload. Pada mode demo, pengguna memilih sumber KRS dulu.
  function startUpload() {
    setStage(DEMO_MODE ? "source" : "upload");
  }

  // Kembali dari upload/contoh: ke pilihan sumber (mode demo) atau tutup.
  function backToSource() {
    setStage(DEMO_MODE ? "source" : "idle");
  }

  function handleExtracted(fileName: string, records: KRSRecord[]) {
    setExtracted({ fileName, records });
    setStage("success");
  }

  function goHome() {
    setStage("idle");
    setEditing(false);
    navigate("home");
  }

  // KRS baru dikonfirmasi -> simpan, lalu ke halaman pengaturan desain
  function handleConfirmNew(records: KRSRecord[]) {
    if (!extracted) return;

    setSaved(saveKRS(extracted.fileName, records));
    setExtracted(null);
    setStage("idle");
    navigate("design");
  }

  // Data yang sudah tersimpan diedit lagi
  function handleConfirmEdit(records: KRSRecord[]) {
    if (!saved) return;

    setSaved(saveKRS(saved.fileName, records));
    setEditing(false);
    setToast("Perubahan data disimpan.");
  }

  const showDesign = view === "design" && saved !== null;

  return (
    <div className="page">
      <Header onHome={goHome} />

      {showDesign ? (
        <DesignPage
          saved={saved}
          onEditData={() => setEditing(true)}
          onReupload={() => {
            navigate("home");
            startUpload();
          }}
        />
      ) : (
        <main className="hero">
          <h1 className="hero__title">Re-Design your messy KRS</h1>

          <p className="hero__text">
            Click this button and upload your KRS schedule with .pdf file format
          </p>

          <button
            type="button"
            className="btn btn--white btn--lg"
            onClick={startUpload}
          >
            Upload KRS
            <UploadIcon size={18} />
          </button>

          {saved && (
            <button
              type="button"
              className="link-button"
              onClick={() => navigate("design")}
            >
              Lanjutkan dengan KRS tersimpan ({saved.fileName},{" "}
              {saved.records.length} mata kuliah)
            </button>
          )}
        </main>
      )}

      {stage === "source" && (
        <SourceModal
          onUseSample={() => setStage("sample")}
          onUpload={() => setStage("upload")}
          onClose={() => setStage("idle")}
        />
      )}

      {stage === "sample" && (
        <SampleModal onBack={backToSource} onExtracted={handleExtracted} />
      )}

      {stage === "upload" && (
        <UploadModal onCancel={backToSource} onExtracted={handleExtracted} />
      )}

      {stage === "success" && extracted && (
        <SuccessModal
          fileName={extracted.fileName}
          courseCount={extracted.records.length}
          onContinue={() => setStage("confirm")}
        />
      )}

      {stage === "confirm" && extracted && (
        <ConfirmModal
          fileName={extracted.fileName}
          records={extracted.records}
          onBack={startUpload}
          onConfirm={handleConfirmNew}
        />
      )}

      {editing && saved && (
        <ConfirmModal
          fileName={saved.fileName}
          records={saved.records}
          backLabel="Batal"
          onBack={() => setEditing(false)}
          onConfirm={handleConfirmEdit}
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