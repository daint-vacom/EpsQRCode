import { epsApi, epsGraphql } from '@/features/eps/api/eps-api-client';
import {
  fromEpsChecklist,
  type EpsChecklistGroup,
} from '../model/safety-inspection-checklist';
import type {
  SafetyInspectionConfigScope,
  SafetyInspectionTypeConfigDirect,
  SafetyInspectionTypeConfigView,
  SaveSafetyInspectionTypeConfigInput,
} from '../model/safety-inspection-type-config';

type EpsConfigDirect = Omit<SafetyInspectionTypeConfigDirect, 'checklist'> & {
  checklist: EpsChecklistGroup[] | null;
};

type EpsConfigView = Omit<
  SafetyInspectionTypeConfigView,
  'catalogTypeId' | 'checklist' | 'directConfig'
> & {
  catalogTypeId: string | null;
  checklist: EpsChecklistGroup[];
  directConfig: EpsConfigDirect | null;
};

const TYPE_CONFIGS_QUERY = `
  query SafetyInspectionTypeConfigs($scopeKind: String!, $scopeId: UUID!) {
    safetyInspectionTypeConfigs(scopeKind: $scopeKind, scopeId: $scopeId) {
      typeId
      catalogTypeId
      typeName
      checklist { id name criteria { id content detail } }
      intervalValue
      intervalUnit
      enabled
      startsOn
      sourceKind
      sourceId
      hasParent
      directConfig {
        catalogTypeId
        nameOverride
        checklist { id name criteria { id content detail } }
        intervalValue
        intervalUnit
        enabled
        startsOn
      }
    }
  }
`;

export async function loadSafetyInspectionTypeConfigs(
  scopeKind: SafetyInspectionConfigScope,
  scopeId: string,
  signal?: AbortSignal,
): Promise<SafetyInspectionTypeConfigView[]> {
  const { safetyInspectionTypeConfigs } = await epsGraphql<{
    safetyInspectionTypeConfigs: EpsConfigView[];
  }>(TYPE_CONFIGS_QUERY, { scopeKind, scopeId }, signal);

  return safetyInspectionTypeConfigs.map((config) => ({
    ...config,
    catalogTypeId: config.catalogTypeId ?? '',
    checklist: fromEpsChecklist(config.checklist),
    directConfig: config.directConfig && {
      ...config.directConfig,
      checklist:
        config.directConfig.checklist &&
        fromEpsChecklist(config.directConfig.checklist),
    },
  }));
}

/** Cấu hình kiểm định gửi kèm nhóm, mẫu, thiết bị, hoặc gửi riêng một loại. */
export function toEpsInspectionConfig({
  typeId,
  removed,
  catalogTypeId,
  typeName,
  checklist,
  intervalValue,
  intervalUnit,
  enabled,
  startsOn,
}: SaveSafetyInspectionTypeConfigInput) {
  return {
    typeId,
    catalogTypeId,
    typeName,
    checklist,
    checklistMode: removed ? 'remove' : 'replace',
    intervalValue,
    intervalUnit,
    enabled,
    startsOn,
  };
}

export async function saveSafetyInspectionTypeConfig(
  input: SaveSafetyInspectionTypeConfigInput,
): Promise<string> {
  await epsApi.put(
    `/safety-inspection-configs/${input.scopeKind}/${input.scopeId}/${input.typeId}`,
    toEpsInspectionConfig(input),
  );
  return input.typeId;
}
