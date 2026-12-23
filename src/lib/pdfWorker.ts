// Worker pdf.js dengan polyfill. Dimuat lewat `?worker&url` di extractKRS.ts.
import "./polyfills";
import "pdfjs-dist/legacy/build/pdf.worker.min.mjs";