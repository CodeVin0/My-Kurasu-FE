// Pilihan yang bisa diatur pengguna di halaman "Atur desain KRS kamu".

// Kolom yang benar-benar menjadi kolom tabel.
export type TableColumn = "mataKuliah" | "waktu" | "ruang" | "dosen" | "smt" | "sks";

// Pilihan di halaman pengaturan. "kode" bukan kolom sendiri: kode mata kuliah
// tampil di bawah nama mata kuliah (atau sendirian jika nama tidak dipilih).
export type ColumnKey = TableColumn | "kode";

// Urutan tampilan di halaman pengaturan (dua kolom, dibaca per baris).
export const COLUMN_OPTIONS: { key: ColumnKey; label: string }[] = [
  { key: "mataKuliah", label: "Mata kuliah" },
  { key: "kode", label: "Kode mata kuliah" },
  { key: "waktu", label: "Waktu" },
  { key: "dosen", label: "Dosen" },
  { key: "ruang", label: "Ruangan" },
  { key: "smt", label: "Semester" },
  { key: "sks", label: "SKS" },
];

// Urutan kolom pada hasil desain gambar: Mata Kuliah, Waktu, Ruangan, ...
export const DESIGN_ORDER: TableColumn[] = [
  "mataKuliah",
  "waktu",
  "ruang",
  "dosen",
  "sks",
  "smt",
];

// Urutan kolom pada versi lain (sama seperti KRS aslinya).
export const TABLE_ORDER: TableColumn[] = [
  "mataKuliah",
  "sks",
  "smt",
  "ruang",
  "waktu",
  "dosen",
];

export type OutputFormat = "xlsx" | "pdf" | "png" | "text";

export const FORMAT_OPTIONS: {
  value: OutputFormat;
  label: string;
  available: boolean;
}[] = [
  { value: "xlsx", label: ".xlsx (Excel)", available: false },
  { value: "pdf", label: ".pdf", available: true },
  { value: "png", label: ".png", available: false },
  { value: "text", label: "Teks", available: true },
];

// Tata letak: dikelompokkan per hari, atau satu daftar biasa.
export type Layout = "byDay" | "normal";

export const LAYOUT_OPTIONS: { value: Layout; label: string; hint: string }[] = [
  {
    value: "byDay",
    label: "Pisahkan berdasarkan hari",
    hint: "Mata kuliah dikelompokkan per hari, dari Senin sampai Minggu.",
  },
  {
    value: "normal",
    label: "Normal",
    hint: "Semua mata kuliah dalam satu daftar, urut dari hari dan jam paling awal.",
  },
];

export type Orientation = "portrait" | "landscape";

export interface DesignSettings {
  format: OutputFormat;
  layout: Layout;
  themeId: string;
  columns: Record<ColumnKey, boolean>;
  orientation: Orientation;
}

export const DEFAULT_SETTINGS: DesignSettings = {
  format: "pdf",
  layout: "byDay",
  themeId: "gaya-1",
  columns: {
    mataKuliah: true,
    kode: false,
    waktu: true,
    ruang: true,
    dosen: false,
    smt: false,
    sks: false,
  },
  orientation: "portrait",
};