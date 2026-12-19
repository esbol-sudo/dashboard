import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  api,
  unwrap,
  type Dhikr,
  type DhikrIn,
  type HadithIn,
  type PrayerPlace,
  type QuranReadingIn,
  type RamadanDayIn,
  type RamadanPeriodIn,
  type SavedAyahIn,
} from "./client";

const ik = {
  all: ["islam"] as const,
  dhikrs: (today: string) => ["islam", "dhikrs", today] as const,
  history: ["islam", "dhikr-history"] as const,
  prayer: ["prayer"] as const,
  cities: (search: string) => ["prayer-cities", search] as const,
  readings: ["islam", "readings"] as const,
  ayahs: ["islam", "ayahs"] as const,
  ramadan: ["islam", "ramadan"] as const,
  hadiths: ["islam", "hadiths"] as const,
};

function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ik.all });
}

// ------------------------------------------------------------------ dhikr

export function useDhikrs(today: string) {
  return useQuery({
    queryKey: ik.dhikrs(today),
    queryFn: async () => unwrap(await api.GET("/islam/dhikrs", { params: { query: { today } } })),
  });
}

export function useSaveDhikr() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, data }: { id?: number; data: DhikrIn }) => {
      if (id)
        unwrap(
          await api.PUT("/islam/dhikrs/{item_id}", {
            params: { path: { item_id: id } },
            body: data,
          }),
        );
      else unwrap(await api.POST("/islam/dhikrs", { body: data }));
    },
    onSettled: refresh,
  });
}

/** Counts at once on screen; the list is re-read after the last of a burst of taps. */
export function useCountDhikr(today: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ["islam-count"],
    mutationFn: async ({ id, delta }: { id: number; delta: number }) =>
      unwrap(
        await api.POST("/islam/dhikrs/{item_id}/count", {
          params: { path: { item_id: id } },
          body: { day: today, delta },
        }),
      ),
    onMutate: async ({ id, delta }) => {
      await qc.cancelQueries({ queryKey: ik.dhikrs(today) });
      qc.setQueryData<Dhikr[]>(ik.dhikrs(today), (list) =>
        list?.map((d) =>
          d.id === id
            ? { ...d, today: d.today + delta, week: d.week + delta, total: d.total + delta }
            : d,
        ),
      );
    },
    onSettled: () => {
      if (qc.isMutating({ mutationKey: ["islam-count"] }) === 1)
        return Promise.all([
          qc.invalidateQueries({ queryKey: ik.dhikrs(today) }),
          qc.invalidateQueries({ queryKey: ik.history }),
        ]);
    },
  });
}

/** Every day something was said, oldest first. */
export function useDhikrHistory() {
  return useQuery({
    queryKey: ik.history,
    queryFn: async () => unwrap(await api.GET("/islam/dhikrs/history")),
  });
}

// ------------------------------------------------------------------ prayer times

export function usePrayerTimes(today: string) {
  return useQuery({
    queryKey: [...ik.prayer, today],
    queryFn: async () => unwrap(await api.GET("/islam/prayer", { params: { query: { today } } })),
    staleTime: 60 * 60_000,
  });
}

export function usePrayerCities(search: string) {
  return useQuery({
    queryKey: ik.cities(search),
    queryFn: async () =>
      unwrap(await api.GET("/islam/prayer/cities", { params: { query: { search } } })),
    enabled: search.length >= 2,
    staleTime: Infinity,
    retry: false,
  });
}

export function useSetPrayerPlace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (place: PrayerPlace) =>
      unwrap(await api.PUT("/islam/prayer/place", { body: place })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ik.prayer }),
  });
}

// ------------------------------------------------------------------ quran

export function useReadings() {
  return useQuery({
    queryKey: ik.readings,
    queryFn: async () => unwrap(await api.GET("/islam/quran/readings")),
  });
}

export function useSaveReading() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, data }: { id?: number; data: QuranReadingIn }) =>
      id
        ? unwrap(
            await api.PUT("/islam/quran/readings/{item_id}", {
              params: { path: { item_id: id } },
              body: data,
            }),
          )
        : unwrap(await api.POST("/islam/quran/readings", { body: data })),
    onSuccess: refresh,
  });
}

export function useSavedAyahs() {
  return useQuery({
    queryKey: ik.ayahs,
    queryFn: async () => unwrap(await api.GET("/islam/quran/ayahs")),
  });
}

export function useSaveAyah() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, data }: { id?: number; data: SavedAyahIn }) =>
      id
        ? unwrap(
            await api.PUT("/islam/quran/ayahs/{item_id}", {
              params: { path: { item_id: id } },
              body: data,
            }),
          )
        : unwrap(await api.POST("/islam/quran/ayahs", { body: data })),
    onSuccess: refresh,
  });
}

// ------------------------------------------------------------------ ramadan

export function useRamadan() {
  return useQuery({
    queryKey: ik.ramadan,
    queryFn: async () => unwrap(await api.GET("/islam/ramadan")),
  });
}

export function useSaveRamadanPeriod() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ year, data }: { year: number; data: RamadanPeriodIn }) =>
      unwrap(
        await api.PUT("/islam/ramadan/periods/{year}", { params: { path: { year } }, body: data }),
      ),
    onSuccess: refresh,
  });
}

export function useSaveRamadanDay() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ day, data }: { day: string; data: RamadanDayIn }) =>
      unwrap(await api.PUT("/islam/ramadan/days/{day}", { params: { path: { day } }, body: data })),
    onSuccess: refresh,
  });
}

// ------------------------------------------------------------------ hadiths

export function useHadiths() {
  return useQuery({
    queryKey: ik.hadiths,
    queryFn: async () => unwrap(await api.GET("/islam/hadiths")),
  });
}

export function useSaveHadith() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, data }: { id?: number; data: HadithIn }) =>
      id
        ? unwrap(
            await api.PUT("/islam/hadiths/{item_id}", {
              params: { path: { item_id: id } },
              body: data,
            }),
          )
        : unwrap(await api.POST("/islam/hadiths", { body: data })),
    onSuccess: refresh,
  });
}

// ------------------------------------------------------------------ delete

export function useDeleteIslamItem() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({
      what,
      id,
    }: {
      what: "dhikr" | "reading" | "ayah" | "hadith";
      id: number;
    }) => {
      const params = { params: { path: { item_id: id } } };
      if (what === "dhikr") unwrap(await api.DELETE("/islam/dhikrs/{item_id}", params));
      else if (what === "reading")
        unwrap(await api.DELETE("/islam/quran/readings/{item_id}", params));
      else if (what === "ayah") unwrap(await api.DELETE("/islam/quran/ayahs/{item_id}", params));
      else unwrap(await api.DELETE("/islam/hadiths/{item_id}", params));
    },
    onSuccess: refresh,
  });
}
