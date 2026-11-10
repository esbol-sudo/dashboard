import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, UnauthorizedError } from "@/api/client";

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: async () => {
      const { data, response } = await api.GET("/auth/me");
      if (response.status === 401) throw new UnauthorizedError();
      if (!data) throw new Error(`/auth/me failed: ${response.status}`);
      return data;
    },
    retry: (count, err) => !(err instanceof UnauthorizedError) && count < 2,
    staleTime: 5 * 60_000,
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await api.POST("/auth/logout");
    },
    onSuccess: () => qc.resetQueries({ queryKey: ["me"] }),
  });
}

/** Full-page redirect: Google OAuth must run in the top-level window. */
export const LOGIN_URL = "/api/auth/login";
