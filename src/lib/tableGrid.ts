// Deteksi garis tabel KRS dari piksel halaman.
//
// Semua ambang diukur relatif terhadap tabelnya sendiri (bukan ukuran
// halaman), sehingga bekerja untuk A4, Letter, landscape, tabel pendek atau
// panjang, serta garis tebal, tipis, hitam, atau abu-abu.

// Posisi garis tabel dalam piksel.
export interface TableGrid {
  /** Batas kolom: 9 nilai untuk 8 kolom (No, Mata Kuliah, Kelas, SKS, SMT, Ruang, Waktu, Dosen). */
  xs: number[];
  /** Batas baris data: dari garis bawah header sampai garis di atas baris JUMLAH SKS. */
  ys: number[];
}

interface Run {
  pos: number;
  start: number;
  end: number;
  len: number;
}

// Tingkat "gelap" yang dicoba berurutan. Garis abu-abu butuh nilai lebih tinggi.
const DARKNESS_LEVELS = [170, 200, 225];

const COLUMN_BOUNDARIES = 9;

// Celah 1 piksel di tengah garis (karena anti-aliasing) masih dianggap satu garis.
const MAX_GAP = 2;

// Garis terpanjang dalam satu baris/kolom piksel.
function longestRun(
  gray: Uint8Array,
  level: number,
  from: number,
  to: number,
  indexAt: (i: number) => number
): { len: number; start: number } {
  let runStart = -1;
  let last = -1;
  let bestLen = 0;
  let bestStart = 0;

  for (let i = from; i < to; i++) {
    if (gray[indexAt(i)] < level) {
      if (runStart < 0 || i - last > MAX_GAP) runStart = i;
      last = i;

      const len = i - runStart + 1;

      if (len > bestLen) {
        bestLen = len;
        bestStart = runStart;
      }
    }
  }

  return { len: bestLen, start: bestStart };
}

// Menggabungkan posisi yang berdekatan menjadi satu garis.
function cluster(runs: Run[], tolerance: number): Run[] {
  const groups: Run[][] = [];

  for (const run of runs) {
    const last = groups[groups.length - 1];

    if (last && run.pos - last[last.length - 1].pos <= tolerance) {
      last.push(run);
    } else {
      groups.push([run]);
    }
  }

  return groups.map((group) => {
    const best = group.reduce((a, b) => (b.len > a.len ? b : a));
    const pos = group.reduce((sum, r) => sum + r.pos, 0) / group.length;

    return { pos, start: best.start, end: best.end, len: best.len };
  });
}

function findGrid(
  gray: Uint8Array,
  w: number,
  h: number,
  level: number
): TableGrid | null {
  // --- Garis vertikal ---
  const candidates: Run[] = [];
  const minVertical = Math.round(h * 0.08);

  for (let x = 0; x < w; x++) {
    const { len, start } = longestRun(gray, level, 0, h, (y) => y * w + x);

    if (len >= minVertical) {
      candidates.push({ pos: x, start, end: start + len, len });
    }
  }

  if (candidates.length === 0) return null;

  // Garis tabel adalah garis vertikal terpanjang di halaman. Garis sub-kolom
  // "Jadwal" sedikit lebih pendek, jadi ambangnya 60% dari yang terpanjang.
  const maxLen = candidates.reduce((m, r) => Math.max(m, r.len), 0);
  const tolerance = Math.max(3, Math.round(w * 0.003));

  const vLines = cluster(
    candidates.filter((r) => r.len >= maxLen * 0.6),
    tolerance
  );

  if (vLines.length !== COLUMN_BOUNDARIES) return null;

  const tableTop = Math.min(...vLines.map((l) => l.start));
  const tableBottom = Math.max(...vLines.map((l) => l.end));
  const left = Math.max(0, Math.floor(vLines[0].pos) - tolerance);
  const right = Math.min(w, Math.ceil(vLines[COLUMN_BOUNDARIES - 1].pos) + tolerance);

  // --- Garis horizontal, hanya di dalam lebar tabel ---
  // Garis penuh melintasi minimal 85% lebar tabel. Garis "Jadwal" di header
  // hanya separuh lebar sehingga tersaring.
  const minHorizontal =
    (vLines[COLUMN_BOUNDARIES - 1].pos - vLines[0].pos) * 0.85;
  const horizontal: Run[] = [];

  for (
    let y = Math.max(0, Math.floor(tableTop) - tolerance);
    y <= Math.min(h - 1, Math.ceil(tableBottom) + tolerance);
    y++
  ) {
    const { len, start } = longestRun(gray, level, left, right, (x) => y * w + x);

    if (len >= minHorizontal) {
      horizontal.push({ pos: y, start, end: start + len, len });
    }
  }

  // Urutan: [border atas, bawah header, ...baris data..., (atas JUMLAH SKS), border bawah]
  const hLines = cluster(horizontal, 3);

  if (hLines.length < 3) return null;

  // Baris data berakhir di mana garis kolom ke-2 dan ke-3 berakhir. Pada baris
  // JUMLAH SKS sel-selnya digabung, sehingga garis itu tidak sampai ke bawah.
  const headerBottom = hLines[1].pos;
  const dataBottom = (vLines[1].end + vLines[2].end) / 2;

  const ys = hLines
    .map((l) => l.pos)
    .filter((y) => y >= headerBottom - tolerance && y <= dataBottom + tolerance);

  if (ys.length > 0 && dataBottom - ys[ys.length - 1] > tolerance * 2) {
    ys.push(dataBottom);
  }

  if (ys.length < 2) return null;

  return { xs: vLines.map((l) => l.pos), ys };
}

// Mendeteksi tabel dari data piksel RGBA (mis. hasil canvas.getImageData).
export function detectTableGrid(
  rgba: Uint8ClampedArray | Uint8Array,
  w: number,
  h: number
): TableGrid | null {
  const gray = new Uint8Array(w * h);

  for (let i = 0; i < w * h; i++) {
    gray[i] = (rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2]) / 3;
  }

  for (const level of DARKNESS_LEVELS) {
    const grid = findGrid(gray, w, h, level);

    if (grid) return grid;
  }

  return null;
}