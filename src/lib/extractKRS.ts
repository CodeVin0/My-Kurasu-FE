import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import type { PDFPageProxy, PageViewport } from "pdfjs-dist";

import { createWorker, PSM } from "tesseract.js";

import {
  buildRecords,
  isPlausible,
  normalizeText,
  type KRSRecord,
  type RawRow,
} from "./krsText";
import { detectTableGrid, type TableGrid } from "./tableGrid";
import { assignTextToCells, positionTextItems } from "./textLayer";

export type { KRSRecord } from "./krsText";

// Konfigurasi PDF.js Worker untuk Vite
GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

export interface ExtractProgress {
  label: string;
  /** 0 sampai 1 */
  value: number;
}

type Report = (label: string, value: number) => void;

// ---------------------------------------------------------------------------
// 1. Menemukan halaman yang berisi tabel
// ---------------------------------------------------------------------------

// Skala render awal, dan lebar tabel (piksel) yang menjadi target. Semua
// ukuran margin OCR di bawah dituning untuk tabel selebar ini, jadi halaman
// di-render ulang bila tabelnya jauh lebih besar atau kecil (mis. landscape).
const INITIAL_SCALE = 2.5;
const TARGET_TABLE_WIDTH = 1220;
const SCALE_TOLERANCE = 0.12;
const MAX_PAGES_TO_SCAN = 3;

interface TablePage {
  page: PDFPageProxy;
  viewport: PageViewport;
  canvas: HTMLCanvasElement;
  grid: TableGrid;
}

async function renderPage(page: PDFPageProxy, scale: number) {
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);

  const context = canvas.getContext("2d", { willReadFrequently: true });

  if (!context) {
    throw new Error("Browser ini tidak mendukung canvas.");
  }

  // pdfjs-dist versi baru mewajibkan `canvas`, versi lama belum mengenalnya.
  // Parameter disiapkan sebagai variabel terpisah agar tipe kedua versi diterima.
  const renderParams = { canvas, canvasContext: context, viewport };

  await page.render(renderParams).promise;

  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);

  return { viewport, canvas, grid: detectTableGrid(data, canvas.width, canvas.height) };
}

async function locateTable(
  pdf: Awaited<ReturnType<typeof getDocument>["promise"]>,
  report: Report
): Promise<TablePage> {
  const pageCount = Math.min(pdf.numPages, MAX_PAGES_TO_SCAN);

  for (let number = 1; number <= pageCount; number++) {
    const page = await pdf.getPage(number);

    report(
      number === 1 ? "Mendeteksi tabel..." : `Mencari tabel (halaman ${number})...`,
      0.1
    );

    const first = await renderPage(page, INITIAL_SCALE);

    if (!first.grid) continue;

    const tableWidth = first.grid.xs[8] - first.grid.xs[0];
    const factor = TARGET_TABLE_WIDTH / tableWidth;

    if (Math.abs(factor - 1) <= SCALE_TOLERANCE) {
      return { page, ...first, grid: first.grid };
    }

    // Tabel terlalu besar/kecil: render ulang pada skala yang sesuai.
    const scale = Math.min(Math.max(INITIAL_SCALE * factor, 1.2), 4);
    const second = await renderPage(page, scale);

    if (second.grid) {
      return { page, ...second, grid: second.grid };
    }

    return { page, ...first, grid: first.grid };
  }

  throw new Error(
    "Tabel KRS tidak ditemukan. Pastikan file adalah KRS hasil cetak dari SALAM."
  );
}

// ---------------------------------------------------------------------------
// 2. Jalur cepat: membaca teks asli PDF
// ---------------------------------------------------------------------------

async function readTextLayer(found: TablePage): Promise<KRSRecord[] | null> {
  const content = await found.page.getTextContent();

  const texts = positionTextItems(
    content.items,
    found.viewport.transform,
    found.viewport.scale
  );

  if (texts.length === 0) return null;

  const rows = assignTextToCells(texts, found.grid);
  const records = buildRecords(rows);

  // Teks PDF kadang rusak (encoding salah). Jika hasilnya tidak masuk akal,
  // kembalikan null agar OCR dipakai.
  return isPlausible(records) ? records : null;
}

// ---------------------------------------------------------------------------
// 3. Jalur OCR (untuk PDF tanpa teks asli atau dengan teks rusak)
// ---------------------------------------------------------------------------

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Jumlah piksel gelap minimum agar sel dianggap berisi teks.
const MIN_DARK_PIXELS = 10;

// Margin sel teks (piksel) agar garis border tidak ikut terbaca. Margin bawah
// sengaja kecil: teks menempel ke garis bawah sel, sehingga ekor huruf "g",
// "y", "q" terpotong jika margin terlalu besar.
const TEXT_INSET = { left: 4, right: 4, top: 3, bottom: 1 };
const TEXT_UPSCALE = 2;
const TEXT_PAD = 24;

// Margin sel pendek (kelas, SKS, SMT): isinya satu karakter di tengah sel.
const SHORT_INSET = { x: 6, y: 5 };

// Tinggi karakter (piksel) setelah diperbesar. Tiap ukuran memberi satu
// "suara" pada voting, sehingga satu kegagalan OCR tidak menentukan hasil.
const GLYPH_HEIGHTS = [40, 56, 72];
const GLYPH_PAD = 30;

// Semua kolom teks dibaca sebagai blok karena isinya bisa terpecah ke
// beberapa baris (mata kuliah, waktu, dosen, dan kadang ruang).
const TEXT_PSM: Record<number, PSM> = {
  1: PSM.SINGLE_BLOCK, // Mata Kuliah
  5: PSM.SINGLE_BLOCK, // Ruang
  6: PSM.SINGLE_BLOCK, // Waktu
  7: PSM.SINGLE_BLOCK, // Dosen
};

const SHORT_CONFIG: Record<number, { whitelist: string; pattern: RegExp }> = {
  2: { whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ", pattern: /^[A-Z]$/ }, // Kelas
  3: { whitelist: "0123456789", pattern: /^\d{1,2}$/ }, // SKS
  4: { whitelist: "0123456789", pattern: /^\d{1,2}$/ }, // SMT
};

type Worker = Awaited<ReturnType<typeof createWorker>>;

// Mencari kotak yang membungkus semua piksel gelap pada suatu area.
function findInk(source: HTMLCanvasElement, area: Box): Box | null {
  const ctx = source.getContext("2d");
  if (!ctx || area.w <= 0 || area.h <= 0) return null;

  const { data } = ctx.getImageData(area.x, area.y, area.w, area.h);

  let minX = area.w;
  let minY = area.h;
  let maxX = -1;
  let maxY = -1;
  let count = 0;

  for (let py = 0; py < area.h; py++) {
    for (let px = 0; px < area.w; px++) {
      const i = (py * area.w + px) * 4;

      if ((data[i] + data[i + 1] + data[i + 2]) / 3 < 160) {
        count++;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
    }
  }

  if (count < MIN_DARK_PIXELS) return null;

  return {
    x: area.x + minX,
    y: area.y + minY,
    w: maxX - minX + 1,
    h: maxY - minY + 1,
  };
}

// Menyalin sebuah area ke canvas baru berlatar putih, diperbesar dan diberi padding.
function renderRegion(
  source: HTMLCanvasElement,
  box: Box,
  scale: number,
  pad: number
): HTMLCanvasElement | null {
  const out = document.createElement("canvas");
  out.width = Math.ceil(box.w * scale + pad * 2);
  out.height = Math.ceil(box.h * scale + pad * 2);

  const ctx = out.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    source,
    box.x,
    box.y,
    box.w,
    box.h,
    pad,
    pad,
    box.w * scale,
    box.h * scale
  );

  return out;
}

// Area dalam sel (sudah dikurangi margin).
function cellArea(
  grid: TableGrid,
  row: number,
  col: number,
  inset: { left: number; right: number; top: number; bottom: number }
): Box {
  const x = Math.round(grid.xs[col] + inset.left);
  const y = Math.round(grid.ys[row] + inset.top);

  return {
    x,
    y,
    w: Math.round(grid.xs[col + 1] - inset.right) - x,
    h: Math.round(grid.ys[row + 1] - inset.bottom) - y,
  };
}

// Membaca satu kolom teks. Baris yang tidak ada di `rows` dibiarkan kosong.
// Pemisah baris ("\n") dipertahankan agar daftar dosen bisa dipisahkan.
async function readTextColumn(
  worker: Worker,
  canvas: HTMLCanvasElement,
  grid: TableGrid,
  col: number,
  rows: number[]
): Promise<string[]> {
  const result: string[] = Array(grid.ys.length - 1).fill("");

  await worker.setParameters({
    tessedit_pageseg_mode: TEXT_PSM[col],
    tessedit_char_whitelist: "",
  });

  for (const row of rows) {
    const area = cellArea(grid, row, col, TEXT_INSET);

    // Lewati sel kosong.
    if (!findInk(canvas, area)) continue;

    const image = renderRegion(canvas, area, TEXT_UPSCALE, TEXT_PAD);
    if (!image) continue;

    const { data } = await worker.recognize(image);
    result[row] = data.text.trim();
  }

  return result;
}

// Membaca satu kolom pendek (kelas, SKS, SMT) dengan voting.
// Setiap sel dibaca beberapa kali (3 ukuran x 2 mode OCR). Hasil yang valid
// dikumpulkan dan dipilih berdasarkan total confidence.
//
// Mode SINGLE_CHAR sengaja tidak dipakai: dengan model bahasa yang diunduh
// browser, mode itu sering mengembalikan kosong untuk huruf tunggal seperti
// "A". SINGLE_WORD dan RAW_LINE jauh lebih andal.
async function readShortColumn(
  worker: Worker,
  canvas: HTMLCanvasElement,
  grid: TableGrid,
  col: number,
  rows: number[]
): Promise<string[]> {
  const { whitelist, pattern } = SHORT_CONFIG[col];
  const result: string[] = Array(grid.ys.length - 1).fill("");

  // 1) Siapkan gambar tiap sel: dipotong tepat pada karakternya.
  const variants = new Map<number, HTMLCanvasElement[]>();

  for (const row of rows) {
    const area = cellArea(grid, row, col, {
      left: SHORT_INSET.x,
      right: SHORT_INSET.x,
      top: SHORT_INSET.y,
      bottom: SHORT_INSET.y,
    });

    const ink = findInk(canvas, area);
    if (!ink) continue; // sel kosong

    const images: HTMLCanvasElement[] = [];

    for (const height of GLYPH_HEIGHTS) {
      const scale = Math.min(height / ink.h, 8);
      const image = renderRegion(canvas, ink, scale, GLYPH_PAD);
      if (image) images.push(image);
    }

    variants.set(row, images);
  }

  // 2) Baca setiap gambar dan kumpulkan suara.
  const votes = new Map<number, Map<string, number>>();

  for (const psm of [PSM.SINGLE_WORD, PSM.RAW_LINE]) {
    await worker.setParameters({
      tessedit_pageseg_mode: psm,
      tessedit_char_whitelist: whitelist,
    });

    for (const [row, images] of variants) {
      const rowVotes = votes.get(row) ?? new Map<string, number>();
      votes.set(row, rowVotes);

      for (const image of images) {
        const { data } = await worker.recognize(image);
        const value = data.text.replace(/\s+/g, "").toUpperCase();

        if (!pattern.test(value)) continue;

        rowVotes.set(
          value,
          (rowVotes.get(value) ?? 0) + Math.max(data.confidence, 1)
        );
      }
    }
  }

  // 3) Pilih hasil dengan suara terbanyak.
  for (const row of variants.keys()) {
    const rowVotes = votes.get(row);

    if (!rowVotes || rowVotes.size === 0) {
      console.warn(
        `Sel baris ${row + 1}, kolom ${col} berisi tulisan tetapi tidak terbaca.`
      );
      continue;
    }

    result[row] = [...rowVotes.entries()].sort((a, b) => b[1] - a[1])[0][0];
  }

  return result;
}

async function readWithOCR(
  found: TablePage,
  report: Report
): Promise<KRSRecord[]> {
  const { canvas, grid } = found;
  const rowCount = grid.ys.length - 1;
  const allRows = Array.from({ length: rowCount }, (_, i) => i);

  report("Menyiapkan OCR...", 0.2);

  const worker = await createWorker("ind+eng", 1);

  try {
    // Kolom Mata Kuliah dibaca dulu untuk mengetahui baris mana yang berisi.
    report("Membaca mata kuliah...", 0.25);
    const course = await readTextColumn(worker, canvas, grid, 1, allRows);

    const filledRows = allRows.filter((row) => normalizeText(course[row]) !== "");

    // Kolom lain hanya dibaca pada baris yang berisi.
    report("Membaca kelas...", 0.35);
    const kelas = await readShortColumn(worker, canvas, grid, 2, filledRows);

    report("Membaca SKS...", 0.45);
    const sks = await readShortColumn(worker, canvas, grid, 3, filledRows);

    report("Membaca semester...", 0.55);
    const smt = await readShortColumn(worker, canvas, grid, 4, filledRows);

    report("Membaca ruang...", 0.65);
    const ruang = await readTextColumn(worker, canvas, grid, 5, filledRows);

    report("Membaca waktu...", 0.75);
    const waktu = await readTextColumn(worker, canvas, grid, 6, filledRows);

    report("Membaca dosen...", 0.85);
    const dosen = await readTextColumn(worker, canvas, grid, 7, filledRows);

    const rows: RawRow[] = filledRows.map((row) => [
      "",
      course[row],
      kelas[row],
      sks[row],
      smt[row],
      ruang[row],
      waktu[row],
      dosen[row],
    ]);

    return buildRecords(rows);
  } finally {
    await worker.terminate();
  }
}

// ---------------------------------------------------------------------------
// 4. Fungsi utama
// ---------------------------------------------------------------------------

function friendlyPdfError(err: unknown): Error {
  if (err instanceof Error) {
    if (err.name === "InvalidPDFException") {
      return new Error("File ini bukan PDF yang valid atau rusak.");
    }
    if (err.name === "PasswordException") {
      return new Error("PDF ini dikunci dengan password.");
    }
    return err;
  }

  return new Error("Terjadi kesalahan saat membaca PDF.");
}

// Membaca KRS dari PDF dan mengembalikan daftar mata kuliah.
//
// Urutannya: (1) cari halaman yang berisi tabel, (2) coba baca teks asli PDF
// (cepat dan tepat), (3) jika PDF tidak punya teks yang layak, pakai OCR.
export async function extractKRS(
  file: File,
  onProgress: (progress: ExtractProgress) => void
): Promise<KRSRecord[]> {
  const report: Report = (label, value) => onProgress({ label, value });

  report("Membaca PDF...", 0.03);

  const loadingTask = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
  });

  try {
    const pdf = await loadingTask.promise.catch((err: unknown) => {
      throw friendlyPdfError(err);
    });

    const found = await locateTable(pdf, report);

    report("Membaca teks PDF...", 0.15);

    let records = await readTextLayer(found);

    if (!records) {
      records = await readWithOCR(found, report);
    }

    if (records.length === 0) {
      throw new Error("Tidak ada mata kuliah yang terbaca dari tabel.");
    }

    report("Selesai", 1);

    return records;
  } finally {
    await loadingTask.destroy();
  }
}