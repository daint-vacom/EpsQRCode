import { accountingDashboardKeys } from '@/project/dashboard/hooks/use-accounting-dashboard';
import { handoverDashboardKeys } from '@/project/dashboard/hooks/use-handover-dashboard';
import { pendingDocumentCountsKey } from '@/project/layout/use-my-pending-document-counts';
import { saveHandoverMaterial } from '@/project/materials/api/materials.api';
import { materialKeys } from '@/project/materials/hooks/use-materials';
import type { SaveMaterialInput } from '@/project/materials/model/material';
import { warehouseStockKeys } from '@/project/warehouse-stock/hooks/use-warehouse-stock';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useUser } from '@/providers/user-provider';
import {
  actOnHandover,
  actOnWarehouseHandover,
  completeHandoverOffline,
  loadHandover,
  loadHandoverFilterSummary,
  loadHandoverHistory,
  loadHandovers,
  saveHandover,
  saveOpenHandoverEdit,
  saveWarehouseHandover,
} from '../api/handovers.api';
import type {
  HandoverFormValues,
  HandoverListFilters,
} from '../model/handover';

export const handoverKeys = {
  all: ['project', 'handovers'] as const,
  lists: () => [...handoverKeys.all, 'list'] as const,
  list: (filters: HandoverListFilters) =>
    [...handoverKeys.lists(), filters] as const,
  summary: (
    userId: string | null,
    search: string,
    filter?: HandoverListFilters['filter'],
  ) =>
    [
      ...handoverKeys.all,
      'filter-summary',
      userId,
      search,
      filter ?? null,
    ] as const,
  detail: (id: string) => [...handoverKeys.all, 'detail', id] as const,
  history: (id: string) => [...handoverKeys.all, 'history', id] as const,
};

export function useHandoversQuery(
  filters: HandoverListFilters = {},
  enabled = true,
) {
  const { userId } = useUser();
  return useQuery({
    queryKey: [...handoverKeys.list(filters), userId],
    queryFn: ({ signal }) => loadHandovers(filters, signal),
    enabled,
    retry: 0,
  });
}

export function useHandoverFilterSummaryQuery(
  search: string,
  enabled = true,
  filter?: HandoverListFilters['filter'],
) {
  const { userId } = useUser();
  return useQuery({
    queryKey: handoverKeys.summary(userId, search, filter),
    queryFn: ({ signal }) => loadHandoverFilterSummary(search, filter, signal),
    enabled,
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[3] === userId ? previousData : undefined,
    retry: 0,
  });
}

export function useHandoverQuery(id: string, enabled = true) {
  return useQuery({
    queryKey: handoverKeys.detail(id),
    queryFn: () => loadHandover(id),
    enabled: Boolean(id) && enabled,
    retry: 0,
  });
}

export function useHandoverHistoryQuery(id: string, enabled = true) {
  return useQuery({
    queryKey: handoverKeys.history(id),
    queryFn: ({ signal }) => loadHandoverHistory(id, signal),
    enabled: Boolean(id) && enabled,
    retry: 0,
  });
}

export function useSaveHandoverMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      values,
    }: {
      id: string | null;
      values: HandoverFormValues;
    }) => saveHandover(id, values),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: pendingDocumentCountsKey,
      });
      queryClient.invalidateQueries({ queryKey: handoverKeys.all });
      queryClient.invalidateQueries({ queryKey: ['project', 'materials'] });
    },
  });
}

export function useSaveWarehouseHandoverMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveWarehouseHandover,
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({
        queryKey: pendingDocumentCountsKey,
      });
      queryClient.invalidateQueries({ queryKey: handoverKeys.all });
      queryClient.invalidateQueries({ queryKey: ['project', 'materials'] });
      queryClient.invalidateQueries({
        queryKey: ['project', 'material-receipts'],
      });
      if (input.id)
        queryClient.invalidateQueries({
          queryKey: handoverKeys.detail(input.id),
        });
    },
  });
}

export function useSaveOpenHandoverEditMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveOpenHandoverEdit,
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({
        queryKey: pendingDocumentCountsKey,
      });
      void queryClient.invalidateQueries({ queryKey: handoverKeys.all });
      void queryClient.invalidateQueries({
        queryKey: ['project', 'materials'],
      });
      void queryClient.invalidateQueries({
        queryKey: ['project', 'material-receipts'],
      });
      void queryClient.invalidateQueries({
        queryKey: handoverKeys.detail(input.id),
      });
      void queryClient.invalidateQueries({
        queryKey: handoverKeys.history(input.id),
      });
    },
  });
}

export function useSaveHandoverMaterialMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      handoverId,
      material,
    }: {
      handoverId: string;
      material: SaveMaterialInput;
    }) => saveHandoverMaterial(handoverId, material),
    onSuccess: (_savedId, input) => {
      queryClient.invalidateQueries({
        queryKey: handoverKeys.detail(input.handoverId),
      });
      queryClient.invalidateQueries({ queryKey: materialKeys.all });
      queryClient.invalidateQueries({
        queryKey: ['project', 'material-safety-inspections'],
      });
      queryClient.invalidateQueries({ queryKey: handoverDashboardKeys.all });
      queryClient.invalidateQueries({ queryKey: accountingDashboardKeys.all });
    },
  });
}

export function useHandoverActionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: actOnHandover,
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({
        queryKey: pendingDocumentCountsKey,
      });
      queryClient.invalidateQueries({ queryKey: handoverKeys.all });
      queryClient.invalidateQueries({ queryKey: ['project', 'materials'] });
      queryClient.invalidateQueries({
        queryKey: handoverKeys.detail(input.id),
      });
      queryClient.invalidateQueries({
        queryKey: handoverKeys.history(input.id),
      });
    },
  });
}

export function useCompleteHandoverOfflineMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: completeHandoverOffline,
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({
        queryKey: pendingDocumentCountsKey,
      });
      queryClient.invalidateQueries({ queryKey: handoverKeys.all });
      queryClient.invalidateQueries({ queryKey: ['project', 'materials'] });
      queryClient.invalidateQueries({
        queryKey: handoverKeys.detail(input.id),
      });
      queryClient.invalidateQueries({
        queryKey: handoverKeys.history(input.id),
      });
    },
  });
}

export function useWarehouseHandoverActionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: actOnWarehouseHandover,
    onSuccess: (_result, input) => {
      void queryClient.invalidateQueries({
        queryKey: pendingDocumentCountsKey,
      });
      queryClient.invalidateQueries({ queryKey: handoverKeys.all });
      queryClient.invalidateQueries({ queryKey: ['project', 'materials'] });
      queryClient.invalidateQueries({ queryKey: warehouseStockKeys.all });
      queryClient.invalidateQueries({ queryKey: handoverDashboardKeys.all });
      queryClient.invalidateQueries({ queryKey: accountingDashboardKeys.all });
      queryClient.invalidateQueries({
        queryKey: handoverKeys.detail(input.id),
      });
      queryClient.invalidateQueries({
        queryKey: handoverKeys.history(input.id),
      });
      queryClient.invalidateQueries({
        queryKey: ['project', 'material-receipts'],
      });
    },
  });
}
