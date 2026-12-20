import { parseSchedule } from "./sortSchedule";

// Struktur data hasil ekstraksi
export interface KRSRecord {
  mataKuliah: string;
  kelas: string | null;
  sks: number | null;
  smt: number | null;
  ruang: string | null;
  waktu: string | null;
  dosen: string | null;
}

// Satu baris tabel mentah: 8 sel (No, Mata Kuliah, Kelas, SKS, SMT, Ruang,
// Waktu, Dosen). Teks yang terpecah ke beberapa baris dipisah dengan "\n".
export type RawRow = string[];

const DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"];

// Kesalahan OCR yang sering muncul. Tambahkan pola lain di sini jika perlu.
const TEXT_FIXES: [RegExp, string][] = [[/\bFigih\b/g, "Fiqih"]];

export function normalizeText(value: string): string {
  return value
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .trim();
}

function fixCommonErrors(value: string): string {
  return TEXT_FIXES.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    value
  );
}

// Kode mata kuliah ("KD0013 - Praktek Tilawah"): huruf yang mirip angka di
// bagian angkanya diperbaiki, mis. "KDO013" -> "KD0013".
function fixCourseCode(value: string): string {
  const separator = value.indexOf(" - ");
  if (separator < 0) return value;

  const code = value.slice(0, separator);
  const match = code.match(/^([A-Za-z]*?)([0-9OIl]{4,})$/);
  if (!match) return value;

  const digits = match[2].replace(/O/g, "0").replace(/[Il]/g, "1");

  return `${match[1]}${digits}${value.slice(separator)}`;
}

function toNumber(value: string): number | null {
  const match = value.match(/\d+/);

  return match ? Number(match[0]) : null;
}

function cleanKelas(value: string): string | null {
  const letter = value.toUpperCase().match(/[A-Z]/);

  return letter ? letter[0] : null;
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);

  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;

    for (let j = 1; j <= b.length; j++) {
      const current = row[j];

      row[j] = Math.min(
        row[j] + 1,
        row[j - 1] + 1,
        previous + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      previous = current;
    }
  }

  return row[b.length];
}

// Mencocokkan nama hari yang salah baca ("Kamls", "Jum'at") ke nama hari terdekat.
function fixDayName(word: string): string {
  const name = word.toLowerCase().replace(/'/g, "");
  if (name === "ahad") return "Minggu";

  let best = word;
  let bestDistance = 3;

  for (const day of DAYS) {
    const distance = editDistance(name, day.toLowerCase());

    if (distance < bestDistance) {
      best = day;
      bestDistance = distance;
    }
  }

  return best;
}

// "Kamis 15:30:00-\n18:00:00" -> "Kamis 15:30-18:00"
function cleanWaktu(value: string): string | null {
  const text = normalizeText(value)
    .replace(/\s*-\s*/g, "-")
    .replace(/\s*:\s*/g, ":");

  if (!text) return null;

  const match = text.match(/^([A-Za-z']+)\s*(.*)$/);
  if (!match) return text;

  // Bagian angka: huruf yang mirip angka diperbaiki ("16:2O:00" -> "16:20:00").
  const numbers = match[2]
    .replace(/[Oo]/g, "0")
    .replace(/[Il|]/g, "1")
    // Detik dibuang: "12:40:00-14:20:00" -> "12:40-14:20"
    .replace(/(\d{1,2}[:.]\d{2})[:.]\d{2}/g, "$1");

  return `${fixDayName(match[1])} ${numbers}`.trim();
}

// Satu mata kuliah bisa diampu beberapa dosen. Tiap dosen diawali tanda "-"
// di PDF; hasilnya digabung dengan "; ".
function cleanDosen(value: string): string | null {
  const marker = /^[-–—=~•·]\s*/;
  const entries: string[] = [];

  for (const rawLine of value.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    if (marker.test(line)) {
      entries.push(line.replace(marker, ""));
    } else if (entries.length > 0) {
      entries[entries.length - 1] += ` ${line}`;
    } else {
      entries.push(line);
    }
  }

  const text = entries
    .map((entry) =>
      fixCommonErrors(normalizeText(entry)).replace(/\.\.(?=\s|$)/g, ".,")
    )
    .filter(Boolean)
    .join("; ");

  return text || null;
}

// Mengubah sel-sel mentah menjadi data akhir.
export function buildRecords(rows: RawRow[]): KRSRecord[] {
  return rows
    .map(
      (cells): KRSRecord => ({
        mataKuliah: fixCourseCode(fixCommonErrors(normalizeText(cells[1] ?? ""))),
        kelas: cleanKelas(cells[2] ?? ""),
        sks: toNumber(cells[3] ?? ""),
        smt: toNumber(cells[4] ?? ""),
        ruang: normalizeText(cells[5] ?? "") || null,
        waktu: cleanWaktu(cells[6] ?? ""),
        dosen: cleanDosen(cells[7] ?? ""),
      })
    )
    .filter((row) => row.mataKuliah !== "" && !/^jumlah\b/i.test(row.mataKuliah));
}

// Memeriksa apakah hasil baca dari teks PDF masuk akal. Beberapa PDF punya
// teks dengan encoding rusak (huruf dan angka acak); hasilnya harus ditolak
// agar proses beralih ke OCR.
export function isPlausible(records: KRSRecord[]): boolean {
  if (records.length === 0) return false;

  let timed = 0;
  let validTimes = 0;
  let numericSks = 0;
  let numericSmt = 0;
  let readableNames = 0;

  for (const record of records) {
    if (record.waktu) {
      timed++;
      if (parseSchedule(record.waktu)) validTimes++;
    }

    if (record.sks !== null && record.sks <= 9) numericSks++;
    if (record.smt !== null && record.smt <= 14) numericSmt++;
    if (/[A-Za-z]{3,}/.test(record.mataKuliah)) readableNames++;
  }

  const total = records.length;

  return (
    validTimes >= 1 &&
    validTimes / timed >= 0.7 &&
    numericSks / total >= 0.6 &&
    numericSmt / total >= 0.6 &&
    readableNames / total >= 0.8
  );
}