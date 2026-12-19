export const ISLAM_TABS = ["dhikr", "quran", "ramadan", "hadith"] as const;
export type IslamTab = (typeof ISLAM_TABS)[number];
