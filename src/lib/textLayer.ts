import type { RawRow } from "./krsText";
import type { TableGrid } from "./tableGrid";

// Sepotong teks dari lapisan teks PDF, dalam koordinat piksel halaman yang di-render.
export interface PositionedText {
  str: string;
  /** Titik tengah horizontal */
  x: number;
  /** Tepi kiri dan kanan teks */
  left: number;
  right: number;
  /** Titik tengah vertikal */
  y: number;
  /** Tinggi huruf */
  height: number;
}

type Matrix = number[];

// Perkalian matriks transformasi PDF (sama dengan pdfjs Util.transform).
function multiply(m1: Matrix, m2: Matrix): Matrix {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

interface RawTextItem {
  str: string;
  transform: number[];
  width: number;
}

// Mengubah item teks pdf.js menjadi teks berposisi piksel.
export function positionTextItems(
  items: readonly unknown[],
  viewportTransform: Matrix,
  scale: number
): PositionedText[] {
  const result: PositionedText[] = [];

  for (const item of items) {
    const entry = item as Partial<RawTextItem>;

    // Item bertipe "marked content" tidak punya teks.
    if (typeof entry.str !== "string" || !entry.str.trim()) continue;
    if (!entry.transform) continue;

    const m = multiply(viewportTransform, entry.transform);
    const size = Math.hypot(m[2], m[3]);
    const width = (entry.width ?? 0) * scale;

    result.push({
      str: entry.str.trim(),
      x: m[4] + width / 2,
      left: m[4],
      right: m[4] + width,
      // m[5] adalah garis dasar huruf; digeser ke tengah tinggi huruf.
      y: m[5] - size * 0.3,
      height: size,
    });
  }

  return result;
}

function indexIn(bounds: number[], value: number): number {
  for (let i = 0; i < bounds.length - 1; i++) {
    if (value >= bounds[i] && value < bounds[i + 1]) return i;
  }

  return -1;
}

// Menyambung potongan teks dalam satu baris. Spasi hanya disisipkan jika ada
// jarak yang cukup di antara keduanya. Beberapa PDF memecah ligatur ("fi")
// atau satu kata menjadi beberapa potongan yang saling menempel.
function joinLine(items: PositionedText[]): string {
  let text = "";

  items.forEach((item, index) => {
    if (index > 0) {
      const gap = item.left - items[index - 1].right;

      if (gap > item.height * 0.15) text += " ";
    }

    text += item.str;
  });

  return text;
}

// Menggabungkan potongan teks dalam satu sel menjadi baris-baris.
function joinCell(items: PositionedText[]): string {
  if (items.length === 0) return "";

  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const lines: { y: number; items: PositionedText[] }[] = [];

  for (const item of sorted) {
    const line = lines.find((l) => Math.abs(l.y - item.y) < item.height * 0.6);

    if (line) {
      line.items.push(item);
    } else {
      lines.push({ y: item.y, items: [item] });
    }
  }

  return lines
    .sort((a, b) => a.y - b.y)
    .map((line) => joinLine(line.items.sort((a, b) => a.x - b.x)))
    .join("\n");
}

// Menempatkan setiap potongan teks ke sel grid yang sesuai.
export function assignTextToCells(
  texts: PositionedText[],
  grid: TableGrid
): RawRow[] {
  const rowCount = grid.ys.length - 1;
  const columnCount = grid.xs.length - 1;

  const buckets: PositionedText[][][] = Array.from({ length: rowCount }, () =>
    Array.from({ length: columnCount }, () => [] as PositionedText[])
  );

  for (const text of texts) {
    const row = indexIn(grid.ys, text.y);
    const col = indexIn(grid.xs, text.x);

    if (row >= 0 && col >= 0) buckets[row][col].push(text);
  }

  return buckets.map((columns) => columns.map(joinCell));
}