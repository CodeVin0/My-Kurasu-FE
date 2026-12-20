// Pengurutan mata kuliah berdasarkan hari dan jam mulai.
// Contoh waktu yang dikenali: "Rabu 12:40:00-14:20:00", "Senin 16.20-18.00"

const DAYS = ["senin", "selasa", "rabu", "kamis", "jumat", "sabtu", "minggu"];

// Nama hari dengan huruf kapital di depan, urutannya sama dengan ScheduleSlot.day.
export const DAY_NAMES = DAYS.map((day) => day[0].toUpperCase() + day.slice(1));

export interface ScheduleSlot {
  /** 0 = Senin ... 6 = Minggu */
  day: number;
  /** Jam mulai, dalam menit sejak 00:00 */
  start: number;
  /** Jam selesai, dalam menit sejak 00:00 (sama dengan start jika tidak ada) */
  end: number;
}

const PATTERN =
  /^([A-Za-z']+)\s+(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?(?:\s*-\s*(\d{1,2})[:.](\d{2}))?/;

export function parseSchedule(
  waktu: string | null | undefined
): ScheduleSlot | null {
  if (!waktu) return null;

  const match = waktu.trim().match(PATTERN);
  if (!match) return null;

  // "Jum'at" dan "Ahad" juga dikenali.
  let name = match[1].toLowerCase().replace(/'/g, "");
  if (name === "ahad") name = "minggu";

  const day = DAYS.indexOf(name);
  if (day === -1) return null;

  const start = Number(match[2]) * 60 + Number(match[3]);
  const end = match[4] ? Number(match[4]) * 60 + Number(match[5]) : start;

  return { day, start, end };
}

// Mengurutkan dari hari dan jam mulai paling awal.
// Item tanpa jadwal yang valid ditaruh paling akhir, urutan aslinya dipertahankan.
export function sortBySchedule<T>(
  items: readonly T[],
  getWaktu: (item: T) => string | null | undefined
): T[] {
  return items
    .map((item, index) => ({
      item,
      index,
      slot: parseSchedule(getWaktu(item)),
    }))
    .sort((a, b) => {
      if (a.slot && b.slot) {
        return (
          a.slot.day - b.slot.day ||
          a.slot.start - b.slot.start ||
          a.slot.end - b.slot.end ||
          a.index - b.index
        );
      }

      if (a.slot) return -1;
      if (b.slot) return 1;

      return a.index - b.index;
    })
    .map((entry) => entry.item);
}