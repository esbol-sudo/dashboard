import { savePushLang } from "@/api/push";
import { LANG, setLang, tr, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const LANGS: { id: Lang; short: string; name: string }[] = [
  { id: "en", short: "EN", name: "English" },
  { id: "ru", short: "RU", name: "Русский" },
];

export function LanguageSwitch() {
  const change = async (lang: Lang) => {
    if (lang === LANG) return;
    await savePushLang(lang).catch(() => undefined); // not signed in or offline: still switch
    setLang(lang);
  };
  return (
    <div
      role="group"
      aria-label={tr("Language")}
      className="flex rounded-full bg-muted p-0.5 text-xs font-medium"
    >
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          lang={l.id}
          title={l.name}
          aria-label={l.name}
          aria-pressed={l.id === LANG}
          onClick={() => void change(l.id)}
          className={cn(
            "rounded-full px-2.5 py-1 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
            l.id === LANG
              ? "bg-background text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {l.short}
        </button>
      ))}
    </div>
  );
}
