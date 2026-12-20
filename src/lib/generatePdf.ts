import type { DesignSettings } from "./designOptions";
import type { KRSRecord } from "./krsText";
import { renderDesign } from "./renderDesign";
import type { Theme } from "./themes";

// Ukuran halaman PDF: rasio 20:9 (layar HP), 360 x 800 pt.
const PAGE_WIDTH = 360;
const PAGE_HEIGHT = 800;

// Lebar pratinjau di pop-up hasil (piksel).
const PREVIEW_WIDTH = 540;

export interface PdfResult {
  blob: Blob;
  /** Gambar pratinjau tiap halaman (data URL). */
  previews: string[];
}

// Membuat PDF dari desain: tiap halaman adalah gambar desain yang sama persis
// dengan tampilan di layar, berukuran 20:9.
export async function generatePdf(
  records: KRSRecord[],
  settings: DesignSettings,
  theme: Theme
): Promise<PdfResult> {
  const canvases = await renderDesign(records, settings, theme);

  // jsPDF dimuat saat dibutuhkan agar halaman awal tetap ringan.
  const { jsPDF } = await import("jspdf");

  const doc = new jsPDF({
    unit: "pt",
    format: [PAGE_WIDTH, PAGE_HEIGHT],
    orientation: "portrait",
    compress: true,
  });

  doc.setProperties({ title: "Kartu Rencana Studi", creator: "My-Kurasu" });

  const previews: string[] = [];

  canvases.forEach((canvas, index) => {
    if (index > 0) doc.addPage([PAGE_WIDTH, PAGE_HEIGHT], "portrait");

    doc.addImage(
      canvas.toDataURL("image/jpeg", 0.93),
      "JPEG",
      0,
      0,
      PAGE_WIDTH,
      PAGE_HEIGHT,
      undefined,
      "FAST"
    );

    const preview = document.createElement("canvas");

    preview.width = PREVIEW_WIDTH;
    preview.height = Math.round((PREVIEW_WIDTH * canvas.height) / canvas.width);
    preview
      .getContext("2d")
      ?.drawImage(canvas, 0, 0, preview.width, preview.height);

    previews.push(preview.toDataURL("image/jpeg", 0.88));
  });

  return { blob: doc.output("blob"), previews };
}