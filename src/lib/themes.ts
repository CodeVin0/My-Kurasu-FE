import image1 from "../assets/background/image_1.png";
import image2 from "../assets/background/image_2.png";
import image3 from "../assets/background/image_3.png";
import image4 from "../assets/background/image_4.png";
import image5 from "../assets/background/image_5.png";

// Tampilan hasil desain: container kaca ("glassmorphism") di atas gambar latar.
// Nilai warna diukur dari gambar contoh masing-masing tema.

export interface GlassStyle {
  /** Kekuatan blur latar di dalam container (piksel pada lebar desain 1080). */
  blur: number;
  /** Warna tint di atas latar yang diburamkan. */
  tint: string;
  /** Gradien garis tepi, dari kiri-atas ke kanan-bawah. */
  border: [string, string];
  borderWidth: number;
  /** Cahaya di sekeliling container (opsional). */
  glow?: string;
  /** Kilau putih lembut di bagian atas-kiri (kesan kaca). */
  sheen: boolean;
}

export interface Palette {
  title: string;
  subtitle: string;
  subtitleWeight: number;
  /** Garis di kiri dan kanan judul, gradien dari kiri ke kanan. */
  titleLine: [string, string];
  /** Ujung garis judul membulat. */
  roundLines: boolean;
  /** Warna judul hari; dipakai bergantian per hari. */
  days: string[];
  columnHeader: string;
  text: string;
  textMuted: string;
  /** Garis di bawah judul kolom. */
  headLine: string;
  /** Garis pemisah antar baris. */
  rowLine: string;
  /** Bayangan tipis di bawah judul berwarna (opsional), agar tetap terbaca. */
  textShadow?: string;
  /** Kontur gelap tipis di sekeliling judul berwarna (opsional). */
  textOutline?: string;
}

export interface Theme {
  id: string;
  name: string;
  /** Gambar latar. null = latar polos berwarna (tema formal). */
  background: string | null;
  /** Gradien latar polos jika tidak ada gambar (atas, bawah). */
  pageGradient: [string, string];
  /** Jarak container dari tepi kiri/kanan, sebagai bagian dari lebar halaman. */
  insetX: number;
  glass: GlassStyle;
  palette: Palette;
}

const WHITE_LINES = {
  headLine: "rgba(255,255,255,0.82)",
  rowLine: "rgba(255,255,255,0.5)",
};

// Untuk menambah tema: tambahkan satu objek di sini. Untuk tema bergambar,
// simpan gambarnya di src/assets/background lalu impor di atas.
export const THEMES: Theme[] = [
  {
    id: "formal-1",
    name: "Formal 1",
    background: null,
    pageGradient: ["#f3eeff", "#ddd0ff"],
    insetX: 0.085,
    glass: {
      blur: 0,
      tint: "rgba(255,255,255,0.96)",
      border: ["#e0d4f7", "#cdbbf0"],
      borderWidth: 2.5,
      sheen: false,
    },
    palette: {
      title: "#1b1245",
      subtitle: "#6a28d8",
      subtitleWeight: 800,
      titleLine: ["#6a28d8", "#c026d3"],
      roundLines: true,
      days: ["#6a28d8", "#3a0d78"],
      columnHeader: "#7c5ac8",
      text: "#1b1245",
      textMuted: "#6a6490",
      headLine: "rgba(58,13,120,0.5)",
      rowLine: "rgba(58,13,120,0.16)",
    },
  },
  {
    // Kaca pecah pink-cyan
    id: "gaya-1",
    name: "Gaya 1",
    background: image1,
    pageGradient: ["#d96bf0", "#27d3f5"],
    insetX: 0.084,
    glass: {
      blur: 22,
      tint: "rgba(40,18,170,0.64)",
      border: ["rgba(255,255,255,0.95)", "rgba(255,255,255,0.35)"],
      borderWidth: 3.5,
      glow: "rgba(255,255,255,0.4)",
      sheen: true,
    },
    palette: {
      title: "#ffffff",
      subtitle: "#26f6fb",
      subtitleWeight: 800,
      titleLine: ["#3afcfd", "#3afcfd"],
      roundLines: false,
      days: ["#f58cf7", "#33f5fb"],
      columnHeader: "#76ebff",
      text: "#ffffff",
      textMuted: "rgba(255,255,255,0.72)",
      ...WHITE_LINES,
      textShadow: "rgba(12,0,55,0.4)",
      textOutline: "rgba(14,0,60,0.5)",
    },
  },
  {
    // Swirl holografik hitam (tanpa contoh; mengikuti gaya tema lain)
    id: "gaya-2",
    name: "Gaya 2",
    background: image2,
    pageGradient: ["#140c28", "#3b2a78"],
    insetX: 0.09,
    glass: {
      blur: 50,
      tint: "rgba(14,8,44,0.8)",
      border: ["rgba(196,150,255,0.95)", "rgba(80,205,255,0.8)"],
      borderWidth: 3.5,
      glow: "rgba(150,110,255,0.35)",
      sheen: false,
    },
    palette: {
      title: "#ffffff",
      subtitle: "#5ce1ff",
      subtitleWeight: 800,
      titleLine: ["#f472d0", "#5ce1ff"],
      roundLines: true,
      days: ["#f472d0", "#5ce1ff"],
      columnHeader: "#a8dcff",
      text: "#ffffff",
      textMuted: "rgba(255,255,255,0.7)",
      headLine: "rgba(255,255,255,0.7)",
      rowLine: "rgba(255,255,255,0.28)",
      textShadow: "rgba(12,0,55,0.4)",
      textOutline: "rgba(14,0,60,0.5)",
    },
  },
  {
    // Api pink-cyan
    id: "gaya-3",
    name: "Gaya 3",
    background: image3,
    pageGradient: ["#1ff0f0", "#f21fb4"],
    insetX: 0.08,
    glass: {
      blur: 26,
      tint: "rgba(42,56,190,0.64)",
      border: ["rgba(150,235,255,0.96)", "rgba(240,120,240,0.85)"],
      borderWidth: 3.5,
      glow: "rgba(140,230,255,0.35)",
      sheen: true,
    },
    palette: {
      title: "#ffffff",
      subtitle: "#6efbff",
      subtitleWeight: 800,
      titleLine: ["#f54ef1", "#26faff"],
      roundLines: true,
      days: ["#fd67fa", "#28f4ff"],
      columnHeader: "#aaf0ff",
      text: "#f9fcff",
      textMuted: "rgba(249,252,255,0.72)",
      headLine: "rgba(255,255,255,0.8)",
      rowLine: "rgba(255,255,255,0.45)",
      textShadow: "rgba(12,0,55,0.4)",
      textOutline: "rgba(14,0,60,0.5)",
    },
  },
  {
    // Sawah dan gunung
    id: "gaya-4",
    name: "Gaya 4",
    background: image4,
    pageGradient: ["#0a6be6", "#3d9a3a"],
    insetX: 0.087,
    glass: {
      blur: 50,
      tint: "rgba(0,42,112,0.6)",
      border: ["rgba(160,228,255,0.96)", "rgba(40,130,225,0.7)"],
      borderWidth: 4,
      glow: "rgba(90,195,255,0.45)",
      sheen: true,
    },
    palette: {
      title: "#ffffff",
      subtitle: "#37efff",
      subtitleWeight: 500,
      titleLine: ["#06c6fc", "#06c6fc"],
      roundLines: false,
      days: ["#1ff0ff"],
      columnHeader: "#78fcff",
      text: "#eeffff",
      textMuted: "rgba(238,255,255,0.72)",
      headLine: "rgba(190,240,255,0.85)",
      rowLine: "rgba(190,238,255,0.45)",
      textShadow: "rgba(12,0,55,0.4)",
      textOutline: "rgba(14,0,60,0.5)",
    },
  },
  {
    // Merah-biru-hitam
    id: "gaya-5",
    name: "Gaya 5",
    background: image5,
    pageGradient: ["#05080f", "#1a1f2e"],
    insetX: 0.105,
    glass: {
      blur: 40,
      tint: "rgba(8,16,30,0.93)",
      border: ["#2f86f0", "#1e5fc8"],
      borderWidth: 3.5,
      glow: "rgba(40,120,240,0.4)",
      sheen: false,
    },
    palette: {
      title: "#ffffff",
      subtitle: "#2e7df2",
      subtitleWeight: 800,
      titleLine: ["#1f86f5", "#1f86f5"],
      roundLines: false,
      days: ["#2f86f5"],
      columnHeader: "#c9d3e6",
      text: "#ffffff",
      textMuted: "rgba(210,225,250,0.72)",
      headLine: "rgba(120,160,230,0.7)",
      rowLine: "rgba(140,160,195,0.42)",
    },
  },
];

export function findTheme(id: string): Theme {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}