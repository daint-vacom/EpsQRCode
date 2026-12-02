import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  archiveSafetyInspectionTypeCatalogItem,
  loadSafetyInspectionTypeCatalog,
  saveSafetyInspectionTypeCatalogItem,
} from '../api/safety-inspection-type-catalog.api';
import type { SafetyInspectionTypeCatalogInput } from '../model/safety-inspection-type-catalog';

export const safetyInspectionTypeCatalogKeys = {
  all: ['project', 'safety-inspection-type-catalog'] as const,
};

export function useSafetyInspectionTypeCatalogQuery(enabled = true) {
  return useQuery({
    queryKey: safetyInspectionTypeCatalogKeys.all,
    queryFn: ({ signal }) => loadSafetyInspectionTypeCatalog(signal),
    enabled,
    retry: 0,
  });
}

export function useSaveSafetyInspectionTypeCatalogMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SafetyInspectionTypeCatalogInput) =>
      saveSafetyInspectionTypeCatalogItem(input),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: safetyInspectionTypeCatalogKeys.all,
        }),
        queryClient.invalidateQueries({
          queryKey: ['project', 'material-safety-inspections'],
        }),
        queryClient.invalidateQueries({
          queryKey: ['project', 'safety-inspection-checklist-templates'],
        }),
      ]),
  });
}

export function useArchiveSafetyInspectionTypeCatalogMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => archiveSafetyInspectionTypeCatalogItem(id),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: safetyInspectionTypeCatalogKeys.all,
        }),
        queryClient.invalidateQueries({
          queryKey: ['project', 'material-safety-inspections'],
        }),
        queryClient.invalidateQueries({
          queryKey: ['project', 'safety-inspection-checklist-templates'],
        }),
      ]),
  });
}
