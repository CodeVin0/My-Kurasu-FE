import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";

GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

// Merender halaman PDF menjadi gambar untuk pratinjau. Hasilnya konsisten di
// semua browser, termasuk yang tidak bisa menampilkan PDF di dalam halaman.
export async function renderPdfPreview(
  blob: Blob,
  maxPages = 4
): Promise<string[]> {
  const loadingTask = getDocument({
    data: new Uint8Array(await blob.arrayBuffer()),
  });

  try {
    const pdf = await loadingTask.promise;
    const images: string[] = [];

    for (let number = 1; number <= Math.min(pdf.numPages, maxPages); number++) {
      const page = await pdf.getPage(number);
      const viewport = page.getViewport({ scale: 1.6 });

      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);

      const context = canvas.getContext("2d");
      if (!context) continue;

      const renderParams = { canvas, canvasContext: context, viewport };

      await page.render(renderParams).promise;
      
      images.push(canvas.toDataURL("image/png"));
    }

    return images;
  } finally {
    await loadingTask.destroy();
  }
}