import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { api, unwrap, type GEventIn } from "./client";

const ck = {
  cals: ["calendar", "cals"] as const,
  events: (start: string, end: string) => ["calendar", "events", start, end] as const,
};

/** Full-page redirect: Google consent must run in the top-level window. */
export const CALENDAR_CONNECT_URL = "/api/google/connect";

export function useGoogleStatus() {
  return useQuery({
    queryKey: ["google", "status"],
    queryFn: async () => unwrap(await api.GET("/google/status")),
  });
}

export function useCalendars(enabled: boolean) {
  return useQuery({
    queryKey: ck.cals,
    enabled,
    queryFn: async () => unwrap(await api.GET("/calendar/calendars")),
  });
}

/** Events between two instants (ISO strings with offset). */
export function useEvents(start: string, end: string, enabled: boolean) {
  return useQuery({
    queryKey: ck.events(start, end),
    enabled,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    queryFn: async () =>
      unwrap(await api.GET("/calendar/events", { params: { query: { start, end } } })),
  });
}

export function useSelectCalendars() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) =>
      unwrap(await api.PUT("/calendar/selection", { body: { ids } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["calendar"] }),
  });
}

export function useCreateEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: GEventIn) => unwrap(await api.POST("/calendar/events", { body })),
    onSuccess: () => {
      toast.success("Event added to Google Calendar");
      return qc.invalidateQueries({ queryKey: ["calendar", "events"] });
    },
  });
}

export function useDeleteEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (v: { calendar_id: string; event_id: string }) =>
      unwrap(await api.DELETE("/calendar/events", { params: { query: v } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["calendar", "events"] }),
  });
}
