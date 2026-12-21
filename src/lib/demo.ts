// ---------------------------------------------------------------------------
// MODE DEMO (sementara)
//
// Saat DEMO_MODE = true, tombol "Upload KRS" lebih dulu menampilkan pilihan
// sumber: memakai contoh KRS bawaan, atau mengunggah KRS sendiri. Ini agar
// pengunjung demo bisa mencoba website tanpa perlu punya file KRS.
//
// Untuk mematikan: ubah DEMO_MODE menjadi false. Tombol "Upload KRS" kembali
// langsung membuka pop-up upload seperti biasa.
// ---------------------------------------------------------------------------

import sampleUrl from "../assets/krs/krs_kelas_c_if_26.pdf?url";

export const DEMO_MODE = true;

export const SAMPLE_KRS_FILE_NAME = "krs_kelas_c_if_26.pdf";

// Mengambil contoh KRS dari src/assets/krs sebagai File, sehingga diproses
// persis seperti file yang diunggah pengguna.
export async function loadSampleFile(): Promise<File> {
  const response = await fetch(sampleUrl);

  if (!response.ok) {
    throw new Error(
      `Contoh KRS tidak ditemukan. Pastikan file ada di src/assets/krs/${SAMPLE_KRS_FILE_NAME}.`
    );
  }

  const blob = await response.blob();

  return new File([blob], SAMPLE_KRS_FILE_NAME, { type: "application/pdf" });
}