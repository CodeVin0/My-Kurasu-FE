import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";

import type { KRSRecord } from "../lib/extractKRS";
import { sortBySchedule } from "../lib/sortSchedule";
import Modal from "./Modal";
import { AlertIcon, PlusIcon, SortIcon, TrashIcon } from "./Icons";

// Saat diedit, semua nilai disimpan sebagai teks agar kolom bisa dikosongkan.
interface DraftRow {
  id: number;
  mataKuliah: string;
  kelas: string;
  sks: string;
  smt: string;
  ruang: string;
  waktu: string;
  dosen: string;
}

type Field = Exclude<keyof DraftRow, "id">;

const NUMBER_PATTERN = /^\d{1,2}$/;
const CLASS_PATTERN = /^[A-Za-z0-9]{1,3}$/;
const TIME_PATTERN =
  /^(Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu)\s+\d{1,2}[:.]\d{2}([:.]\d{2})?\s*-\s*\d{1,2}[:.]\d{2}([:.]\d{2})?$/i;

function toDraft(records: KRSRecord[]): DraftRow[] {
  return records.map((record, index) => ({
    id: index + 1,
    mataKuliah: record.mataKuliah,
    kelas: record.kelas ?? "",
    sks: record.sks?.toString() ?? "",
    smt: record.smt?.toString() ?? "",
    ruang: record.ruang ?? "",
    waktu: record.waktu ?? "",
    dosen: record.dosen ?? "",
  }));
}

function toRecord(row: DraftRow): KRSRecord {
  const text = (value: string) => value.trim() || null;
  const number = (value: string) => (value.trim() ? Number(value) : null);

  return {
    mataKuliah: row.mataKuliah.trim(),
    kelas: text(row.kelas),
    sks: number(row.sks),
    smt: number(row.smt),
    ruang: text(row.ruang),
    waktu: text(row.waktu),
    dosen: text(row.dosen),
  };
}

// Error = harus diperbaiki sebelum lanjut. Warning = sebaiknya dicek lagi.
function inspect(row: DraftRow) {
  const errors = new Set<Field>();
  const warnings = new Set<Field>();

  if (!row.mataKuliah.trim()) errors.add("mataKuliah");
  if (row.kelas.trim() && !CLASS_PATTERN.test(row.kelas.trim())) errors.add("kelas");
  if (row.sks.trim() && !NUMBER_PATTERN.test(row.sks.trim())) errors.add("sks");
  if (row.smt.trim() && !NUMBER_PATTERN.test(row.smt.trim())) errors.add("smt");
  if (row.waktu.trim() && !TIME_PATTERN.test(row.waktu.trim())) warnings.add("waktu");

  return { errors, warnings };
}

interface ConfirmModalProps {
  fileName: string;
  records: KRSRecord[];
  /** Teks tombol kembali, mis. "Upload ulang" atau "Batal". */
  backLabel?: string;
  onBack: () => void;
  onConfirm: (records: KRSRecord[]) => void;
}

export default function ConfirmModal({
  fileName,
  records,
  backLabel = "Upload ulang",
  onBack,
  onConfirm,
}: ConfirmModalProps) {
  // Mata kuliah langsung diurutkan dari hari dan jam mulai paling awal.
  const [rows, setRows] = useState<DraftRow[]>(() =>
    sortBySchedule(toDraft(records), (row) => row.waktu)
  );
  const nextId = useRef(records.length + 1);
  const [focusId, setFocusId] = useState<number | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Setelah baris baru ditambahkan, fokuskan kolom mata kuliahnya.
  useEffect(() => {
    if (focusId === null) return;

    const field = bodyRef.current?.querySelector<HTMLElement>(
      `[data-row="${focusId}"] textarea`
    );

    field?.scrollIntoView({ block: "nearest" });
    field?.focus();
    setFocusId(null);
  }, [focusId, rows]);

  const summary = useMemo(() => {
    let errorRows = 0;
    let warningRows = 0;
    let totalSks = 0;

    for (const row of rows) {
      const { errors, warnings } = inspect(row);

      if (errors.size > 0) errorRows++;
      if (warnings.size > 0) warningRows++;
      if (NUMBER_PATTERN.test(row.sks.trim())) totalSks += Number(row.sks);
    }

    return { errorRows, warningRows, totalSks };
  }, [rows]);

  function update(id: number, field: Field, value: string) {
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    );
  }

  function remove(id: number) {
    setRows((current) => current.filter((row) => row.id !== id));
  }

  function resort() {
    setRows((current) => sortBySchedule(current, (row) => row.waktu));
  }

  function add() {
    const id = nextId.current++;

    setRows((current) => [
      ...current,
      { id, mataKuliah: "", kelas: "", sks: "", smt: "", ruang: "", waktu: "", dosen: "" },
    ]);
    setFocusId(id);
  }

  const canConfirm = rows.length > 0 && summary.errorRows === 0;

  return (
    <Modal size="xl" labelledBy="confirm-title" describedBy="confirm-desc">
      <div className="modal__header">
        <div>
          <h2 id="confirm-title" className="modal__title">
            Periksa data KRS kamu
          </h2>
          <p id="confirm-desc" className="modal__subtitle">
            Hasil baca dari {fileName}. Perbaiki kolom yang tidak sesuai sebelum
            lanjut.
          </p>
        </div>
      </div>

      <div className="modal__body" ref={bodyRef}>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th className="col-no">No</th>
                <th className="col-course">Mata kuliah</th>
                <th className="col-short">Kelas</th>
                <th className="col-short">SKS</th>
                <th className="col-short">SMT</th>
                <th className="col-room">Ruang</th>
                <th className="col-time">Waktu</th>
                <th className="col-lecturer">Dosen</th>
                <th className="col-action">
                  <span className="sr-only">Hapus baris</span>
                </th>
              </tr>
            </thead>

            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="data-table__empty">
                    Belum ada mata kuliah. Tambahkan satu untuk melanjutkan.
                  </td>
                </tr>
              )}

              {rows.map((row, index) => {
                const { errors, warnings } = inspect(row);
                const label = `baris ${index + 1}`;

                const props = (field: Field, name: string) => ({
                  className: `cell${
                    field === "sks" || field === "smt" || field === "kelas"
                      ? " cell--center"
                      : ""
                  }`,
                  value: row[field],
                  "aria-label": `${name} ${label}`,
                  "aria-invalid": errors.has(field) || undefined,
                  "data-warn": warnings.has(field) || undefined,
                  title: warnings.has(field)
                    ? "Format waktu tidak dikenali, contoh: Rabu 12:40-14:20"
                    : undefined,
                  onChange: (
                    event: ChangeEvent<
                      HTMLInputElement | HTMLTextAreaElement
                    >
                  ) => update(row.id, field, event.target.value),
                });

                return (
                  <tr key={row.id} data-row={row.id}>
                    <td className="col-no">{index + 1}</td>

                    <td>
                      <textarea rows={2} placeholder="Nama mata kuliah" {...props("mataKuliah", "Mata kuliah")} />
                    </td>
                    <td>
                      <input type="text" maxLength={3} placeholder="-" {...props("kelas", "Kelas")} />
                    </td>
                    <td>
                      <input type="text" inputMode="numeric" maxLength={2} placeholder="-" {...props("sks", "SKS")} />
                    </td>
                    <td>
                      <input type="text" inputMode="numeric" maxLength={2} placeholder="-" {...props("smt", "Semester")} />
                    </td>
                    <td>
                      <input type="text" placeholder="-" {...props("ruang", "Ruang")} />
                    </td>
                    <td>
                      <input type="text" placeholder="-" {...props("waktu", "Waktu")} />
                    </td>
                    <td>
                      <textarea rows={2} placeholder="-" {...props("dosen", "Dosen")} />
                    </td>

                    <td className="col-action">
                      <button
                        type="button"
                        className="icon-button icon-button--danger"
                        onClick={() => remove(row.id)}
                        aria-label={`Hapus ${label}`}
                      >
                        <TrashIcon size={16} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="table-tools">
          <button type="button" className="text-button" onClick={add}>
            <PlusIcon size={16} />
            Tambah mata kuliah
          </button>

          <button type="button" className="text-button" onClick={resort}>
            <SortIcon size={16} />
            Urutkan ulang berdasarkan jadwal
          </button>
        </div>
      </div>

      <div className="modal__footer">
        <div className="summary" aria-live="polite">
          <p className="summary__main">
            {rows.length} mata kuliah, total {summary.totalSks} SKS
          </p>

          {summary.errorRows > 0 ? (
            <p className="summary__note summary__note--error">
              <AlertIcon size={14} />
              {summary.errorRows} baris punya isian tidak valid (ditandai merah).
            </p>
          ) : summary.warningRows > 0 ? (
            <p className="summary__note summary__note--warn">
              <AlertIcon size={14} />
              {summary.warningRows} jadwal waktunya tidak biasa, cek lagi
              (ditandai kuning).
            </p>
          ) : null}
        </div>

        <div className="modal__actions">
          <button type="button" className="btn btn--outline" onClick={onBack}>
            {backLabel}
          </button>

          <button
            type="button"
            className="btn btn--primary"
            disabled={!canConfirm}
            onClick={() =>
              onConfirm(sortBySchedule(rows.map(toRecord), (r) => r.waktu))
            }
          >
            Konfirmasi data
          </button>
        </div>
      </div>
    </Modal>
  );
}