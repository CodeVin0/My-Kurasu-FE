import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";

import { createWorker, PSM } from "tesseract.js";

// Konfigurasi PDF.js Worker untuk Vite
GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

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

// Posisi garis tabel dalam piksel, dideteksi otomatis dari canvas.
interface TableGrid {
  xs: number[]; // batas kolom (piksel), 9 nilai -> 8 kolom
  ys: number[]; // batas baris data (piksel)
}

// ---------------------------------------------------------------------------
// 1. Deteksi garis tabel
// ---------------------------------------------------------------------------

// Menggabungkan posisi piksel yang berdekatan menjadi satu garis.
function clusterPositions(
  items: { pos: number; start: number; end: number; len: number }[]
) {
  const groups: (typeof items)[] = [];

  for (const item of items) {
    const last = groups[groups.length - 1];

    if (last && item.pos - last[last.length - 1].pos <= 3) {
      last.push(item);
    } else {
      groups.push([item]);
    }
  }

  return groups.map((group) => {
    const best = group.reduce((a, b) => (b.len > a.len ? b : a));
    const pos = group.reduce((sum, g) => sum + g.pos, 0) / group.length;

    return { pos, start: best.start, end: best.end };
  });
}

// Mendeteksi garis tabel dari piksel canvas.
function detectTableGrid(canvas: HTMLCanvasElement): TableGrid | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const w = canvas.width;
  const h = canvas.height;
  const { data } = ctx.getImageData(0, 0, w, h);

  // Piksel dianggap "gelap" jika grayscale < 170
  const dark = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const gray = (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3;
    dark[i] = gray < 170 ? 1 : 0;
  }

  // --- Garis vertikal ---
  const vertical: { pos: number; start: number; end: number; len: number }[] =
    [];

  for (let x = 0; x < w; x++) {
    let run = 0,
      runStart = 0,
      bestLen = 0,
      bestStart = 0;

    for (let y = 0; y < h; y++) {
      if (dark[y * w + x]) {
        if (run === 0) runStart = y;
        run++;
        if (run > bestLen) {
          bestLen = run;
          bestStart = runStart;
        }
      } else {
        run = 0;
      }
    }

    if (bestLen >= h * 0.2) {
      vertical.push({
        pos: x,
        start: bestStart,
        end: bestStart + bestLen,
        len: bestLen,
      });
    }
  }

  const vLines = clusterPositions(vertical);
  if (vLines.length !== 9) return null;

  const tableTop = Math.min(...vLines.map((l) => l.start));
  const tableBottom = Math.max(...vLines.map((l) => l.end));

  // --- Garis horizontal (hanya di dalam area tabel) ---
  const horizontal: { pos: number; start: number; end: number; len: number }[] =
    [];

  for (let y = Math.floor(tableTop) - 3; y <= tableBottom + 3; y++) {
    if (y < 0 || y >= h) continue;

    let run = 0,
      runStart = 0,
      bestLen = 0,
      bestStart = 0;

    for (let x = 0; x < w; x++) {
      if (dark[y * w + x]) {
        if (run === 0) runStart = x;
        run++;
        if (run > bestLen) {
          bestLen = run;
          bestStart = runStart;
        }
      } else {
        run = 0;
      }
    }

    // Garis baris melintasi hampir seluruh lebar tabel.
    // Garis sub-header "Jadwal" hanya ±41% lebar halaman, jadi tersaring.
    if (bestLen >= w * 0.5) {
      horizontal.push({
        pos: y,
        start: bestStart,
        end: bestStart + bestLen,
        len: bestLen,
      });
    }
  }

  const hLines = clusterPositions(horizontal).map((l) => l.pos);

  // Urutan: [border atas, bawah header, ...baris data..., atas JUMLAH SKS, border bawah]
  if (hLines.length < 4) return null;

  return {
    xs: vLines.map((l) => l.pos),
    ys: hLines.slice(1, hLines.length - 1),
  };
}

// ---------------------------------------------------------------------------
// 2. OCR per sel
// ---------------------------------------------------------------------------

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Jumlah piksel gelap minimum agar sel dianggap berisi teks.
const MIN_DARK_PIXELS = 10;

// Margin sel teks (piksel, pada scale 2.5) agar garis border tidak ikut terbaca.
// Margin bawah sengaja kecil: teks di PDF ini menempel ke garis bawah sel,
// sehingga ekor huruf "g", "y", "q" terpotong jika margin terlalu besar.
const TEXT_INSET = { left: 4, right: 4, top: 3, bottom: 1 };
const TEXT_UPSCALE = 2;
const TEXT_PAD = 24;

// Margin sel pendek (kelas, SKS, SMT). Isinya satu karakter di tengah sel,
// jadi margin boleh lebih besar supaya sisa garis tidak ikut terbaca.
const SHORT_INSET = { x: 6, y: 5 };

// Tinggi karakter (piksel) setelah diperbesar. Tiap ukuran memberi satu
// "suara" pada voting, sehingga satu kegagalan OCR tidak menentukan hasil.
const GLYPH_HEIGHTS = [40, 56, 72];
const GLYPH_PAD = 30;

// Mode OCR untuk kolom teks.
const TEXT_PSM: Record<number, PSM> = {
  1: PSM.SINGLE_BLOCK, // Mata Kuliah (bisa 2 baris)
  5: PSM.SINGLE_LINE, // Ruang
  6: PSM.SINGLE_LINE, // Waktu
  7: PSM.SINGLE_BLOCK, // Dosen (bisa 2 baris)
};

// Aturan untuk kolom pendek. Ubah whitelist/pattern kelas jika ada kelas
// di luar A-H.
const SHORT_CONFIG: Record<number, { whitelist: string; pattern: RegExp }> = {
  2: { whitelist: "ABCDEFGH", pattern: /^[A-H]$/ }, // Kelas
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

// Membaca satu kolom teks (mata kuliah, ruang, waktu, dosen).
// Baris yang tidak ada di `rows` dilewati dan dibiarkan kosong.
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
    const area: Box = cellArea(grid, row, col, {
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

  for (const psm of [PSM.SINGLE_CHAR, PSM.SINGLE_LINE]) {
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

// ---------------------------------------------------------------------------
// 3. Pembersihan teks
// ---------------------------------------------------------------------------

// Kesalahan OCR yang sering muncul. Tambahkan pola lain di sini jika perlu.
const TEXT_FIXES: [RegExp, string][] = [[/\bFigih\b/g, "Fiqih"]];

function fixCommonErrors(value: string): string {
  return TEXT_FIXES.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    value
  );
}

function normalizeText(value: string): string {
  return value
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .trim();
}

function toNumber(value: string): number | null {
  const match = value.match(/\d+/);

  return match ? Number(match[0]) : null;
}

function cleanDosen(value: string): string | null {
  const text = fixCommonErrors(normalizeText(value))
    .replace(/(^|\s)[-–=](?=\s)/g, " ") // tanda "-" di awal nama
    .replace(/\.\.(?=\s|$)/g, ".,") // "S.Kom.. M.Kom." -> "S.Kom., M.Kom."
    .replace(/\s+/g, " ")
    .trim();

  return text || null;
}

// ---------------------------------------------------------------------------
// 4. Menyusun hasil tabel
// ---------------------------------------------------------------------------

async function extractTable(
  worker: Worker,
  canvas: HTMLCanvasElement,
  grid: TableGrid,
  onProgress: (label: string, value: number) => void
): Promise<KRSRecord[]> {
  const rowCount = grid.ys.length - 1;
  const allRows = Array.from({ length: rowCount }, (_, i) => i);

  // 1) Baca kolom Mata Kuliah dulu untuk mengetahui baris mana yang berisi.
  onProgress("Membaca mata kuliah...", 0.2);
  const course = await readTextColumn(worker, canvas, grid, 1, allRows);

  const filledRows = allRows.filter((row) => normalizeText(course[row]) !== "");

  // 2) Baca kolom lain hanya pada baris yang berisi.
  onProgress("Membaca kelas...", 0.307);
  const kelas = await readShortColumn(worker, canvas, grid, 2, filledRows);

  onProgress("Membaca SKS...", 0.414);
  const sks = await readShortColumn(worker, canvas, grid, 3, filledRows);

  onProgress("Membaca semester...", 0.521);
  const smt = await readShortColumn(worker, canvas, grid, 4, filledRows);

  onProgress("Membaca ruang...", 0.629);
  const ruang = await readTextColumn(worker, canvas, grid, 5, filledRows);

  onProgress("Membaca waktu...", 0.736);
  const waktu = await readTextColumn(worker, canvas, grid, 6, filledRows);

  onProgress("Membaca dosen...", 0.843);
  const dosen = await readTextColumn(worker, canvas, grid, 7, filledRows);

  return filledRows.map((row) => ({
    mataKuliah: fixCommonErrors(normalizeText(course[row])),
    kelas: kelas[row] || null,
    sks: toNumber(sks[row]),
    smt: toNumber(smt[row]),
    ruang: normalizeText(ruang[row]) || null,
    waktu: normalizeText(waktu[row]) || null,
    dosen: cleanDosen(dosen[row]),
  }));
}

// ---------------------------------------------------------------------------
// 5. Fungsi utama
// ---------------------------------------------------------------------------

export interface ExtractProgress {
  label: string;
  /** 0 sampai 1 */
  value: number;
}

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

// Membaca halaman pertama PDF KRS dan mengembalikan daftar mata kuliah.
export async function extractKRS(
  file: File,
  onProgress: (progress: ExtractProgress) => void
): Promise<KRSRecord[]> {
  const report = (label: string, value: number) =>
    onProgress({ label, value });

  report("Membaca PDF...", 0.03);

  const loadingTask = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
  });

  try {
    const pdf = await loadingTask.promise.catch((err: unknown) => {
      throw friendlyPdfError(err);
    });

    // Render halaman pertama menjadi canvas
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 2.5 });

    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);

    const context = canvas.getContext("2d", { willReadFrequently: true });

    if (!context) {
      throw new Error("Browser ini tidak mendukung canvas.");
    }

    await page.render({ canvasContext: context, viewport }).promise;

    // Deteksi garis tabel sebelum OCR agar gagal lebih cepat
    report("Mendeteksi tabel...", 0.1);

    const grid = detectTableGrid(canvas);

    if (!grid) {
      throw new Error(
        "Tabel KRS tidak ditemukan. Pastikan file adalah KRS hasil cetak dari SALAM."
      );
    }

    report("Menyiapkan OCR...", 0.15);

    const worker = await createWorker("ind+eng", 1);

    try {
      const records = await extractTable(worker, canvas, grid, report);

      if (records.length === 0) {
        throw new Error("Tidak ada mata kuliah yang terbaca dari tabel.");
      }

      report("Selesai", 1);

      return records;
    } finally {
      await worker.terminate();
    }
  } finally {
    await loadingTask.destroy();
  }
}
