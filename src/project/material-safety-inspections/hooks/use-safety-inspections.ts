import { pendingDocumentCountsKey } from '@/project/layout/use-my-pending-document-counts';
import { safetyInspectionReportKeys } from '@/project/reports/hooks/use-safety-inspection-report';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useUser } from '@/providers/user-provider';
import {
  deleteMaterialSafetyInspectionDraft,
  loadMaterialSafetyInspectionHistoryTypes,
  loadMaterialSafetyInspectionPlan,
  loadMaterialSafetyInspectionQueue,
  loadMaterialSafetyInspections,
  loadMaterialSafetyInspectionTypes,
  loadSafetyInspection,
  loadSafetyInspectionFilterSummary,
  loadSafetyInspectionList,
  saveMaterialSafetyInspection,
  startMaterialSafetyInspectionDraft,
  updateMaterialSafetyInspectionNextDueDate,
} from '../api/safety-inspections.api';
import type {
  MaterialSafetyInspectionPlanFilters,
  MaterialSafetyInspectionQueueFilters,
  SafetyInspectionAttachment,
  SafetyInspectionFormValues,
  SafetyInspectionListFilters,
} from '../model/safety-inspection';

export const safetyInspectionKeys = {
  all: ['project', 'material-safety-inspections'] as const,
  queue: (
    userId: string | null,
    filters: MaterialSafetyInspectionQueueFilters,
  ) => [...safetyInspectionKeys.all, 'queue', userId, filters] as const,
  plan: (userId: string | null, filters: MaterialSafetyInspectionPlanFilters) =>
    [...safetyInspectionKeys.all, 'plan', userId, filters] as const,
  management: (filters: SafetyInspectionListFilters) =>
    [...safetyInspectionKeys.all, 'management', filters] as const,
  managementSummary: (
    userId: string | null,
    search: string,
    inspectionTypeId: string,
    filter?: SafetyInspectionListFilters['filter'],
  ) =>
    [
      ...safetyInspectionKeys.all,
      'management-summary',
      userId,
      search,
      inspectionTypeId,
      filter ?? null,
    ] as const,
  list: (materialId: string) =>
    [...safetyInspectionKeys.all, 'material', materialId] as const,
  detail: (inspectionId: string) =>
    [...safetyInspectionKeys.all, 'detail', inspectionId] as const,
};

export function useMaterialSafetyInspectionQueueQuery(
  filters: MaterialSafetyInspectionQueueFilters,
  enabled = true,
) {
  const { userId } = useUser();

  return useQuery({
    queryKey: safetyInspectionKeys.queue(userId, filters),
    queryFn: ({ signal }) => loadMaterialSafetyInspectionQueue(filters, signal),
    enabled,
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[3] === userId ? previousData : undefined,
    retry: 0,
  });
}

export function useMaterialSafetyInspectionPlanQuery(
  filters: MaterialSafetyInspectionPlanFilters,
  enabled = true,
) {
  const { userId } = useUser();

  return useQuery({
    queryKey: safetyInspectionKeys.plan(userId, filters),
    queryFn: ({ signal }) => loadMaterialSafetyInspectionPlan(filters, signal),
    enabled,
    retry: 0,
  });
}

export function useSafetyInspectionListQuery(
  filters: SafetyInspectionListFilters,
  enabled = true,
) {
  const { userId } = useUser();
  return useQuery({
    queryKey: [...safetyInspectionKeys.management(filters), userId],
    queryFn: ({ signal }) => loadSafetyInspectionList(filters, signal),
    enabled,
    retry: 0,
  });
}

export function useSafetyInspectionFilterSummaryQuery(
  search: string,
  inspectionTypeId: string,
  enabled = true,
  filter?: SafetyInspectionListFilters['filter'],
) {
  const { userId } = useUser();

  return useQuery({
    queryKey: safetyInspectionKeys.managementSummary(
      userId,
      search,
      inspectionTypeId,
      filter,
    ),
    queryFn: ({ signal }) =>
      loadSafetyInspectionFilterSummary(
        search,
        inspectionTypeId,
        filter,
        signal,
      ),
    enabled,
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[3] === userId ? previousData : undefined,
    retry: 0,
  });
}

export function useMaterialSafetyInspectionsQuery(
  materialId: string,
  enabled = true,
  inspectionTypeId?: string,
) {
  const { userId } = useUser();
  return useQuery({
    queryKey: [
      ...safetyInspectionKeys.list(materialId),
      userId,
      inspectionTypeId,
    ],
    queryFn: ({ signal }) =>
      loadMaterialSafetyInspections(materialId, signal, inspectionTypeId),
    enabled: Boolean(materialId) && enabled,
    retry: 0,
  });
}

export function useSafetyInspectionQuery(inspectionId: string, enabled = true) {
  return useQuery({
    queryKey: safetyInspectionKeys.detail(inspectionId),
    queryFn: ({ signal }) => loadSafetyInspection(inspectionId, signal),
    enabled: Boolean(inspectionId) && enabled,
    retry: 0,
  });
}

export function useMaterialSafetyInspectionTypesQuery(
  materialId: string,
  enabled = true,
) {
  const { userId } = useUser();
  return useQuery({
    queryKey: [...safetyInspectionKeys.all, 'types', materialId, userId],
    queryFn: ({ signal }) =>
      loadMaterialSafetyInspectionTypes(materialId, signal),
    enabled: Boolean(materialId) && enabled,
    retry: 0,
  });
}

export function useMaterialSafetyInspectionHistoryTypesQuery(
  materialId: string,
) {
  const { userId } = useUser();
  return useQuery({
    queryKey: [
      ...safetyInspectionKeys.list(materialId),
      'history-types',
      userId,
    ],
    queryFn: ({ signal }) =>
      loadMaterialSafetyInspectionHistoryTypes(materialId, signal),
    enabled: Boolean(materialId),
    retry: 0,
  });
}

export function useStartMaterialSafetyInspectionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      materialId: string;
      inspectionTypeId: string;
      inspectorName: string;
      inspectedAt: Date;
    }) => {
      const { id } = await startMaterialSafetyInspectionDraft(
        input.materialId,
        input.inspectionTypeId,
        input.inspectorName,
        input.inspectedAt,
      );
      return id;
    },
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: safetyInspectionReportKeys.all,
        }),
        queryClient.invalidateQueries({ queryKey: pendingDocumentCountsKey }),
        queryClient.invalidateQueries({ queryKey: safetyInspectionKeys.all }),
      ]),
  });
}

export function useSaveMaterialSafetyInspectionMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      inspectionId: string;
      expectedVersion: number;
      values: SafetyInspectionFormValues;
      attachments: SafetyInspectionAttachment[];
      files: File[];
      complete: boolean;
    }) => saveMaterialSafetyInspection(input),
    onSuccess: (_result, input) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: safetyInspectionReportKeys.all,
        }),
        queryClient.invalidateQueries({ queryKey: pendingDocumentCountsKey }),
        queryClient.invalidateQueries({ queryKey: safetyInspectionKeys.all }),
        queryClient.invalidateQueries({
          queryKey: safetyInspectionKeys.detail(input.inspectionId),
        }),
      ]),
  });
}

export function useDeleteMaterialSafetyInspectionDraftMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (inspectionId: string) =>
      deleteMaterialSafetyInspectionDraft(inspectionId),
    onSuccess: (_result, inspectionId) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: safetyInspectionReportKeys.all,
        }),
        queryClient.invalidateQueries({ queryKey: pendingDocumentCountsKey }),
        queryClient.invalidateQueries({ queryKey: safetyInspectionKeys.all }),
        queryClient.removeQueries({
          queryKey: safetyInspectionKeys.detail(inspectionId),
        }),
      ]),
  });
}

export function useUpdateMaterialSafetyInspectionNextDueDateMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      materialId: string;
      inspectionTypeId: string;
      nextDueDate: string;
    }) =>
      updateMaterialSafetyInspectionNextDueDate(
        input.materialId,
        input.inspectionTypeId,
        input.nextDueDate,
      ),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: safetyInspectionReportKeys.all,
        }),
        queryClient.invalidateQueries({ queryKey: pendingDocumentCountsKey }),
        queryClient.invalidateQueries({ queryKey: safetyInspectionKeys.all }),
      ]),
  });
}
