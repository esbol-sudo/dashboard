import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  api,
  unwrap,
  type BuyIn,
  type Currency,
  type DebtIn,
  type NewSavingsIn,
  type SavingsEntryIn,
  type SavingsIn,
  type TransactionIn,
  type WishIn,
} from "./client";

const fk = {
  all: ["finance"] as const,
  summary: (month: string) => ["finance", "summary", month] as const,
  transactions: (month: string) => ["finance", "transactions", month] as const,
  wishes: ["finance", "wishes"] as const,
  savings: ["finance", "savings"] as const,
  debts: ["finance", "debts"] as const,
};

export function useFinanceSummary(month: string) {
  return useQuery({
    queryKey: fk.summary(month),
    queryFn: async () =>
      unwrap(await api.GET("/finance/summary", { params: { query: { month } } })),
    placeholderData: keepPreviousData,
  });
}

export function useTransactions(month: string) {
  return useQuery({
    queryKey: fk.transactions(month),
    queryFn: async () =>
      unwrap(await api.GET("/finance/transactions", { params: { query: { month } } })),
  });
}

export function useWishes() {
  return useQuery({
    queryKey: fk.wishes,
    queryFn: async () => unwrap(await api.GET("/finance/wishes")),
  });
}

function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: fk.all });
}

export function useSaveTransaction() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, data }: { id?: number; data: TransactionIn }) =>
      id
        ? unwrap(
            await api.PUT("/finance/transactions/{item_id}", {
              params: { path: { item_id: id } },
              body: data,
            }),
          )
        : unwrap(await api.POST("/finance/transactions", { body: data })),
    onSuccess: refresh,
  });
}

export function useDeleteTransaction() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(
        await api.DELETE("/finance/transactions/{item_id}", {
          params: { path: { item_id: id } },
        }),
      ),
    onSuccess: refresh,
  });
}

export function useSaveWish() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, data }: { id?: number; data: WishIn }) =>
      id
        ? unwrap(
            await api.PUT("/finance/wishes/{item_id}", {
              params: { path: { item_id: id } },
              body: data,
            }),
          )
        : unwrap(await api.POST("/finance/wishes", { body: data })),
    onSuccess: refresh,
  });
}

export function useDeleteWish() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.DELETE("/finance/wishes/{item_id}", { params: { path: { item_id: id } } })),
    onSuccess: refresh,
  });
}

export function useBuyWish() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, data }: { id: number; data: BuyIn }) =>
      unwrap(
        await api.POST("/finance/wishes/{item_id}/buy", {
          params: { path: { item_id: id } },
          body: data,
        }),
      ),
    onSuccess: refresh,
  });
}

export function useSetCurrency() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (currency: Currency) =>
      unwrap(await api.PUT("/finance/settings", { body: { currency } })),
    onSuccess: refresh,
  });
}

export function useSavings() {
  return useQuery({
    queryKey: fk.savings,
    queryFn: async () => unwrap(await api.GET("/finance/savings")),
  });
}

export function useSaveSavings() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, data }: { id?: number; data: NewSavingsIn | SavingsIn }) =>
      id
        ? unwrap(
            await api.PUT("/finance/savings/{account_id}", {
              params: { path: { account_id: id } },
              body: data,
            }),
          )
        : unwrap(await api.POST("/finance/savings", { body: data as NewSavingsIn })),
    onSuccess: refresh,
  });
}

export function useDeleteSavings() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(
        await api.DELETE("/finance/savings/{account_id}", {
          params: { path: { account_id: id } },
        }),
      ),
    onSuccess: refresh,
  });
}

/** A deposit or a withdrawal (negative amount), or the balance as it is now. */
export function useSavingsMove() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({
      id,
      entry,
      balance,
    }: {
      id: number;
      entry?: SavingsEntryIn;
      balance?: { balance: number; day: string };
    }) =>
      balance
        ? unwrap(
            await api.PUT("/finance/savings/{account_id}/balance", {
              params: { path: { account_id: id } },
              body: balance,
            }),
          )
        : unwrap(
            await api.POST("/finance/savings/{account_id}/entries", {
              params: { path: { account_id: id } },
              body: entry!,
            }),
          ),
    onSuccess: refresh,
  });
}

export function useDeleteSavingsEntry() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, entry }: { id: number; entry: number }) =>
      unwrap(
        await api.DELETE("/finance/savings/{account_id}/entries/{entry_id}", {
          params: { path: { account_id: id, entry_id: entry } },
        }),
      ),
    onSuccess: refresh,
  });
}

export function useDebts() {
  return useQuery({
    queryKey: fk.debts,
    queryFn: async () => unwrap(await api.GET("/finance/debts")),
  });
}

export function useSaveDebt() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, data }: { id?: number; data: DebtIn }) =>
      id
        ? unwrap(
            await api.PUT("/finance/debts/{debt_id}", {
              params: { path: { debt_id: id } },
              body: data,
            }),
          )
        : unwrap(await api.POST("/finance/debts", { body: data })),
    onSuccess: refresh,
  });
}

export function useDeleteDebt() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async (id: number) =>
      unwrap(await api.DELETE("/finance/debts/{debt_id}", { params: { path: { debt_id: id } } })),
    onSuccess: refresh,
  });
}

/** A payment on a debt, and optionally the same amount as an expense. */
export function usePayDebt() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({
      id,
      data,
      expense,
    }: {
      id: number;
      data: { day: string; amount: number; note: string | null };
      expense?: string; // category
    }) => {
      const out = unwrap(
        await api.POST("/finance/debts/{debt_id}/payments", {
          params: { path: { debt_id: id } },
          body: data,
        }),
      );
      if (expense)
        unwrap(
          await api.POST("/finance/transactions", {
            body: {
              kind: "expense",
              amount: data.amount,
              day: data.day,
              category: expense,
              note: data.note ?? out.title,
            },
          }),
        );
      return out;
    },
    onSuccess: refresh,
  });
}

export function useDeleteDebtPayment() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ id, payment }: { id: number; payment: number }) =>
      unwrap(
        await api.DELETE("/finance/debts/{debt_id}/payments/{payment_id}", {
          params: { path: { debt_id: id, payment_id: payment } },
        }),
      ),
    onSuccess: refresh,
  });
}
