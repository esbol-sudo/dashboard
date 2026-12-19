import type { AyahStatus, QuranReading } from "@/api/client";

import { SURAHS } from "./surahs";
import { SURAHS_RU } from "./surahs-ru";
import { LANG, tr } from "@/lib/i18n";

export type Place = { surah: number; ayah: number };

export const TOTAL_AYAHS = 6236;
export const START: Place = { surah: 1, ayah: 1 };

export const surahName = (n: number) => (LANG === "ru" ? SURAHS_RU[n - 1] : SURAHS[n - 1][0]);
export const ayahsIn = (n: number) => SURAHS[n - 1][1];

/** Position in the whole Quran, 1..6236. */
export const placeIndex = (p: Place) =>
  SURAHS.slice(0, p.surah - 1).reduce((n, [, ayahs]) => n + ayahs, 0) + p.ayah;

/** The ayah after this one; after the last one, the beginning. */
export function nextPlace(p: Place): Place {
  if (p.ayah < ayahsIn(p.surah)) return { surah: p.surah, ayah: p.ayah + 1 };
  return p.surah < SURAHS.length ? { surah: p.surah + 1, ayah: 1 } : START;
}

export const isPlace = (p: Place) =>
  Number.isInteger(p.ayah) && p.ayah >= 1 && p.ayah <= ayahsIn(p.surah);

export const fmtPlace = (p: Place) => `${surahName(p.surah)} ${p.surah}:${p.ayah}`;
export const stoppedAt = (r: QuranReading): Place => ({ surah: r.to_surah, ayah: r.to_ayah });
export const quranUrl = (p: Place) => `https://quran.com/${p.surah}/${p.ayah}`;

export const AYAH_STATUS: Record<AyahStatus, string> = {
  saved: tr("Saved"),
  learning: tr("Learning"),
  memorized: tr("Memorized"),
};
