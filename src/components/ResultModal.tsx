import { useRef, useState } from "react";

import Modal from "./Modal";
import { CloseIcon } from "./Icons";

export type ResultState =
  | { kind: "pdf"; blob: Blob; pages: string[]; fileName: string }
  | { kind: "text"; text: string; fileName: string };

interface ResultModalProps {
  result: ResultState;
  onClose: () => void;
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ResultModal({ result, onClose }: ResultModalProps) {
  const [copied, setCopied] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);

  async function copyText() {
    if (result.kind !== "text") return;

    try {
      await navigator.clipboard.writeText(result.text);
    } catch {
      // Cadangan untuk browser yang menolak Clipboard API.
      textRef.current?.select();
      document.execCommand("copy");
    }

    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Modal
      size="lg"
      labelledBy="result-title"
      describedBy="result-desc"
      onClose={onClose}
    >
      <div className="modal__header">
        <div>
          <h2 id="result-title" className="modal__title">
            Desain siap!
          </h2>
          <p id="result-desc" className="modal__subtitle">
            {result.fileName}
          </p>
        </div>

        <button
          type="button"
          className="icon-button"
          onClick={onClose}
          aria-label="Tutup"
        >
          <CloseIcon size={16} />
        </button>
      </div>

      <div className="modal__body">
        {result.kind === "pdf" ? (
          <div className="preview-scroll">
            {result.pages.map((src, index) => (
              <img
                key={index}
                className="preview-page"
                src={src}
                alt={`Pratinjau halaman ${index + 1}`}
              />
            ))}
          </div>
        ) : (
          <textarea
            ref={textRef}
            className="result-text"
            readOnly
            value={result.text}
            aria-label="Hasil teks KRS"
          />
        )}
      </div>

      <div className="modal__footer modal__footer--end">
        <button type="button" className="btn btn--outline" onClick={onClose}>
          Ubah desain
        </button>

        {result.kind === "pdf" ? (
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => downloadBlob(result.blob, result.fileName)}
          >
            Unduh PDF
          </button>
        ) : (
          <>
            <button type="button" className="btn btn--outline" onClick={copyText}>
              {copied ? "Tersalin" : "Salin teks"}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() =>
                downloadBlob(
                  new Blob([result.text], { type: "text/plain;charset=utf-8" }),
                  result.fileName
                )
              }
            >
              Unduh .txt
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}