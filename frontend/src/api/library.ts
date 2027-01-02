import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap, type LibraryIn } from "./client";

const lk = ["library"] as const;

export function useLibrary() {
  return useQuery({
    queryKey: lk,
    queryFn: async () => unwrap(await api.GET("/library")),
  });
}

export function useSaveLibraryItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id?: number; data: LibraryIn }) =>
      id
        ? unwrap(
            await api.PUT("/library/{item_id}", { params: { path: { item_id: id } }, body: data }),
          )
        : unwrap(await api.POST("/library", { body: data })),
    onSuccess: () => qc.invalidateQueries({ queryKey: lk }),
  });
}

export function useDeleteLibraryItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.DELETE("/library/{item_id}", { params: { path: { item_id: id } } })),
    onSuccess: () => qc.invalidateQueries({ queryKey: lk }),
  });
}
