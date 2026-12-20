import {
  DESIGN_ORDER,
  type DesignSettings,
  type TableColumn,
} from "./designOptions";
import {
  NO_SCHEDULE_LABEL,
  dominantSemester,
  groupByDay,
  splitCourse,
  splitDosen,
  totalSks,
} from "./courseFormat";
import type { KRSRecord } from "./krsText";
import { parseSchedule, sortBySchedule } from "./sortSchedule";
import type { Theme } from "./themes";

// ---------------------------------------------------------------------------
// Ukuran
// ---------------------------------------------------------------------------

// Semua ukuran di file ini dalam "piksel desain" pada lebar 1080. Kanvas
// sebenarnya dibuat PIXEL_RATIO kali lebih besar agar teks tajam.
export const DESIGN_WIDTH = 1080;
// Rasio tinggi/lebar layar HP 20:9.
export const PHONE_ASPECT = 20 / 9;
const PIXEL_RATIO = 4 / 3;

const FONT_FAMILY =
  '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", sans-serif';

// Posisi container di halaman (bagian dari tinggi halaman).
const TOP_MARGIN = 0.085;
const BOTTOM_MARGIN = 0.065;

// Ukuran-ukuran berikut diukur dari desain contoh (pada skala huruf 1).
const CONTAINER_PAD_X = 46; // jarak isi dari tepi container
const TITLE_Y = 70; // pusat judul dari tepi atas container
const SUBTITLE_Y = 138; // pusat subjudul
const FIRST_HEAD_GAP = 68; // subjudul -> pusat judul hari pertama
const HEAD_GAP = 55; // garis terakhir -> pusat judul hari berikutnya
const DAY_TO_COLUMNS = 54; // judul hari -> judul kolom
const COLUMNS_TO_LINE = 24; // judul kolom -> garis di bawahnya
const NO_DAY_COLUMNS_GAP = 78; // subjudul -> judul kolom (tanpa judul hari)
const ROW_PAD = 11;
const BOTTOM_PAD = 44;
const TEXT_INSET = 11; // teks dimulai sedikit ke dalam dari garis

const MAX_SCALE = 1.3;
const MIN_SCALE = 0.7;
const PAGINATED_SCALE = 0.85;
// Sisa tinggi halaman diisi dengan merenggangkan jarak (bukan memperbesar huruf).
const MAX_SPACING = 1.9;

// Jarak awal judul dibatasi agar bagian atas tidak terlalu lengang.
const titleSpacing = (v: number) => Math.min(v, 1.35);

// Lebar relatif kolom. Font Plus Jakarta lebih lebar dari font pada contoh,
// jadi kolom Ruangan sedikit lebih lebar agar "Gedung R.3.9" tidak terbelah.
const WEIGHTS: Record<TableColumn, number> = {
  mataKuliah: 3,
  waktu: 1.85,
  ruang: 1.7,
  dosen: 2.4,
  sks: 0.8,
  smt: 0.8,
};

const LABELS: Record<TableColumn, string> = {
  mataKuliah: "Mata Kuliah",
  waktu: "Waktu",
  ruang: "Ruangan",
  dosen: "Dosen",
  sks: "SKS",
  smt: "SMT",
};

const CENTERED = new Set<TableColumn>(["sks", "smt"]);

// Makin banyak kolom, makin kecil hurufnya.
function baseFontSize(columnCount: number): number {
  if (columnCount <= 3) return 27;
  if (columnCount === 4) return 25;
  if (columnCount === 5) return 23;

  return 21;
}

// ---------------------------------------------------------------------------
// Tipe
// ---------------------------------------------------------------------------

export interface RenderOptions {
  /** Rasio tinggi/lebar halaman. Bawaan 20:9. */
  aspect?: number;
}

interface CellLine {
  text: string;
  weight: number;
  size: number;
  color: string;
  /** Baris kosong sebagai jarak. */
  spacer?: boolean;
}

interface Column {
  key: TableColumn;
  label: string;
  x: number; // relatif terhadap tepi kiri isi
  width: number;
}

interface HeadBlock {
  kind: "head";
  label: string | null; // null = tanpa judul hari (tata letak normal)
  color: string;
}

interface RowBlock {
  kind: "row";
  cells: CellLine[][];
  /** Sel gabungan (pesan "jadwal belum tercantum") */
  merged?: { from: number; to: number; lines: CellLine[] };
  height: number;
}

type Block = HeadBlock | RowBlock;

interface Section {
  label: string | null;
  items: KRSRecord[];
}

// ---------------------------------------------------------------------------
// Pembantu gambar
// ---------------------------------------------------------------------------

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Gambar latar gagal dimuat."));
    image.src = url;
  });
}

// Memastikan font sudah terunduh sebelum dipakai di canvas.
async function ensureFonts() {
  if (!("fonts" in document)) return;

  const sample =
    "JADWAL KULIAH SEMESTER Mata Kuliah Waktu Ruangan Dosen 0123456789 Senin Selasa Rabu Kamis Jumat";

  try {
    await Promise.all(
      [500, 600, 700, 800].map((weight) =>
        document.fonts.load(`${weight} 32px "Plus Jakarta Sans"`, sample)
      )
    );
  } catch {
    // Jika gagal, font cadangan dipakai.
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);

  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

// Menggambar gambar memenuhi area (seperti CSS "cover"), dipotong di tengah.
function drawCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  width: number,
  height: number
) {
  const targetRatio = width / height;
  const imageRatio = image.naturalWidth / image.naturalHeight;

  let sw = image.naturalWidth;
  let sh = image.naturalHeight;
  let sx = 0;
  let sy = 0;

  if (imageRatio < targetRatio) {
    sh = sw / targetRatio;
    sy = (image.naturalHeight - sh) / 2;
  } else {
    sw = sh * targetRatio;
    sx = (image.naturalWidth - sw) / 2;
  }

  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
}

// Blur Gaussian (hampiran tiga kali box blur) pada data piksel. Dibuat manual
// agar hasilnya sama di semua browser (ctx.filter belum didukung semua).
function boxBlur(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number
) {
  if (radius < 1) return;

  const channels = new Float32Array(width * height * 3);

  for (let i = 0, j = 0; i < pixels.length; i += 4) {
    channels[j++] = pixels[i];
    channels[j++] = pixels[i + 1];
    channels[j++] = pixels[i + 2];
  }

  const temp = new Float32Array(channels.length);
  const size = radius * 2 + 1;

  // Satu lintasan sepanjang satu sumbu, tepi diperpanjang (clamp).
  const pass = (
    from: Float32Array,
    to: Float32Array,
    lines: number,
    length: number,
    lineStride: number,
    step: number
  ) => {
    for (let line = 0; line < lines; line++) {
      for (let c = 0; c < 3; c++) {
        const base = line * lineStride * 3 + c;
        const at = (i: number) =>
          from[base + Math.min(Math.max(i, 0), length - 1) * step * 3];

        let sum = 0;

        for (let k = -radius; k <= radius; k++) sum += at(k);

        for (let i = 0; i < length; i++) {
          to[base + i * step * 3] = sum / size;
          sum += at(i + radius + 1) - at(i - radius);
        }
      }
    }
  };

  for (let round = 0; round < 3; round++) {
    pass(channels, temp, height, width, width, 1); // mendatar
    pass(temp, channels, width, height, 1, width); // menurun
  }

  for (let i = 0, j = 0; i < pixels.length; i += 4) {
    pixels[i] = channels[j++];
    pixels[i + 1] = channels[j++];
    pixels[i + 2] = channels[j++];
    pixels[i + 3] = 255;
  }
}

// Versi buram dari kanvas latar, dibuat pada ukuran kecil (hasil blur kuat
// memang halus, sehingga ukuran kecil sudah cukup dan jauh lebih cepat).
function blurredBackground(
  source: HTMLCanvasElement,
  sigma: number
): HTMLCanvasElement {
  const factor = 4;
  const small = document.createElement("canvas");

  small.width = Math.ceil(source.width / factor);
  small.height = Math.ceil(source.height / factor);

  const ctx = small.getContext("2d", { willReadFrequently: true });
  if (!ctx) return source;

  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, small.width, small.height);

  const data = ctx.getImageData(0, 0, small.width, small.height);

  boxBlur(data.data, small.width, small.height, Math.round(sigma / factor));
  ctx.putImageData(data, 0, 0);

  return small;
}

// ---------------------------------------------------------------------------
// Pembantu teks
// ---------------------------------------------------------------------------

const font = (weight: number, size: number) =>
  `${weight} ${size}px ${FONT_FAMILY}`;

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  fontSpec: string,
  maxWidth: number
): { lines: string[]; overflow: boolean } {
  ctx.font = fontSpec;

  const lines: string[] = [];
  let line = "";
  let overflow = false;

  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = line ? `${line} ${word}` : word;

    if (ctx.measureText(candidate).width <= maxWidth || !line) {
      line = candidate;

      // Satu kata saja sudah lebih lebar dari kolomnya.
      if (!line.includes(" ") && ctx.measureText(line).width > maxWidth) {
        overflow = true;
      }
    } else {
      lines.push(line);
      line = word;

      if (ctx.measureText(line).width > maxWidth) overflow = true;
    }
  }

  if (line) lines.push(line);

  return { lines, overflow };
}

// Kontur gelap tipis di belakang teks berwarna terang (digambar sebelum isinya).
function strokeText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  outline: { color: string; width: number }
) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineWidth = outline.width;
  ctx.strokeStyle = outline.color;
  ctx.strokeText(text, x, y);
  ctx.restore();
}

// Bayangan tipis gelap di bawah teks berwarna terang, agar tetap terbaca di
// atas bagian kaca yang cerah.
function setShadow(
  ctx: CanvasRenderingContext2D,
  color: string | undefined,
  blur: number
) {
  ctx.shadowColor = color ?? "transparent";
  ctx.shadowBlur = color ? blur : 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = color ? blur / 4 : 0;
}

// Menggambar teks dengan jarak antar huruf (letter-spacing) manual.
function drawSpaced(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  spacing: number,
  align: "left" | "center",
  outline?: { color: string; width: number }
) {
  const widths = [...text].map((char) => ctx.measureText(char).width);
  const total = widths.reduce((sum, w) => sum + w, 0) + spacing * (widths.length - 1);

  let cursor = align === "center" ? x - total / 2 : x;

  ctx.textAlign = "left";

  [...text].forEach((char, index) => {
    if (outline) strokeText(ctx, char, cursor, y, outline);
    ctx.fillText(char, cursor, y);
    cursor += widths[index] + spacing;
  });
}

// "Rabu 12:40-14:20" -> "12.40–14.20" (seperti desain contoh)
function compactRange(waktu: string | null): string | null {
  const slot = parseSchedule(waktu);

  if (!slot) return null;

  const clock = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, "0")}.${String(minutes % 60).padStart(2, "0")}`;

  return slot.end > slot.start
    ? `${clock(slot.start)}\u2013${clock(slot.end)}`
    : clock(slot.start);
}

// ---------------------------------------------------------------------------
// Penyusunan isi
// ---------------------------------------------------------------------------

interface Plan {
  columns: Column[];
  contentWidth: number;
  sections: Section[];
  byDay: boolean;
  showName: boolean;
  showCode: boolean;
}

// f = skala huruf, v = skala jarak vertikal (>= f).
function buildBlocks(
  measure: CanvasRenderingContext2D,
  plan: Plan,
  theme: Theme,
  f: number,
  v: number
): { blocks: Block[]; overflow: boolean } {
  const { palette } = theme;
  const size = baseFontSize(plan.columns.length) * f;
  const lineHeight = size * 1.14;
  const blocks: Block[] = [];
  let overflow = false;

  const textWidth = (column: Column) =>
    column.width - TEXT_INSET * f - 12 * f;

  const wrapped = (
    text: string,
    column: Column,
    weight = 500,
    color = palette.text,
    lineSize = size,
    width = textWidth(column)
  ): CellLine[] => {
    const result = wrapText(measure, text, font(weight, lineSize), width);

    if (result.overflow) overflow = true;

    return result.lines.map((line) => ({
      text: line,
      weight,
      size: lineSize,
      color,
    }));
  };

  // Teks yang seharusnya satu baris (jam, ruang, angka). Jika terbelah, ukuran
  // huruf itu ditolak.
  const single = (
    text: string,
    column: Column,
    weight = 500,
    color = palette.text
  ): CellLine[] => {
    const lines = wrapped(text, column, weight, color);

    if (lines.length > 1) overflow = true;

    return lines;
  };

  const columnIndex = (key: TableColumn) =>
    plan.columns.findIndex((column) => column.key === key);

  plan.sections.forEach((section, sectionIndex) => {
    const color = palette.days[sectionIndex % palette.days.length];

    blocks.push({ kind: "head", label: section.label, color });

    for (const record of section.items) {
      const unscheduled = !parseSchedule(record.waktu);
      const waktuAt = columnIndex("waktu");
      const ruangAt = columnIndex("ruang");

      // Jadwal dan ruangan sama-sama kosong: gabungkan jadi satu pesan.
      const mergeBoth =
        plan.byDay &&
        unscheduled &&
        !record.waktu &&
        !record.ruang &&
        waktuAt >= 0 &&
        ruangAt === waktuAt + 1;

      const cells: CellLine[][] = plan.columns.map((column, index) => {
        if (mergeBoth && (index === waktuAt || index === ruangAt)) return [];

        switch (column.key) {
          case "mataKuliah": {
            const { code, name } = splitCourse(record.mataKuliah);
            const lines: CellLine[] = [];

            if (plan.showName) {
              lines.push(...wrapped(name, column));

              if (plan.showCode && code) {
                lines.push(
                  ...wrapped(code, column, 500, palette.textMuted, size * 0.76)
                );
              }
            } else {
              lines.push(...wrapped(code ?? "-", column, 600));
            }

            return lines;
          }

          case "waktu": {
            if (!record.waktu) {
              return wrapped(
                ruangAt < 0 || record.ruang ? "jadwal belum tercantum" : "-",
                column
              );
            }

            const range = compactRange(record.waktu);

            // Tata letak normal: hari di atas jam. Per hari: jam saja.
            if (!plan.byDay && range) {
              const slot = parseSchedule(record.waktu);
              const dayName = record.waktu.split(/\s+/)[0];

              return [
                ...single(
                  dayName,
                  column,
                  700,
                  palette.days[(slot ? slot.day : 0) % palette.days.length]
                ),
                ...single(range, column),
              ];
            }

            return range ? single(range, column) : wrapped(record.waktu, column);
          }

          case "ruang":
            return single(record.ruang ?? "-", column);

          case "dosen": {
            if (!record.dosen) return wrapped("-", column);

            const lines: CellLine[] = [];

            splitDosen(record.dosen).forEach((name, nameIndex) => {
              if (nameIndex > 0) {
                lines.push({
                  text: "",
                  weight: 500,
                  size: size * 0.3,
                  color: palette.text,
                  spacer: true,
                });
              }

              lines.push(...wrapped(name, column));
            });

            return lines;
          }

          case "sks":
            return single(record.sks === null ? "-" : String(record.sks), column);

          case "smt":
            return single(record.smt === null ? "-" : String(record.smt), column);
        }
      });

      let merged: RowBlock["merged"];

      if (mergeBoth) {
        const from = plan.columns[waktuAt];
        const to = plan.columns[ruangAt];
        const width = to.x + to.width - from.x - TEXT_INSET * f - 12 * f;

        merged = {
          from: waktuAt,
          to: ruangAt,
          lines: wrapped(
            "jadwal dan ruangan belum tercantum",
            from,
            500,
            palette.text,
            size * 0.8,
            width
          ),
        };
      }

      const heights = [
        ...cells.map((lines) =>
          lines.reduce(
            (sum, line) => sum + (line.spacer ? line.size : line.size * 1.14),
            0
          )
        ),
        merged ? merged.lines.length * lineHeight : 0,
      ];

      blocks.push({
        kind: "row",
        cells,
        merged,
        height: Math.max(...heights) + ROW_PAD * v * 2,
      });
    }
  });

  return { blocks, overflow };
}

// Jarak di dalam judul (nama hari, judul kolom, garis) hanya sedikit
// direnggangkan; peregangan terbesar masuk ke antar hari dan antar baris.
function headHeight(block: HeadBlock, v: number, first: boolean): number {
  const hv = titleSpacing(v);

  return block.label === null
    ? NO_DAY_COLUMNS_GAP * hv + COLUMNS_TO_LINE * hv
    : (first ? FIRST_HEAD_GAP * hv : HEAD_GAP * v) +
        DAY_TO_COLUMNS * hv +
        COLUMNS_TO_LINE * hv;
}

// Membagi blok ke halaman. Judul hari harus selalu bersama baris pertamanya,
// dan hari yang terpotong diberi judul "(lanjutan)".
function paginate(blocks: Block[], v: number, availableHeight: number) {
  const limit = availableHeight - BOTTOM_PAD * v;
  const start = SUBTITLE_Y * titleSpacing(v);

  const pages: { blocks: Block[]; used: number }[] = [];
  let current: Block[] = [];
  let used = start;
  let lastHead: HeadBlock | null = null;

  const heightOf = (block: Block, first: boolean) =>
    block.kind === "head" ? headHeight(block, v, first) : block.height;

  blocks.forEach((block, index) => {
    const next = blocks[index + 1];
    const need =
      heightOf(block, current.length === 0) +
      (block.kind === "head" && next ? heightOf(next, false) : 0);

    if (current.length > 0 && used + need > limit) {
      pages.push({ blocks: current, used });
      current = [];
      used = start;

      if (block.kind === "row" && lastHead) {
        const continued: HeadBlock = {
          ...lastHead,
          label: lastHead.label ? `${lastHead.label} (lanjutan)` : null,
        };

        current.push(continued);
        used += heightOf(continued, true);
      }
    }

    if (block.kind === "head") lastHead = block;

    used += heightOf(block, current.length === 0);
    current.push(block);
  });

  pages.push({ blocks: current, used });

  return pages;
}

// ---------------------------------------------------------------------------
// Menggambar
// ---------------------------------------------------------------------------

function gradientFill(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  from: string,
  to: string
): CanvasGradient {
  const gradient = ctx.createLinearGradient(x0, 0, Math.max(x1, x0 + 1), 0);

  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);

  return gradient;
}

function drawLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  y: number,
  thickness: number,
  style: string | CanvasGradient,
  round = false
) {
  if (x1 - x0 < 2) return;

  ctx.fillStyle = style;

  if (round) {
    roundRectPath(ctx, x0, y - thickness / 2, x1 - x0, thickness, thickness / 2);
    ctx.fill();
  } else {
    ctx.fillRect(x0, y - thickness / 2, x1 - x0, thickness);
  }
}

interface PageGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
}

function drawGlass(
  ctx: CanvasRenderingContext2D,
  theme: Theme,
  box: PageGeometry,
  blurred: HTMLCanvasElement | null,
  pageWidth: number,
  pageHeight: number
) {
  const { glass } = theme;
  const radius = box.width * 0.05;

  ctx.save();
  roundRectPath(ctx, box.x, box.y, box.width, box.height, radius);
  ctx.clip();

  if (blurred) ctx.drawImage(blurred, 0, 0, pageWidth, pageHeight);

  ctx.fillStyle = glass.tint;
  ctx.fillRect(box.x, box.y, box.width, box.height);

  if (glass.sheen) {
    const sheen = ctx.createLinearGradient(
      box.x,
      box.y,
      box.x + box.width * 0.7,
      box.y + box.height * 0.4
    );

    sheen.addColorStop(0, "rgba(255,255,255,0.2)");
    sheen.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(box.x, box.y, box.width, box.height);
  }

  ctx.restore();

  // Garis tepi (dengan cahaya jika ada)
  const border = ctx.createLinearGradient(
    box.x,
    box.y,
    box.x + box.width,
    box.y + box.height
  );

  border.addColorStop(0, glass.border[0]);
  border.addColorStop(1, glass.border[1]);

  ctx.save();

  if (glass.glow) {
    ctx.shadowColor = glass.glow;
    ctx.shadowBlur = 26;
  }

  ctx.strokeStyle = border;
  ctx.lineWidth = glass.borderWidth;
  roundRectPath(ctx, box.x, box.y, box.width, box.height, radius);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Fungsi utama
// ---------------------------------------------------------------------------

// Menggambar desain jadwal menjadi satu atau beberapa kanvas (satu per halaman).
export async function renderDesign(
  records: KRSRecord[],
  settings: DesignSettings,
  theme: Theme,
  options: RenderOptions = {}
): Promise<HTMLCanvasElement[]> {
  const showName = settings.columns.mataKuliah;
  const showCode = settings.columns.kode;
  const keys = DESIGN_ORDER.filter((key) =>
    key === "mataKuliah" ? showName || showCode : settings.columns[key]
  );

  if (keys.length === 0) {
    throw new Error("Pilih minimal satu kolom yang ingin ditampilkan.");
  }

  await ensureFonts();

  const width = DESIGN_WIDTH;
  const height = Math.round(width * (options.aspect ?? PHONE_ASPECT));
  const { palette } = theme;

  // --- Latar halaman ---
  const base = document.createElement("canvas");

  base.width = Math.round(width * PIXEL_RATIO);
  base.height = Math.round(height * PIXEL_RATIO);

  const baseCtx = base.getContext("2d");
  if (!baseCtx) throw new Error("Browser ini tidak mendukung canvas.");

  if (theme.background) {
    drawCover(baseCtx, await loadImage(theme.background), base.width, base.height);
  } else {
    const gradient = baseCtx.createLinearGradient(0, 0, 0, base.height);

    gradient.addColorStop(0, theme.pageGradient[0]);
    gradient.addColorStop(1, theme.pageGradient[1]);
    baseCtx.fillStyle = gradient;
    baseCtx.fillRect(0, 0, base.width, base.height);
  }

  const blurred =
    theme.glass.blur > 0
      ? blurredBackground(base, theme.glass.blur * PIXEL_RATIO)
      : null;

  // --- Penyusunan isi ---
  const containerX = width * theme.insetX;
  const containerWidth = width - containerX * 2;
  const contentWidth = containerWidth - CONTAINER_PAD_X * 2;
  const bandTop = height * TOP_MARGIN;
  const bandHeight = height * (1 - TOP_MARGIN - BOTTOM_MARGIN);

  const weightSum = keys.reduce((sum, key) => sum + WEIGHTS[key], 0);
  const columns: Column[] = [];
  let cursor = 0;

  for (const key of keys) {
    const columnWidth = (WEIGHTS[key] / weightSum) * contentWidth;

    columns.push({
      key,
      label: key === "mataKuliah" && !showName ? "Kode" : LABELS[key],
      x: cursor,
      width: columnWidth,
    });
    cursor += columnWidth;
  }

  const byDay = settings.layout === "byDay";
  const sections: Section[] = byDay
    ? groupByDay(records).map((group) => ({
        label:
          group.day === NO_SCHEDULE_LABEL
            ? "WAKTU MENYESUAIKAN"
            : group.day.toUpperCase(),
        items: group.items,
      }))
    : [{ label: null, items: sortBySchedule(records, (r) => r.waktu) }];

  const plan: Plan = { columns, contentWidth, sections, byDay, showName, showCode };

  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new Error("Browser ini tidak mendukung canvas.");

  // Pilih huruf terbesar yang membuat semuanya muat dalam satu halaman tanpa
  // memecah jam/ruang. Sisa tinggi diisi dengan merenggangkan jarak.
  let fontScale = PAGINATED_SCALE;
  let spacing = PAGINATED_SCALE;
  let pages = paginate(
    buildBlocks(measure, plan, theme, PAGINATED_SCALE, PAGINATED_SCALE).blocks,
    PAGINATED_SCALE,
    bandHeight
  );

  for (let candidate = MAX_SCALE; candidate >= MIN_SCALE - 1e-9; candidate -= 0.02) {
    const built = buildBlocks(measure, plan, theme, candidate, candidate);
    if (built.overflow) continue;

    const fitted = paginate(built.blocks, candidate, bandHeight);
    if (fitted.length !== 1) continue;

    let bestSpacing = candidate;
    let bestPages = fitted;

    for (let v = candidate + 0.04; v <= MAX_SPACING + 1e-9; v += 0.04) {
      const stretched = paginate(
        buildBlocks(measure, plan, theme, candidate, v).blocks,
        v,
        bandHeight
      );

      if (stretched.length !== 1) break;

      bestSpacing = v;
      bestPages = stretched;
    }

    fontScale = candidate;
    spacing = bestSpacing;
    pages = bestPages;
    break;
  }

  const f = fontScale;
  const v = spacing;

  // --- Judul ---
  const semester = dominantSemester(records);
  const subtitleParts: string[] = [];

  if (semester !== null) subtitleParts.push(`SEMESTER ${semester}`);
  if (settings.columns.sks) subtitleParts.push(`${totalSks(records)} SKS`);

  const subtitle = subtitleParts.join("  |  ");

  // --- Menggambar tiap halaman ---
  const canvases: HTMLCanvasElement[] = [];

  pages.forEach((page) => {
    const canvas = document.createElement("canvas");

    canvas.width = base.width;
    canvas.height = base.height;

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Browser ini tidak mendukung canvas.");

    ctx.drawImage(base, 0, 0);
    ctx.scale(PIXEL_RATIO, PIXEL_RATIO);

    // Container: tinggi mengikuti isi (untuk satu halaman), dipusatkan di area.
    const natural = page.used + BOTTOM_PAD * v;
    const containerHeight =
      pages.length > 1
        ? bandHeight
        : Math.min(bandHeight, Math.max(natural, bandHeight * 0.5));
    const containerY = bandTop + (bandHeight - containerHeight) / 2;

    const box: PageGeometry = {
      x: containerX,
      y: containerY,
      width: containerWidth,
      height: containerHeight,
    };

    drawGlass(ctx, theme, box, blurred, width, height);

    const left = containerX + CONTAINER_PAD_X;
    const right = containerX + containerWidth - CONTAINER_PAD_X;
    const centerX = containerX + containerWidth / 2;
    const titleScale = Math.min(f, 1.12);

    ctx.textBaseline = "middle";

    // Judul "JADWAL KULIAH" diapit dua garis
    ctx.font = font(800, 76 * titleScale);
    ctx.fillStyle = palette.title;
    ctx.textAlign = "center";

    const titleY = containerY + TITLE_Y * titleSpacing(v);
    const titleWidth = ctx.measureText("JADWAL KULIAH").width;
    const lineGap = 26 * titleScale;

    ctx.fillText("JADWAL KULIAH", centerX, titleY);

    const lineThickness = 7 * titleScale;
    const leftEnd = centerX - titleWidth / 2 - lineGap;
    const rightStart = centerX + titleWidth / 2 + lineGap;

    drawLine(
      ctx,
      left,
      leftEnd,
      titleY,
      lineThickness,
      gradientFill(ctx, left, leftEnd, palette.titleLine[0], palette.titleLine[1]),
      palette.roundLines
    );
    drawLine(
      ctx,
      rightStart,
      right,
      titleY,
      lineThickness,
      gradientFill(ctx, rightStart, right, palette.titleLine[0], palette.titleLine[1]),
      palette.roundLines
    );

    if (subtitle) {
      setShadow(ctx, palette.textShadow, 8 * f);
      ctx.font = font(palette.subtitleWeight, 48 * titleScale);
      ctx.fillStyle = palette.subtitle;
      drawSpaced(
        ctx,
        subtitle,
        centerX,
        containerY + SUBTITLE_Y * titleSpacing(v),
        4 * titleScale,
        "center",
        palette.textOutline
          ? { color: palette.textOutline, width: 7 * titleScale }
          : undefined
      );
      setShadow(ctx, undefined, 0);
    }

    // --- Isi ---
    const size = baseFontSize(columns.length) * f;
    let y = containerY + SUBTITLE_Y * titleSpacing(v);

    page.blocks.forEach((block, blockIndex) => {
      if (block.kind === "head") {
        const first = blockIndex === 0;
        let columnsY: number;

        if (block.label !== null) {
          const headerY = y + (first ? FIRST_HEAD_GAP * titleSpacing(v) : HEAD_GAP * v);

          // Penanda vertikal
          const barHeight = 50 * f;
          ctx.fillStyle = block.color;
          roundRectPath(ctx, left + 4 * f, headerY - barHeight / 2, 14 * f, barHeight, 7 * f);
          ctx.fill();

          // Nama hari
          setShadow(ctx, palette.textShadow, 8 * f);
          ctx.font = font(800, 50 * f);
          ctx.fillStyle = block.color;
          ctx.textAlign = "left";

          const labelX = left + 4 * f + 14 * f + 20 * f;

          if (palette.textOutline) {
            strokeText(ctx, block.label, labelX, headerY, {
              color: palette.textOutline,
              width: 8 * f,
            });
          }

          ctx.fillText(block.label, labelX, headerY);
          setShadow(ctx, undefined, 0);

          // Garis panjang di kanan nama hari
          const labelEnd = labelX + ctx.measureText(block.label).width + 28 * f;
          const fade = ctx.createLinearGradient(labelEnd, 0, right, 0);

          fade.addColorStop(0, block.color);
          fade.addColorStop(1, `${block.color}88`);
          drawLine(ctx, labelEnd, right, headerY + 2 * f, 2.6 * f, fade);

          columnsY = headerY + DAY_TO_COLUMNS * titleSpacing(v);
        } else {
          columnsY = y + NO_DAY_COLUMNS_GAP * titleSpacing(v);
        }

        // Judul kolom
        setShadow(ctx, palette.textShadow, 6 * f);
        ctx.font = font(700, size * 1.08);
        ctx.fillStyle = palette.columnHeader;

        for (const column of columns) {
          const centered = CENTERED.has(column.key);
          const labelX = centered
            ? left + column.x + column.width / 2
            : left + column.x + TEXT_INSET * f;

          ctx.textAlign = centered ? "center" : "left";

          if (palette.textOutline) {
            strokeText(ctx, column.label, labelX, columnsY, {
              color: palette.textOutline,
              width: 6 * f,
            });
          }

          ctx.fillText(column.label, labelX, columnsY);
        }

        setShadow(ctx, undefined, 0);

        y = columnsY + COLUMNS_TO_LINE * titleSpacing(v);
        drawLine(ctx, left, right, y, 2.2 * f, palette.headLine);

        return;
      }

      // Baris data
      const drawLines = (
        lines: CellLine[],
        x: number,
        align: "left" | "center"
      ) => {
        const total = lines.reduce(
          (sum, line) => sum + (line.spacer ? line.size : line.size * 1.14),
          0
        );

        let textY = y + (block.height - total) / 2;

        ctx.textAlign = align;

        for (const line of lines) {
          const step = line.spacer ? line.size : line.size * 1.14;

          if (!line.spacer) {
            ctx.font = font(line.weight, line.size);
            ctx.fillStyle = line.color;
            ctx.fillText(line.text, x, textY + step / 2);
          }

          textY += step;
        }
      };

      columns.forEach((column, index) => {
        if (block.merged && (index === block.merged.from || index === block.merged.to)) {
          return;
        }

        if (CENTERED.has(column.key)) {
          drawLines(block.cells[index], left + column.x + column.width / 2, "center");
        } else {
          drawLines(block.cells[index], left + column.x + TEXT_INSET * f, "left");
        }
      });

      if (block.merged) {
        drawLines(
          block.merged.lines,
          left + columns[block.merged.from].x + TEXT_INSET * f,
          "left"
        );
      }

      y += block.height;
      drawLine(ctx, left, right, y, 1.8 * f, palette.rowLine);
    });

    canvases.push(canvas);
  });

  return canvases;
}