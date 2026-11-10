import { useState, type FormEvent } from "react";

import type { JobProfile, JobProfilePatch } from "@/api/client";
import { useUpdateJobProfile } from "@/api/jobs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

const SOURCES = [
  { id: "greenhouse", label: "Greenhouse (≈55 компаний)" },
  { id: "lever", label: "Lever" },
  { id: "ashby", label: "Ashby" },
  { id: "remoteok", label: "RemoteOK" },
  { id: "remotive", label: "Remotive" },
] as const;

type ListKey = "titles" | "title_keywords" | "exclude_title_words" | "stop_words" | "skills";
const LISTS: { key: ListKey; label: string; hint: string }[] = [
  { key: "titles", label: "Целевые должности", hint: "точное совпадение даёт больше баллов" },
  { key: "title_keywords", label: "Ключевые слова в названии", hint: "хотя бы одно обязательно" },
  { key: "exclude_title_words", label: "Исключить, если в названии", hint: "manager, azure, …" },
  { key: "stop_words", label: "Стоп-слова в описании", hint: "упоминание — штраф, 4+ раз — отсев" },
  { key: "skills", label: "Навыки", hint: "каждое упоминание добавляет баллы" },
];

const toList = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

export function ProfileDialog({ profile, onClose }: { profile: JobProfile; onClose: () => void }) {
  const update = useUpdateJobProfile();
  const [lists, setLists] = useState(
    () =>
      Object.fromEntries(LISTS.map(({ key }) => [key, profile[key].join(", ")])) as Record<
        ListKey,
        string
      >,
  );
  const [num, setNum] = useState({
    min_salary: String(profile.min_salary ?? ""),
    target_salary: String(profile.target_salary ?? ""),
    max_age_days: String(profile.max_age_days),
    daily_limit: String(profile.daily_limit),
  });
  const [home, setHome] = useState({
    city: profile.home_city ?? "",
    state: profile.home_state ?? "",
  });
  const [flags, setFlags] = useState({
    remote_ok: profile.remote_ok,
    hybrid_ok: profile.hybrid_ok,
    onsite_ok: profile.onsite_ok,
    open_to_relocation: profile.open_to_relocation,
    us_citizen: profile.us_citizen,
    has_clearance: profile.has_clearance,
  });
  const [sources, setSources] = useState<string[]>(profile.sources);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = (v: string) => (v.trim() === "" ? null : Number(v));
    const patch: JobProfilePatch = {
      ...(Object.fromEntries(LISTS.map(({ key }) => [key, toList(lists[key])])) as Record<
        ListKey,
        string[]
      >),
      min_salary: n(num.min_salary),
      target_salary: n(num.target_salary),
      max_age_days: Number(num.max_age_days),
      daily_limit: Number(num.daily_limit),
      home_city: home.city || null,
      home_state: home.state.toUpperCase() || null,
      ...flags,
      sources: sources as JobProfilePatch["sources"],
    };
    update.mutate(patch, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>Профиль поиска</DialogTitle>
            <DialogDescription>
              После сохранения уже собранные вакансии пересчитываются сразу. Списки через запятую.
            </DialogDescription>
          </DialogHeader>

          {LISTS.map(({ key, label, hint }) => (
            <div key={key} className="grid gap-1.5">
              <Label htmlFor={`p-${key}`}>
                {label} <span className="font-normal text-muted-foreground">— {hint}</span>
              </Label>
              <Textarea
                id={`p-${key}`}
                rows={2}
                value={lists[key]}
                onChange={(e) => setLists((l) => ({ ...l, [key]: e.target.value }))}
              />
            </div>
          ))}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(
              [
                ["min_salary", "Минимум, $/год"],
                ["target_salary", "Комфорт, $/год"],
                ["max_age_days", "Не старше, дней"],
                ["daily_limit", "Вакансий в день"],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="grid gap-1.5">
                <Label htmlFor={`p-${key}`}>{label}</Label>
                <Input
                  id={`p-${key}`}
                  type="number"
                  inputMode="numeric"
                  value={num[key]}
                  onChange={(e) => setNum((s) => ({ ...s, [key]: e.target.value }))}
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-[1fr_6rem] gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="p-city">Город (бонус к баллам)</Label>
              <Input
                id="p-city"
                value={home.city}
                onChange={(e) => setHome((h) => ({ ...h, city: e.target.value }))}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="p-state">Штат</Label>
              <Input
                id="p-state"
                maxLength={2}
                value={home.state}
                onChange={(e) => setHome((h) => ({ ...h, state: e.target.value }))}
              />
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ["remote_ok", "Remote"],
                ["hybrid_ok", "Гибрид"],
                ["onsite_ok", "Офис"],
                ["open_to_relocation", "Готов к переезду"],
                ["us_citizen", "Гражданин США (иначе вакансии с clearance отсеиваются)"],
                ["has_clearance", "Есть действующий security clearance"],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
              >
                {label}
                <Switch
                  checked={flags[key]}
                  onCheckedChange={(v) => setFlags((f) => ({ ...f, [key]: v }))}
                />
              </label>
            ))}
          </div>

          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Источники</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {SOURCES.map((s) => (
                <label key={s.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={sources.includes(s.id)}
                    onCheckedChange={(c) =>
                      setSources((prev) => (c ? [...prev, s.id] : prev.filter((x) => x !== s.id)))
                    }
                  />
                  {s.label}
                </label>
              ))}
            </div>
          </fieldset>

          <DialogFooter>
            <Button type="submit" disabled={update.isPending}>
              Сохранить и пересчитать
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
