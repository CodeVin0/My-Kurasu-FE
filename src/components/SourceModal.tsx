import Modal from "./Modal";
import { CloseIcon, FileIcon, UploadIcon } from "./Icons";

interface SourceModalProps {
  onUseSample: () => void;
  onUpload: () => void;
  onClose: () => void;
}

// Pop-up pilihan sumber KRS (khusus mode demo, lihat lib/demo.ts).
export default function SourceModal({
  onUseSample,
  onUpload,
  onClose,
}: SourceModalProps) {
  return (
    <Modal size="md" labelledBy="source-title" onClose={onClose}>
      <div className="modal__header">
        <h2 id="source-title" className="modal__title">
          Anda memasuki masa demo website, pilih sumber KRS:
        </h2>

        <button
          type="button"
          className="icon-button"
          onClick={onClose}
          aria-label="Tutup"
        >
          <CloseIcon size={16} />
        </button>
      </div>

      <div className="source-list">
        <button
          type="button"
          className="source-option source-option--highlight"
          onClick={onUseSample}
        >
          <span className="source-option__icon">
            <FileIcon size={22} />
          </span>

          <span>
            <span className="source-option__title">Gunakan contoh file KRS</span>
            <span className="source-option__text">
              Langsung coba dengan KRS contoh, tanpa perlu menyiapkan file.
            </span>
          </span>
        </button>

        <button type="button" className="source-option" onClick={onUpload}>
          <span className="source-option__icon">
            <UploadIcon size={22} />
          </span>

          <span>
            <span className="source-option__title">Upload KRS saya</span>
            <span className="source-option__text">
              Pilih file PDF KRS dari perangkatmu sendiri.
            </span>
          </span>
        </button>
      </div>

      <div className="modal__footer modal__footer--end">
        <button type="button" className="btn btn--outline" onClick={onClose}>
          Batal
        </button>
      </div>
    </Modal>
  );
}