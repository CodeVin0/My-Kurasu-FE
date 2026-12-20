import { COLUMN_OPTIONS, type ColumnKey, type DesignSettings, type TableColumn } from "./designOptions";
import {
  dominantSemester,
  formatTimeRange,
  groupByDay,
  splitCourse,
  splitDosen,
  totalSks,
} from "./courseFormat";
import type { KRSRecord } from "./krsText";

// Urutan rincian pada versi teks: jadwal dulu, lalu SKS dan semester.
const DETAIL_ORDER: TableColumn[] = ["waktu", "ruang", "dosen", "sks", "smt"];

// Versi teks KRS (mudah disalin ke WhatsApp, catatan, dan sebagainya).
// Hanya kolom yang dicentang yang ikut ditampilkan.
export function generateText(
  records: KRSRecord[],
  settings: DesignSettings
): string {
  return settings.layout === "byDay"
    ? generateTextByDay(records, settings)
    : generateTextNormal(records, settings);
}

// Dikelompokkan per hari, contoh:
//
//   Rabu
//   • 07.00 - 08.40: Manajemen Basis Data - C | R.4.09 | Wildan Budiawan Zulfikar, S.T., M.Kom.
//
//
//   Kamis
//   • 07.00 - 08.40: Jaringan Komputer - C | Gedung R.3.1 | Dr. Cepy Slamet, S.T., M.Kom.
//
//   • 09.00 - 10.40: ...
//
// Satu baris = jam, lalu "nama - kelas", ruang, dosen, dan (jika dicentang)
// SKS dan semester, dipisah " | ".
function generateTextByDay(
  records: KRSRecord[],
  settings: DesignSettings
): string {
  const on = settings.columns;
  let number = 0;

  const sections = groupByDay(records).map((group) => {
    const items = group.items.map((record) => {
      number++;

      const { code, name } = splitCourse(record.mataKuliah);
      const segments: string[] = [];

      // Judul: nama dan/atau kode sesuai pilihan, diikuti kelas.
      const title = on.mataKuliah
        ? `${name}${on.kode && code ? ` (${code})` : ""}`
        : on.kode && code
          ? code
          : "";

      if (title) segments.push(record.kelas ? `${title} - ${record.kelas}` : title);
      if (on.ruang && record.ruang) segments.push(record.ruang);
      if (on.dosen && record.dosen) segments.push(splitDosen(record.dosen).join("; "));
      if (on.sks && record.sks !== null) segments.push(`${record.sks} SKS`);
      if (on.smt && record.smt !== null) segments.push(`Semester ${record.smt}`);

      const time = on.waktu ? formatTimeRange(record.waktu) : null;
      const body = segments.length > 0 ? segments.join(" | ") : `Mata kuliah ${number}`;

      return `• ${time ? `${time}: ` : ""}${body}`;
    });

    // Satu baris kosong antar mata kuliah dalam hari yang sama.
    return `${group.day}\n${items.join("\n")}`;
  });

  // Dua baris kosong antar hari.
  return sections.join("\n\n") + "\n";
}

// Satu daftar biasa (urut jadwal), dengan judul dan ringkasan di atas.
function generateTextNormal(
  records: KRSRecord[],
  settings: DesignSettings
): string {
  const on = settings.columns;
  const label = (key: ColumnKey) =>
    COLUMN_OPTIONS.find((option) => option.key === key)?.label ?? key;

  // Judul dan ringkasan
  const summary: string[] = [];
  const semester = dominantSemester(records);

  if (on.smt && semester !== null) summary.push(`Semester ${semester}`);
  if (on.sks) summary.push(`${totalSks(records)} SKS`);
  summary.push(`${records.length} mata kuliah`);

  const lines: string[] = ["KARTU RENCANA STUDI", summary.join(" | "), ""];

  // Rincian tiap mata kuliah (selain nama) sebagai "label : isi"
  const details = DETAIL_ORDER.filter((key) => on[key]);
  const width = Math.max(0, ...details.map((key) => label(key).length));

  records.forEach((record, index) => {
    const { code, name } = splitCourse(record.mataKuliah);
    const prefix = `${index + 1}. `;
    const indent = " ".repeat(prefix.length);

    // Judul: nama dan/atau kode sesuai pilihan.
    if (on.mataKuliah) {
      lines.push(`${prefix}${name}${on.kode && code ? ` (${code})` : ""}`);
    } else if (on.kode && code) {
      lines.push(`${prefix}${code}`);
    } else {
      lines.push(`${prefix}Mata kuliah ${index + 1}`);
    }

    for (const key of details) {
      const value =
        key === "sks"
          ? record.sks
          : key === "smt"
            ? record.smt
            : key === "ruang"
              ? record.ruang
              : key === "waktu"
                ? record.waktu?.replace(/(\d{1,2}[:.]\d{2})[:.]\d{2}/g, "$1") ?? null
                : record.dosen;

      const text =
        value === null || value === ""
          ? "-"
          : key === "dosen"
            ? String(value).split(/\s*;\s*/).join(", ")
            : String(value);

      lines.push(`${indent}${label(key).padEnd(width)} : ${text}`);
    }

    lines.push("");
  });

  return lines.join("\n").trimEnd() + "\n";
}