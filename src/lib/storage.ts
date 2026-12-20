import { DEFAULT_SETTINGS, type DesignSettings } from "./designOptions";
import type { KRSRecord } from "./krsText";

// Data KRS hasil ekstraksi dan pengaturan desain disimpan di browser
// (localStorage) agar bisa dipakai lagi tanpa upload ulang.

const DATA_KEY = "my-kurasu:data:v1";
const SETTINGS_KEY = "my-kurasu:settings:v1";

// Kunci dari sebelum website diganti nama menjadi My-Kurasu. Data lama
// dipindahkan otomatis agar KRS yang sudah tersimpan tidak hilang.
const LEGACY_KEYS: Record<string, string> = {
  [DATA_KEY]: "re-krs:data:v1",
  [SETTINGS_KEY]: "re-krs:settings:v1",
};

export interface SavedKRS {
  fileName: string;
  savedAt: string;
  records: KRSRecord[];
}

function read(key: string): unknown {
  try {
    let raw = localStorage.getItem(key);

    if (raw === null) {
      const legacy = LEGACY_KEYS[key];
      const old = legacy ? localStorage.getItem(legacy) : null;

      if (legacy && old !== null) {
        localStorage.setItem(key, old);
        localStorage.removeItem(legacy);
        raw = old;
      }
    }

    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Penyimpanan penuh atau diblokir (mode privat): abaikan.
  }
}

function isRecord(value: unknown): value is KRSRecord {
  if (typeof value !== "object" || value === null) return false;

  const r = value as Record<string, unknown>;

  return typeof r.mataKuliah === "string";
}

export function loadSavedKRS(): SavedKRS | null {
  const data = read(DATA_KEY) as Partial<SavedKRS> | null;

  if (!data || !Array.isArray(data.records) || data.records.length === 0) {
    return null;
  }

  if (!data.records.every(isRecord)) return null;

  return {
    fileName: typeof data.fileName === "string" ? data.fileName : "KRS.pdf",
    savedAt: typeof data.savedAt === "string" ? data.savedAt : "",
    records: data.records,
  };
}

export function saveKRS(fileName: string, records: KRSRecord[]): SavedKRS {
  const saved: SavedKRS = {
    fileName,
    savedAt: new Date().toISOString(),
    records,
  };

  write(DATA_KEY, saved);

  return saved;
}

export function loadSettings(): DesignSettings {
  const saved = read(SETTINGS_KEY) as Partial<DesignSettings> | null;

  if (!saved) return DEFAULT_SETTINGS;

  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    columns: { ...DEFAULT_SETTINGS.columns, ...(saved.columns ?? {}) },
  };
}

export function saveSettings(settings: DesignSettings) {
  write(SETTINGS_KEY, settings);
}