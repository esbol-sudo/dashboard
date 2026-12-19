import { format as dfFormat, setDefaultOptions } from "date-fns";
import { enUS, ru as ruLocale } from "date-fns/locale";

import { ru, type Text } from "./ru";
import { ruData } from "./ru-data";

/**
 * Interface language. Texts are written in English right in the components and looked up in
 * ru.ts; a missing translation is a type error. Switching reloads the page, so texts can
 * also be used in module-level constants.
 */
export type Lang = "en" | "ru";
const KEY = "lifeos.lang";

function saved(): Lang {
  try {
    return localStorage.getItem(KEY) === "ru" ? "ru" : "en";
  } catch {
    return "en"; // storage is blocked
  }
}

export const LANG: Lang = saved();
/** For Intl and toLocaleString. */
export const LOCALE = LANG === "ru" ? "ru-RU" : "en-US";

document.documentElement.lang = LANG;
setDefaultOptions({ locale: LANG === "ru" ? ruLocale : enUS });

export function setLang(lang: Lang) {
  localStorage.setItem(KEY, lang);
  window.location.reload();
}

type Arg = string | number | null | undefined | false;

const plurals = new Intl.PluralRules(LANG);
const FORMS = LANG === "ru" ? ["one", "few", "many"] : ["one", "other"];

/** {0} is the first argument; {0|day|days} (in Russian {0|день|дня|дней}) agrees with it. */
function fill(text: string, args: Arg[]) {
  return text.replace(/\{(\d+)(?:\|([^}]*))?\}/g, (whole, i: string, forms?: string) => {
    if (Number(i) >= args.length) return whole;
    const value = args[Number(i)];
    if (forms === undefined)
      return value === null || value === undefined || value === false ? "" : String(value);
    const list = forms.split("|");
    return list[FORMS.indexOf(plurals.select(Number(value)))] ?? list[list.length - 1];
  });
}

/** Interface text in the current language. */
export const tr = (text: Text, ...args: Arg[]) => fill(LANG === "ru" ? ru[text] : text, args);

const toEnglish = new Map(Object.entries(ruData).map(([en, r]) => [r, en]));

/** Built-in names that live in the data (categories, columns, badges) and server messages. */
export const trData = (s: string) => (LANG === "ru" ? (ruData[s] ?? s) : (toEnglish.get(s) ?? s));

/** Saved in English, so a built-in name stays one name in both languages. */
export const canonical = (s: string) => toEnglish.get(s) ?? s;

/** date-fns patterns whose order differs in Russian; the clock is 24-hour there. */
const RU_PATTERNS: Record<string, string> = {
  "MMM d": "d MMM",
  "MMM d, yyyy": "d MMM yyyy",
  "EEE, MMM d": "EEEEEE, d MMM",
  "EEEE, MMMM d": "EEEE, d MMMM",
  "MMMM yyyy": "LLLL yyyy",
  "MMM yyyy": "LLL yyyy",
  MMM: "LLL",
  EEE: "EEEEEE",
  "h:mm a": "HH:mm",
  "h:mma": "HH:mm",
  "h:mm": "HH:mm",
  "h a": "HH:mm",
};

/** date-fns `format` in the current language. */
export function format(d: Date, pattern: string): string {
  if (LANG !== "ru") return dfFormat(d, pattern);
  if (pattern === "a") return ""; // no AM/PM
  const s = dfFormat(d, RU_PATTERNS[pattern] ?? pattern);
  return /^(EEEE,|MMMM)/.test(pattern) ? s[0].toUpperCase() + s.slice(1) : s;
}
