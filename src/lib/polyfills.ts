// Polyfill kecil untuk fitur JavaScript baru yang dipakai pdf.js tetapi belum
// ada di iOS/Safari lama (mis. iOS 16 sampai 17.3).
//
// Dipakai di dua tempat: halaman utama (diimpor extractKRS.ts) dan worker pdf.js
// (pdfWorker.ts). Worker berjalan terpisah dari halaman, jadi ia butuh polyfill
// sendiri.
//
// Fitur lain yang baru (Map.getOrInsertComputed, Math.sumPrecise, dan
// sebagainya) sudah ditangani oleh build "legacy" pdf.js.

interface PromiseStatics {
  withResolvers?: unknown;
  try?: unknown;
}

const PromiseCtor = Promise as unknown as PromiseStatics;

if (typeof PromiseCtor.withResolvers !== "function") {
  PromiseCtor.withResolvers = function withResolvers<T>() {
    let resolve!: (value: T | PromiseLike<T>) => void;
    let reject!: (reason?: unknown) => void;

    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });

    return { promise, resolve, reject };
  };
}

if (typeof PromiseCtor.try !== "function") {
  PromiseCtor.try = function promiseTry<T>(
    callback: (...args: unknown[]) => T | PromiseLike<T>,
    ...args: unknown[]
  ) {
    return new Promise<T>((resolve) => resolve(callback(...args)));
  };
}

export {};