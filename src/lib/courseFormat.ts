import { DAY_NAMES, parseSchedule, sortBySchedule } from "./sortSchedule";

// Pemecah teks hasil ekstraksi untuk ditampilkan lebih rapi.

// Memisahkan kode dari nama mata kuliah. Kode adalah rangkaian huruf/angka
// (minimal 5 karakter, memuat angka) yang berdampingan dengan nama:
//   "201004-705-03-101 - Olah Raga"  -> kode "201004-705-03-101"
//   "701011012 - Fiqih dalam Kajian" -> kode "701011012"
//   "KD0013 - Praktek Tilawah"       -> kode "KD0013"
// Nama yang diawali angka pendek ("3D Modeling") tidak dianggap berkode.
export function splitCourse(value: string): { code: string | null; name: string } {
  const match = value.match(
    /^([A-Za-z]{0,5}\d[\w./-]{3,})(?:\s*[-\u2013\u2014]\s*|\s+)(.+)$/
  );

  if (!match) return { code: null, name: value };

  return { code: match[1].replace(/[-\u2013\u2014]+$/, ""), name: match[2] };
}

// "Rabu 12:40-14:20" -> { day: "Rabu", time: "12:40-14:20" }
export function splitWaktu(value: string): { day: string | null; time: string } {
  // Detik dibuang agar ringkas, juga untuk data lama yang masih memuatnya.
  const clean = value.replace(/(\d{1,2}[:.]\d{2})[:.]\d{2}/g, "$1");
  const match = clean.match(/^([A-Za-z']+)\s+(.+)$/);

  return match ? { day: match[1], time: match[2] } : { day: null, time: clean };
}

// "A; B" -> ["A", "B"]
export function splitDosen(value: string): string[] {
  return value
    .split(/\s*;\s*/)
    .map((name) => name.trim())
    .filter(Boolean);
}

// Semester yang paling sering muncul, untuk judul.
export function dominantSemester(
  records: { smt: number | null }[]
): number | null {
  const counts = new Map<number, number>();

  for (const record of records) {
    if (record.smt !== null) {
      counts.set(record.smt, (counts.get(record.smt) ?? 0) + 1);
    }
  }

  let best: number | null = null;
  let bestCount = 0;

  for (const [value, count] of counts) {
    if (count > bestCount) {
      best = value;
      bestCount = count;
    }
  }

  return best;
}

export function totalSks(records: { sks: number | null }[]): number {
  return records.reduce((sum, record) => sum + (record.sks ?? 0), 0);
}

// Nama kelompok untuk mata kuliah yang tidak punya jadwal valid.
export const NO_SCHEDULE_LABEL = "Tanpa jadwal";

export interface DayGroup<T> {
  /** "Senin" sampai "Minggu", atau NO_SCHEDULE_LABEL */
  day: string;
  items: T[];
}

// Mengelompokkan mata kuliah per hari. Urutan hari: Senin sampai Minggu;
// di dalam hari diurutkan dari jam mulai. Yang tanpa jadwal ada di akhir.
export function groupByDay<T extends { waktu: string | null }>(
  records: readonly T[]
): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];

  for (const record of sortBySchedule(records, (r) => r.waktu)) {
    const slot = parseSchedule(record.waktu);
    const day = slot ? DAY_NAMES[slot.day] : NO_SCHEDULE_LABEL;
    const last = groups[groups.length - 1];

    if (last && last.day === day) {
      last.items.push(record);
    } else {
      groups.push({ day, items: [record] });
    }
  }

  return groups;
}

// "Rabu 07:00:00-08:40:00" -> "07.00 - 08.40" (atau "07:00 - 08:40" jika
// separator ":"). Mengembalikan null jika jamnya tidak terbaca.
export function formatTimeRange(
  waktu: string | null | undefined,
  separator: "." | ":" = "."
): string | null {
  const slot = parseSchedule(waktu);

  if (!slot) return null;

  const clock = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, "0")}${separator}${String(minutes % 60).padStart(2, "0")}`;

  return slot.end > slot.start
    ? `${clock(slot.start)} - ${clock(slot.end)}`
    : clock(slot.start);
}