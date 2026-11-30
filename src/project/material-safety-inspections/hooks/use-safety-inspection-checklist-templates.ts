import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  deleteSafetyInspectionChecklistTemplate,
  loadSafetyInspectionChecklistTemplates,
  saveSafetyInspectionChecklistTemplate,
} from '../api/safety-inspection-checklist-templates.api';
import type { SafetyInspectionChecklistTemplateInput } from '../model/safety-inspection-checklist-template';

export const safetyInspectionChecklistTemplateKeys = {
  all: ['project', 'safety-inspection-checklist-templates'] as const,
};

export function useSafetyInspectionChecklistTemplatesQuery(enabled = true) {
  return useQuery({
    queryKey: safetyInspectionChecklistTemplateKeys.all,
    queryFn: ({ signal }) => loadSafetyInspectionChecklistTemplates(signal),
    enabled,
    retry: 0,
  });
}

function useChecklistTemplateMutation<TInput>(
  mutationFn: (input: TInput) => Promise<void>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: safetyInspectionChecklistTemplateKeys.all,
      }),
  });
}

export function useSaveSafetyInspectionChecklistTemplateMutation() {
  return useChecklistTemplateMutation(
    (input: SafetyInspectionChecklistTemplateInput) =>
      saveSafetyInspectionChecklistTemplate(input),
  );
}

export function useDeleteSafetyInspectionChecklistTemplateMutation() {
  return useChecklistTemplateMutation((id: string) =>
    deleteSafetyInspectionChecklistTemplate(id),
  );
}
