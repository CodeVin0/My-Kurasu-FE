import Modal from "./Modal";
import { CheckIcon } from "./Icons";

interface SuccessModalProps {
  fileName: string;
  courseCount: number;
  onContinue: () => void;
}

export default function SuccessModal({
  fileName,
  courseCount,
  onContinue,
}: SuccessModalProps) {
  return (
    <Modal size="sm" labelledBy="success-title" describedBy="success-desc">
      <div className="success">
        <span className="success__icon">
          <CheckIcon size={24} />
        </span>

        <h2 id="success-title" className="success__title">
          Upload berhasil!
        </h2>

        <p id="success-desc" className="success__text">
          {fileName} sudah terunggah dan {courseCount} mata kuliah berhasil
          dibaca. Lanjut periksa datanya.
        </p>

        <button
          type="button"
          className="btn btn--primary btn--block"
          onClick={onContinue}
        >
          Lanjutkan
        </button>
      </div>
    </Modal>
  );
}
