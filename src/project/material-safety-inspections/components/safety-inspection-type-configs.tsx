import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildPath, ROUTES } from '@/constants/routes';
import {
  CircleAlert,
  ClipboardCheck,
  ClipboardList,
  Eye,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { FormattedMessage, useIntl } from 'react-intl';
import { Link, useLocation } from 'react-router-dom';
import { toast } from 'sonner';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { formatDate } from '@/lib/date';
import { getApiErrorMessage } from '@/lib/errors';
import { useUser } from '@/providers/user-provider';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { DatePickerInput } from '@/components/ui/inputs/date-picker-input';
import { PageLoading } from '@/components/ui/loading';
import { OptionSelect } from '@/components/ui/option-select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useSafetyInspectionTypeCatalogQuery } from '../hooks/use-safety-inspection-type-catalog';
import {
  useSafetyInspectionTypeConfigsQuery,
  useSaveSafetyInspectionTypeConfigMutation,
} from '../hooks/use-safety-inspection-type-configs';
import {
  useMaterialSafetyInspectionTypesQuery,
  useUpdateMaterialSafetyInspectionNextDueDateMutation,
} from '../hooks/use-safety-inspections';
import type { MaterialSafetyInspectionType } from '../model/safety-inspection';
import { safetyInspectionChecklistSchema } from '../model/safety-inspection-checklist';
import {
  SAFETY_INSPECTION_CHECKLIST_TEMPLATE_VIEW_PERMISSIONS,
  type SafetyInspectionChecklistTemplate,
} from '../model/safety-inspection-checklist-template';
import type {
  SafetyInspectionConfigScope,
  SafetyInspectionTypeConfigView,
  SaveSafetyInspectionTypeConfigInput,
} from '../model/safety-inspection-type-config';
import { SafetyInspectionChecklistDisplay } from './safety-inspection-checklist-display';
import { SafetyInspectionChecklistEditor } from './safety-inspection-checklist-editor';
import { SafetyInspectionChecklistTemplatePicker } from './safety-inspection-checklist-template-picker';
import { formatSafetyInspectionSource } from './safety-inspection-schedule-cells';

interface ConfigDraft {
  catalogTypeId: string;
  typeName: string;
  checklist: SafetyInspectionTypeConfigView['checklist'];
  intervalValue: string;
  intervalUnit: 'day' | 'month' | 'quarter';
  enabled: boolean;
  startsOn: string;
}

interface StagedConfigDraft {
  values: ConfigDraft;
  input: SaveSafetyInspectionTypeConfigInput;
}

const EMPTY_CHECKLIST: NonNullable<ConfigDraft['checklist']> = [];
const INSPECTION_TYPE_TAB_CLASS_NAME =
  'group border border-border bg-background text-foreground hover:bg-muted/50 data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:hover:bg-primary';
const INSPECTION_SOURCE_ICON_KEYS = {
  group: 'materialGroups',
  model: 'materialModels',
  material: 'materials',
} as const;

function hasInspectionTypeConfigError(draft: ConfigDraft): boolean {
  if (!draft.catalogTypeId || !draft.typeName.trim()) return true;

  const intervalValue = Number(draft.intervalValue);
  const checklist = draft.checklist ?? EMPTY_CHECKLIST;
  return (
    !Number.isInteger(intervalValue) ||
    intervalValue < 1 ||
    checklist.length === 0 ||
    !safetyInspectionChecklistSchema.safeParse(checklist).success
  );
}

function getConfigDraft(type: SafetyInspectionTypeConfigView): ConfigDraft {
  const direct = type.directConfig;
  return {
    catalogTypeId: direct?.catalogTypeId ?? type.catalogTypeId,
    typeName: direct?.nameOverride ?? type.typeName,
    checklist: direct?.checklist ?? type.checklist ?? EMPTY_CHECKLIST,
    intervalValue: String(direct?.intervalValue ?? type.intervalValue ?? 1),
    intervalUnit: direct?.intervalUnit ?? type.intervalUnit ?? 'month',
    enabled: direct?.enabled ?? type.enabled,
    startsOn: direct?.startsOn ?? type.startsOn ?? '',
  };
}

function cloneConfigDraft(draft: ConfigDraft): ConfigDraft {
  return {
    ...draft,
    checklist: (draft.checklist ?? EMPTY_CHECKLIST).map((group) => ({
      ...group,
      criteria: group.criteria.map((criterion) => ({ ...criterion })),
    })),
  };
}

function getNewConfigDraft(
  scopeKind: SafetyInspectionConfigScope,
): ConfigDraft {
  return {
    catalogTypeId: '',
    typeName: '',
    checklist: [],
    intervalValue: '1',
    intervalUnit: 'month',
    enabled: true,
    startsOn:
      scopeKind === 'material' ? new Date().toISOString().slice(0, 10) : '',
  };
}

function SafetyInspectionSourceIcon({
  sourceKind,
  label,
}: {
  sourceKind: SafetyInspectionConfigScope;
  label: string;
}) {
  const Icon = PROJECT_FEATURE_ICONS[INSPECTION_SOURCE_ICON_KEYS[sourceKind]];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span role="img" aria-label={label} className="inline-flex">
          <Icon
            aria-hidden="true"
            className="size-3.5 shrink-0 text-muted-foreground group-data-[state=active]:!text-primary-foreground"
          />
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export interface SafetyInspectionTypeConfigsProps {
  scopeKind: SafetyInspectionConfigScope;
  scopeId: string;
  canManage?: boolean;
  readOnly?: boolean;
  deferSave?: boolean;
  scopeExists?: boolean;
  inheritedScopeKind?: SafetyInspectionConfigScope;
  inheritedScopeId?: string | null;
  initialDrafts?: SaveSafetyInspectionTypeConfigInput[];
  onDraftsChange?: (drafts: SaveSafetyInspectionTypeConfigInput[]) => void;
  onAppliedCountChange?: (count: number) => void;
  showMaterialSchedules?: boolean;
}

export function SafetyInspectionTypeConfigs({
  scopeKind,
  scopeId,
  canManage = true,
  readOnly = false,
  deferSave = false,
  scopeExists = true,
  inheritedScopeKind,
  inheritedScopeId,
  initialDrafts,
  onDraftsChange,
  onAppliedCountChange,
  showMaterialSchedules = true,
}: SafetyInspectionTypeConfigsProps) {
  const intl = useIntl();
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}`;
  const typeNameRequiredMessage = intl.formatMessage({
    id: 'project.materials.safetyInspection.typeConfig.validation.typeName',
  });
  const tabErrorMessage = intl.formatMessage({
    id: 'project.materials.safetyInspection.typeConfig.tabError',
  });
  const { hasPermission } = useUser();
  const canViewTemplates =
    SAFETY_INSPECTION_CHECKLIST_TEMPLATE_VIEW_PERMISSIONS.some(hasPermission);
  const query = useSafetyInspectionTypeConfigsQuery(
    scopeKind,
    scopeId,
    scopeExists,
  );
  const inheritedQuery = useSafetyInspectionTypeConfigsQuery(
    inheritedScopeKind ?? scopeKind,
    inheritedScopeId ?? '',
    !scopeExists && Boolean(inheritedScopeKind && inheritedScopeId),
  );
  const materialSchedulesQuery = useMaterialSafetyInspectionTypesQuery(
    scopeId,
    scopeKind === 'material' && scopeExists && showMaterialSchedules,
  );
  const types = useMemo(
    () =>
      scopeExists
        ? (query.data ?? [])
        : (inheritedQuery.data ?? []).map((type) => ({
            ...type,
            hasParent: true,
            directConfig: null,
          })),
    [inheritedQuery.data, query.data, scopeExists],
  );
  const saveMutation = useSaveSafetyInspectionTypeConfigMutation();
  const [selectedTypeId, setSelectedTypeId] = useState<string | null>(null);
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);
  const [deleteTypeDialogOpen, setDeleteTypeDialogOpen] = useState(false);
  const [editingType, setEditingType] =
    useState<SafetyInspectionTypeConfigView | null>(null);
  const [newTypeId, setNewTypeId] = useState<string | null>(null);
  const [newTypeDrafts, setNewTypeDrafts] = useState<
    Array<{ id: string; name: string }>
  >([]);
  const [removedTypeIds, setRemovedTypeIds] = useState<string[]>([]);
  const [pendingEnabledByTypeId, setPendingEnabledByTypeId] = useState<
    Record<string, boolean>
  >({});
  const catalogQuery = useSafetyInspectionTypeCatalogQuery(
    Boolean(
      newTypeId ||
      editingType ||
      types.some((type) => type.sourceKind !== scopeKind),
    ) &&
      canManage &&
      !readOnly,
  );
  const initializedTypeId = useRef<string | null>(null);
  const initialDraftsHydrated = useRef(false);
  const baselineDrafts = useRef(new Map<string, ConfigDraft>());
  const stagedDrafts = useRef(new Map<string, StagedConfigDraft>());
  const form = useForm<ConfigDraft>({
    defaultValues: {
      catalogTypeId: '',
      typeName: '',
      checklist: EMPTY_CHECKLIST,
      intervalValue: '1',
      intervalUnit: 'month',
      enabled: true,
      startsOn: '',
    },
  });

  useEffect(() => {
    if (initialDraftsHydrated.current) return;
    initialDraftsHydrated.current = true;
    if (!initialDrafts?.length) return;

    const isCompleteDraft = (draft: SaveSafetyInspectionTypeConfigInput) =>
      Boolean(
        !draft.removed &&
        draft.catalogTypeId &&
        draft.typeName.trim() &&
        draft.checklist?.length &&
        Number.isInteger(draft.intervalValue) &&
        (draft.intervalValue ?? 0) > 0 &&
        draft.intervalUnit &&
        draft.enabled !== null,
      );
    const hydratedDrafts = initialDrafts.map((draft) =>
      draft.isNew || isCompleteDraft(draft) ? { ...draft, isNew: true } : draft,
    );
    const newDrafts = hydratedDrafts.filter((draft) => draft.isNew);
    onDraftsChange?.(hydratedDrafts);
    for (const draft of hydratedDrafts) {
      stagedDrafts.current.set(draft.typeId, {
        input: draft,
        values: {
          catalogTypeId: draft.catalogTypeId ?? '',
          typeName: draft.typeName,
          checklist: draft.checklist ?? EMPTY_CHECKLIST,
          intervalValue:
            draft.intervalValue == null ? '1' : String(draft.intervalValue),
          intervalUnit: draft.intervalUnit ?? 'month',
          enabled: draft.enabled ?? true,
          startsOn: draft.startsOn ?? '',
        },
      });
    }
    setRemovedTypeIds(
      hydratedDrafts
        .filter((draft) => draft.removed)
        .map((draft) => draft.typeId),
    );
    setPendingEnabledByTypeId(
      Object.fromEntries(
        hydratedDrafts
          .filter((draft) => draft.enabled !== null)
          .map((draft) => [draft.typeId, draft.enabled!]),
      ),
    );
    setNewTypeDrafts(
      newDrafts.map((draft) => ({
        id: draft.typeId,
        name: draft.typeName,
      })),
    );

    const firstNewDraft = newDrafts[0];
    if (firstNewDraft) {
      const staged = stagedDrafts.current.get(firstNewDraft.typeId);
      setNewTypeId(firstNewDraft.typeId);
      setSelectedTypeId(firstNewDraft.typeId);
      initializedTypeId.current = firstNewDraft.typeId;
      form.reset(staged?.values ?? getNewConfigDraft(scopeKind));
    } else {
      const firstVisibleDraft = hydratedDrafts.find((draft) => !draft.removed);
      if (firstVisibleDraft) setSelectedTypeId(firstVisibleDraft.typeId);
    }
  }, [form, initialDrafts, onDraftsChange, scopeKind]);

  useEffect(() => {
    if (scopeExists || !inheritedQuery.isSuccess || !initialDrafts?.length) {
      return;
    }
    const missingDrafts = initialDrafts.filter(
      (draft) =>
        !draft.removed &&
        !types.some((type) => type.typeId === draft.typeId) &&
        !newTypeDrafts.some((newDraft) => newDraft.id === draft.typeId),
    );
    if (!missingDrafts.length) return;

    setNewTypeDrafts((current) => [
      ...current,
      ...missingDrafts.map((draft) => ({
        id: draft.typeId,
        name: draft.typeName,
      })),
    ]);
    const firstMissingDraft = missingDrafts[0];
    if (!newTypeId && firstMissingDraft) {
      setNewTypeId(firstMissingDraft.typeId);
      setSelectedTypeId(firstMissingDraft.typeId);
      initializedTypeId.current = firstMissingDraft.typeId;
      form.reset(
        stagedDrafts.current.get(firstMissingDraft.typeId)?.values ??
          getNewConfigDraft(scopeKind),
      );
    }
  }, [
    form,
    inheritedQuery.isSuccess,
    initialDrafts,
    newTypeDrafts,
    newTypeId,
    scopeExists,
    scopeKind,
    types,
  ]);
  const intervalUnitOptions = useMemo(
    () =>
      (['day', 'month', 'quarter'] as const).map((unit) => ({
        value: unit,
        label: intl.formatMessage({
          id: `project.materials.safetyInspection.typeConfig.units.${unit}`,
        }),
      })),
    [intl],
  );
  const selectedType =
    types.find(
      (type) =>
        type.typeId === selectedTypeId && !removedTypeIds.includes(type.typeId),
    ) ??
    (!selectedTypeId
      ? types.find((type) => !removedTypeIds.includes(type.typeId))
      : undefined) ??
    null;
  const isTypeEnabled = (type: SafetyInspectionTypeConfigView) =>
    pendingEnabledByTypeId[type.typeId] ?? type.enabled;

  useEffect(() => {
    if (!scopeExists) return;
    setPendingEnabledByTypeId((current) => {
      const next = { ...current };
      for (const [typeId, enabled] of Object.entries(next)) {
        const type = types.find((item) => item.typeId === typeId);
        if (type?.enabled === enabled) delete next[typeId];
      }
      return next;
    });
  }, [scopeExists, types]);
  const activeTabId =
    selectedTypeId ??
    selectedType?.typeId ??
    newTypeId ??
    newTypeDrafts[newTypeDrafts.length - 1]?.id;
  const watchedDraft = useWatch({ control: form.control });
  const watchedDraftSnapshot = JSON.stringify(watchedDraft);
  const watchedCatalogTypeId = useWatch({
    control: form.control,
    name: 'catalogTypeId',
  });
  const watchedTypeName = useWatch({ control: form.control, name: 'typeName' });
  const availableCatalogTypes = (catalogQuery.data ?? [])
    .filter(
      (catalogType) =>
        !catalogType.archivedAt || catalogType.id === watchedCatalogTypeId,
    )
    .sort(
      (left, right) =>
        Number(left.isSystem) - Number(right.isSystem) ||
        left.name.localeCompare(right.name, 'vi'),
    );
  const currentDraftTypeId = newTypeId ?? editingType?.typeId ?? null;
  const newTypeIsPersisted = Boolean(
    newTypeId && types.some((type) => type.typeId === newTypeId),
  );
  const unsavedNewTypeId = newTypeIsPersisted ? null : newTypeId;
  const currentConfigTypeId =
    newTypeId ?? editingType?.typeId ?? selectedType?.typeId ?? null;
  const currentMaterialSchedule = materialSchedulesQuery.data?.find(
    (type) => type.typeId === currentConfigTypeId,
  );
  const appliedTypeCount = useMemo(() => {
    const isApplied = (typeId: string, fallback: boolean) => {
      const staged = stagedDrafts.current.get(typeId);
      const currentDraftEnabled =
        typeId === currentDraftTypeId
          ? (watchedDraft as ConfigDraft).enabled
          : undefined;
      return (
        pendingEnabledByTypeId[typeId] ??
        currentDraftEnabled ??
        staged?.input.enabled ??
        fallback
      );
    };

    const configuredTypeIds = new Set(types.map((type) => type.typeId));
    let count = types.reduce((total, type) => {
      if (removedTypeIds.includes(type.typeId)) return total;
      return total + Number(isApplied(type.typeId, type.enabled));
    }, 0);

    for (const draftType of newTypeDrafts) {
      if (
        configuredTypeIds.has(draftType.id) ||
        removedTypeIds.includes(draftType.id)
      ) {
        continue;
      }
      count += Number(isApplied(draftType.id, true));
    }

    return count;
  }, [
    currentDraftTypeId,
    newTypeDrafts,
    pendingEnabledByTypeId,
    removedTypeIds,
    types,
    watchedDraft,
  ]);

  useEffect(() => {
    onAppliedCountChange?.(appliedTypeCount);
  }, [appliedTypeCount, onAppliedCountChange]);

  const errorTypeIds = useMemo(() => {
    const errorIds = new Set<string>();
    const getDraft = (typeId: string, fallback: ConfigDraft) =>
      typeId === currentDraftTypeId
        ? (watchedDraft as ConfigDraft)
        : (stagedDrafts.current.get(typeId)?.values ?? fallback);

    for (const type of types) {
      if (removedTypeIds.includes(type.typeId)) continue;
      if (
        hasInspectionTypeConfigError(
          getDraft(type.typeId, getConfigDraft(type)),
        )
      ) {
        errorIds.add(type.typeId);
      }
    }
    for (const draftType of newTypeDrafts) {
      if (
        hasInspectionTypeConfigError(
          getDraft(draftType.id, getNewConfigDraft(scopeKind)),
        )
      ) {
        errorIds.add(draftType.id);
      }
    }
    if (saveMutation.isError && (currentDraftTypeId ?? selectedTypeId)) {
      errorIds.add(currentDraftTypeId ?? selectedTypeId!);
    }
    return errorIds;
  }, [
    currentDraftTypeId,
    newTypeDrafts,
    removedTypeIds,
    selectedTypeId,
    saveMutation.isError,
    scopeKind,
    types,
    watchedDraft,
  ]);
  const buildSaveInput = useCallback(
    (
      typeId: string,
      draft: ConfigDraft,
    ): SaveSafetyInspectionTypeConfigInput => {
      const intervalValue = Number(draft.intervalValue);
      return {
        scopeKind,
        scopeId,
        typeId,
        isNew: Boolean(
          newTypeId &&
          (!newTypeIsPersisted ||
            newTypeDrafts.some((draftType) => draftType.id === newTypeId)),
        ),
        catalogTypeId: draft.catalogTypeId || null,
        typeName: draft.typeName.trim(),
        checklist: draft.checklist,
        intervalValue:
          intervalValue != null && Number.isInteger(intervalValue)
            ? intervalValue
            : null,
        intervalUnit: draft.intervalUnit,
        enabled: draft.enabled,
        startsOn: scopeKind === 'material' ? draft.startsOn || null : null,
      };
    },
    [newTypeDrafts, newTypeId, newTypeIsPersisted, scopeId, scopeKind],
  );

  const updateTypeEnabled = async (
    type: SafetyInspectionTypeConfigView,
    enabled: boolean,
  ) => {
    setPendingEnabledByTypeId((current) => ({
      ...current,
      [type.typeId]: enabled,
    }));
    saveMutation.reset();

    const input: SaveSafetyInspectionTypeConfigInput =
      type.sourceKind === scopeKind
        ? buildSaveInput(type.typeId, {
            ...getConfigDraft(type),
            enabled,
          })
        : {
            scopeKind,
            scopeId,
            typeId: type.typeId,
            catalogTypeId: type.catalogTypeId,
            typeName: '',
            checklist: null,
            intervalValue: null,
            intervalUnit: null,
            enabled,
            startsOn: scopeKind === 'material' ? type.startsOn : null,
          };

    if (deferSave && onDraftsChange) {
      const values = cloneConfigDraft(getConfigDraft(type));
      values.enabled = enabled;
      stagedDrafts.current.set(type.typeId, { values, input });
      onDraftsChange(
        [...stagedDrafts.current.values()].map((staged) => staged.input),
      );
      return;
    }

    try {
      await saveMutation.mutateAsync(input);
    } catch {
      setPendingEnabledByTypeId((current) => {
        const next = { ...current };
        delete next[type.typeId];
        return next;
      });
    }
  };

  const stageCurrentDraft = useCallback(() => {
    if (!deferSave || !onDraftsChange) return;
    const typeId = newTypeId ?? editingType?.typeId;
    if (!typeId) return;

    const values = cloneConfigDraft(form.getValues());
    const baseline = baselineDrafts.current.get(typeId);
    const isDirty =
      Boolean(newTypeId) ||
      !baseline ||
      JSON.stringify(values) !== JSON.stringify(baseline);
    if (isDirty) {
      stagedDrafts.current.set(typeId, {
        values,
        input: buildSaveInput(typeId, values),
      });
    } else {
      stagedDrafts.current.delete(typeId);
    }
    onDraftsChange(
      [...stagedDrafts.current.values()].map((staged) => staged.input),
    );
  }, [
    buildSaveInput,
    deferSave,
    editingType?.typeId,
    form,
    newTypeId,
    onDraftsChange,
  ]);

  useEffect(() => {
    stageCurrentDraft();
  }, [stageCurrentDraft, watchedDraftSnapshot]);

  useEffect(() => {
    if (!newTypeId) return;
    const name = watchedTypeName.trim();
    setNewTypeDrafts((current) => {
      const draft = current.find((item) => item.id === newTypeId);
      if (!draft || draft.name === name) return current;
      return current.map((item) =>
        item.id === newTypeId ? { ...item, name } : item,
      );
    });
  }, [newTypeId, watchedTypeName]);

  const selectCatalogType = (catalogTypeId: string) => {
    const catalogType = catalogQuery.data?.find(
      (item) => item.id === catalogTypeId,
    );
    if (!catalogType) return;
    form.setValue('catalogTypeId', catalogType.id, { shouldDirty: true });
    if (!catalogType.isSystem) {
      form.setValue('typeName', catalogType.name, { shouldDirty: true });
    }
  };

  const createNewDraft = () => {
    const typeId = crypto.randomUUID();
    setNewTypeDrafts((current) => [...current, { id: typeId, name: '' }]);
    setEditingType(null);
    setNewTypeId(typeId);
    setSelectedTypeId(typeId);
    baselineDrafts.current.delete(typeId);
    initializedTypeId.current = typeId;
    saveMutation.reset();
    form.reset(getNewConfigDraft(scopeKind));
  };

  const openNewDraft = (draftType: { id: string; name: string }) => {
    setEditingType(null);
    setNewTypeId(draftType.id);
    setSelectedTypeId(draftType.id);
    initializedTypeId.current = draftType.id;
    saveMutation.reset();
    form.reset(
      stagedDrafts.current.get(draftType.id)?.values ??
        getNewConfigDraft(scopeKind),
    );
  };

  const openEdit = (type: SafetyInspectionTypeConfigView) => {
    const baseline = getConfigDraft(type);
    if (!baselineDrafts.current.has(type.typeId)) {
      baselineDrafts.current.set(type.typeId, baseline);
    }
    setEditingType(type);
    setNewTypeId(null);
    setSelectedTypeId(type.typeId);
    initializedTypeId.current = type.typeId;
    saveMutation.reset();
    form.reset(stagedDrafts.current.get(type.typeId)?.values ?? baseline);
  };

  useEffect(() => {
    const type = selectedType;
    if (
      !type ||
      type.sourceKind !== scopeKind ||
      newTypeId ||
      !canManage ||
      readOnly ||
      initializedTypeId.current === type.typeId
    ) {
      return;
    }
    const baseline = getConfigDraft(type);
    if (!baselineDrafts.current.has(type.typeId)) {
      baselineDrafts.current.set(type.typeId, baseline);
    }
    setEditingType(type);
    form.reset(stagedDrafts.current.get(type.typeId)?.values ?? baseline);
    initializedTypeId.current = type.typeId;
  }, [canManage, form, newTypeId, readOnly, scopeKind, selectedType]);

  const cancelEditing = () => {
    if (saveMutation.isPending) return;
    saveMutation.reset();
    if (newTypeId) {
      const cancelledTypeId = newTypeId;
      const fallbackDraftType = newTypeDrafts.find(
        (draftType) => draftType.id !== cancelledTypeId,
      );
      setNewTypeDrafts((current) =>
        current.filter((draftType) => draftType.id !== cancelledTypeId),
      );
      setNewTypeId(null);
      initializedTypeId.current = null;
      const fallbackType = types.find(
        (type) =>
          type.typeId !== cancelledTypeId &&
          !removedTypeIds.includes(type.typeId),
      );
      stagedDrafts.current.delete(cancelledTypeId);
      onDraftsChange?.(
        [...stagedDrafts.current.values()].map((staged) => staged.input),
      );
      if (fallbackDraftType) {
        openNewDraft(fallbackDraftType);
      } else if (fallbackType) {
        setSelectedTypeId(fallbackType.typeId);
        if (canManage && !readOnly && fallbackType.sourceKind === scopeKind) {
          openEdit(fallbackType);
        } else {
          setEditingType(null);
          setNewTypeId(null);
        }
      } else {
        setSelectedTypeId(null);
        setEditingType(null);
        form.reset(getNewConfigDraft(scopeKind));
      }
      return;
    }
    if (selectedType) {
      if (canManage && !readOnly && selectedType.sourceKind === scopeKind) {
        openEdit(selectedType);
      } else {
        setEditingType(null);
        setNewTypeId(null);
        setSelectedTypeId(selectedType.typeId);
      }
    }
  };

  const removeCurrentType = async () => {
    const typeId = editingType?.typeId;
    if (!typeId) return;

    const input: SaveSafetyInspectionTypeConfigInput = {
      scopeKind,
      scopeId,
      typeId,
      removed: true,
      catalogTypeId: null,
      typeName: '',
      checklist: null,
      intervalValue: null,
      intervalUnit: null,
      enabled: null,
      startsOn: null,
    };

    if (deferSave && onDraftsChange) {
      stagedDrafts.current.set(typeId, {
        values: cloneConfigDraft(form.getValues()),
        input,
      });
      onDraftsChange(
        [...stagedDrafts.current.values()].map((staged) => staged.input),
      );
    } else {
      try {
        await saveMutation.mutateAsync(input);
      } catch {
        return;
      }
    }

    const remainingTypes = types.filter(
      (type) => type.typeId !== typeId && !removedTypeIds.includes(type.typeId),
    );
    const fallbackDraft = newTypeDrafts[0];
    setRemovedTypeIds((current) =>
      current.includes(typeId) ? current : [...current, typeId],
    );
    if (fallbackDraft) {
      openNewDraft(fallbackDraft);
    } else if (remainingTypes[0]) {
      const fallbackType = remainingTypes[0];
      setSelectedTypeId(fallbackType.typeId);
      if (canManage && !readOnly && fallbackType.sourceKind === scopeKind) {
        openEdit(fallbackType);
      } else {
        setEditingType(null);
        setNewTypeId(null);
      }
    } else {
      setSelectedTypeId(null);
      setEditingType(null);
      setNewTypeId(null);
      initializedTypeId.current = null;
      form.reset(getNewConfigDraft(scopeKind));
    }
  };

  const save = async () => {
    const typeId = newTypeId ?? editingType?.typeId;
    if (!typeId) return;
    if (!(await form.trigger('typeName'))) return;
    const draft = form.getValues();
    if (!draft.catalogTypeId) return;
    const intervalValue = Number(draft.intervalValue);
    if (!Number.isInteger(intervalValue) || intervalValue < 1) {
      form.setError('intervalValue', {
        type: 'validate',
        message: intl.formatMessage({
          id: 'project.materials.safetyInspection.typeConfig.validation.interval',
        }),
      });
      return;
    }
    if (
      !draft.checklist?.length ||
      draft.checklist.some((group) => group.criteria.length === 0)
    ) {
      return;
    }
    try {
      await saveMutation.mutateAsync(buildSaveInput(typeId, draft));
    } catch {
      return;
    }
    setSelectedTypeId(typeId);
    setEditingType(null);
    setNewTypeId(null);
    setNewTypeDrafts((current) =>
      current.filter((draftType) => draftType.id !== typeId),
    );
    initializedTypeId.current = null;
    stagedDrafts.current.delete(typeId);
    baselineDrafts.current.delete(typeId);
  };

  const applyTemplate = (template: SafetyInspectionChecklistTemplate) => {
    if (
      !template.inspectionTypeId ||
      !template.inspectionTypeName ||
      template.intervalValue == null ||
      !template.intervalUnit
    ) {
      return;
    }
    const typeId = newTypeId ?? editingType?.typeId;
    if (!typeId) return;
    if (form.getValues('catalogTypeId') !== template.inspectionTypeId) {
      selectCatalogType(template.inspectionTypeId);
    }
    form.setValue('intervalValue', String(template.intervalValue), {
      shouldDirty: true,
    });
    form.setValue('intervalUnit', template.intervalUnit, {
      shouldDirty: true,
    });
    form.setValue(
      'checklist',
      template.checklist.map((group) => ({
        ...group,
        id: crypto.randomUUID(),
        criteria: group.criteria.map((criterion) => ({
          ...criterion,
          id: crypto.randomUUID(),
        })),
      })),
      { shouldDirty: true },
    );
  };

  return scopeExists && query.isPending ? (
    <PageLoading label={intl.formatMessage({ id: 'common.state.loading' })} />
  ) : !scopeExists && inheritedScopeId && inheritedQuery.isPending ? (
    <PageLoading label={intl.formatMessage({ id: 'common.state.loading' })} />
  ) : scopeExists && query.isError ? (
    <ErrorState
      title={intl.formatMessage({
        id: 'project.materials.errors.loadDetailTitle',
      })}
      description={getApiErrorMessage(query.error)}
      onRetry={() => void query.refetch()}
    />
  ) : (
    <div className="space-y-3">
      {!scopeExists && inheritedQuery.isError ? (
        <ErrorState
          title={intl.formatMessage({
            id: 'project.materials.errors.loadDetailTitle',
          })}
          description={getApiErrorMessage(inheritedQuery.error)}
          onRetry={() => void inheritedQuery.refetch()}
        />
      ) : null}
      <Tabs
        value={activeTabId ?? undefined}
        onValueChange={(value) => {
          const draftType = newTypeDrafts.find((item) => item.id === value);
          if (draftType) {
            stageCurrentDraft();
            openNewDraft(draftType);
            return;
          }
          const type = types.find(
            (item) =>
              item.typeId === value && !removedTypeIds.includes(item.typeId),
          );
          if (type) {
            stageCurrentDraft();
            if (canManage && !readOnly && type.sourceKind === scopeKind) {
              openEdit(type);
            } else {
              setEditingType(null);
              setNewTypeId(null);
              setSelectedTypeId(type.typeId);
              initializedTypeId.current = type.typeId;
              saveMutation.reset();
            }
          }
        }}
        className="min-w-0 space-y-4"
      >
        <div className="max-w-full overflow-x-auto">
          <div className="flex w-max items-center gap-1.5">
            <TabsList
              aria-label={intl.formatMessage({
                id: 'project.materials.safetyInspection.typeConfig.title',
              })}
              variant="button"
              shape="pill"
              size="sm"
              className="w-max bg-transparent p-0"
            >
              {types
                .filter(
                  (type) =>
                    !removedTypeIds.includes(type.typeId) &&
                    !newTypeDrafts.some(
                      (draftType) => draftType.id === type.typeId,
                    ),
                )
                .map((type) => (
                  <TabsTrigger
                    key={type.typeId}
                    value={type.typeId}
                    disabled={Boolean(
                      !deferSave && newTypeId && type.typeId !== newTypeId,
                    )}
                    data-inactive={!isTypeEnabled(type)}
                    className={`${INSPECTION_TYPE_TAB_CLASS_NAME} ${isTypeEnabled(type) ? '' : 'opacity-60'}`}
                  >
                    <SafetyInspectionSourceIcon
                      sourceKind={type.sourceKind}
                      label={formatSafetyInspectionSource(
                        intl,
                        type.sourceKind,
                      )}
                    />
                    {editingType?.typeId === type.typeId
                      ? watchedTypeName.trim() ||
                        intl.formatMessage({
                          id: 'project.materials.safetyInspection.typeConfig.newDraftTab',
                        })
                      : type.typeName.trim() ||
                        intl.formatMessage({
                          id: 'project.materials.safetyInspection.typeConfig.newDraftTab',
                        })}
                    {errorTypeIds.has(type.typeId) ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span
                            role="img"
                            aria-label={tabErrorMessage}
                            className="inline-flex"
                          >
                            <CircleAlert
                              aria-hidden="true"
                              className="size-4 shrink-0 !text-destructive group-data-[state=active]:!text-primary-foreground"
                            />
                          </span>
                        </TooltipTrigger>
                        <TooltipContent variant="destructive">
                          {tabErrorMessage}
                        </TooltipContent>
                      </Tooltip>
                    ) : null}
                  </TabsTrigger>
                ))}
              {newTypeDrafts.map((draftType) => (
                <TabsTrigger
                  key={draftType.id}
                  value={draftType.id}
                  disabled={Boolean(
                    !deferSave && newTypeId && draftType.id !== newTypeId,
                  )}
                  className={INSPECTION_TYPE_TAB_CLASS_NAME}
                >
                  <SafetyInspectionSourceIcon
                    sourceKind={scopeKind}
                    label={formatSafetyInspectionSource(intl, scopeKind)}
                  />
                  {draftType.name.trim() ||
                    intl.formatMessage({
                      id: 'project.materials.safetyInspection.typeConfig.newDraftTab',
                    })}
                  {errorTypeIds.has(draftType.id) ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span
                          role="img"
                          aria-label={tabErrorMessage}
                          className="inline-flex"
                        >
                          <CircleAlert
                            aria-hidden="true"
                            className="size-4 shrink-0 !text-destructive group-data-[state=active]:!text-primary-foreground"
                          />
                        </span>
                      </TooltipTrigger>
                      <TooltipContent variant="destructive">
                        {tabErrorMessage}
                      </TooltipContent>
                    </Tooltip>
                  ) : null}
                </TabsTrigger>
              ))}
            </TabsList>
            {canManage && !readOnly ? (
              <Button
                type="button"
                variant="dashed"
                size="sm"
                shape="circle"
                disabled={Boolean(!deferSave && newTypeId)}
                className="h-8 border-primary text-primary hover:bg-primary/10 hover:text-primary"
                onClick={() => {
                  stageCurrentDraft();
                  createNewDraft();
                }}
              >
                <Plus />
                {intl.formatMessage({
                  id: 'project.materials.safetyInspection.typeConfig.add',
                })}
              </Button>
            ) : null}
          </div>
        </div>
        {!types.some((type) => !removedTypeIds.includes(type.typeId)) &&
        !newTypeDrafts.length &&
        !newTypeId ? (
          <EmptyState
            icon={ClipboardCheck}
            title={intl.formatMessage({
              id: 'project.materials.safetyInspection.typeConfig.empty',
            })}
            className="min-h-28"
          />
        ) : activeTabId ? (
          <TabsContent
            value={activeTabId}
            className="mt-0 focus-visible:outline-none"
          >
            {canManage && !readOnly && (newTypeId || editingType) ? (
              <div className="space-y-4">
                <FormProvider {...form}>
                  <div className="space-y-4">
                    {newTypeId || editingType ? (
                      <>
                        <FormField
                          control={form.control}
                          name="enabled"
                          render={({ field }) => (
                            <FormItem layout="horizontal" labelWidth="md">
                              <FormLabel>
                                {intl.formatMessage({
                                  id: 'project.materials.safetyInspection.typeConfig.enabled',
                                })}
                              </FormLabel>
                              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                                <FormControl>
                                  <Switch
                                    checked={field.value}
                                    onCheckedChange={field.onChange}
                                    disabled={saveMutation.isPending}
                                    aria-label={intl.formatMessage({
                                      id: 'project.materials.safetyInspection.typeConfig.enabled',
                                    })}
                                  />
                                </FormControl>
                                <div className="ml-auto flex items-center gap-2">
                                  {canViewTemplates ? (
                                    <Button
                                      type="button"
                                      variant="primary"
                                      appearance="ghost"
                                      size="md"
                                      onClick={() =>
                                        setTemplatePickerOpen(true)
                                      }
                                    >
                                      <ClipboardList />
                                      {intl.formatMessage({
                                        id: 'project.materials.safetyInspectionTemplates.select',
                                      })}
                                    </Button>
                                  ) : null}
                                  <Button
                                    type="button"
                                    variant="destructive"
                                    appearance="ghost"
                                    size="md"
                                    onClick={() => {
                                      if (newTypeId) {
                                        cancelEditing();
                                        return;
                                      }
                                      saveMutation.reset();
                                      setDeleteTypeDialogOpen(true);
                                    }}
                                  >
                                    <Trash2 />
                                    {intl.formatMessage({
                                      id: 'project.materials.safetyInspection.typeConfig.delete.action',
                                    })}
                                  </Button>
                                </div>
                              </div>
                            </FormItem>
                          )}
                        />
                        {scopeKind === 'material' &&
                        showMaterialSchedules &&
                        scopeExists &&
                        !unsavedNewTypeId &&
                        currentConfigTypeId ? (
                          <SafetyInspectionNextDueDateField
                            materialId={scopeId}
                            inspectionTypeId={currentConfigTypeId}
                            type={currentMaterialSchedule}
                            isLoading={materialSchedulesQuery.isPending}
                            isError={materialSchedulesQuery.isError}
                            error={materialSchedulesQuery.error}
                            onRetry={() =>
                              void materialSchedulesQuery.refetch()
                            }
                            canEdit={
                              canManage &&
                              Boolean(currentMaterialSchedule?.enabled) &&
                              Boolean((watchedDraft as ConfigDraft).enabled)
                            }
                            returnTo={returnTo}
                          />
                        ) : null}
                        <FormItem layout="horizontal" labelWidth="md">
                          <FormLabel>
                            {intl.formatMessage({
                              id: 'project.materials.safetyInspection.typeCatalog.title',
                            })}
                            <span className="text-destructive">*</span>
                          </FormLabel>
                          <FormControl>
                            <OptionSelect
                              options={availableCatalogTypes.map(
                                (catalogType) => ({
                                  value: catalogType.id,
                                  label: catalogType.code
                                    ? `${catalogType.name} (${catalogType.code})`
                                    : catalogType.name,
                                }),
                              )}
                              value={watchedCatalogTypeId ?? ''}
                              onChange={(value) => {
                                if (value) selectCatalogType(value);
                              }}
                              loading={catalogQuery.isPending}
                              disabled={
                                catalogQuery.isPending ||
                                catalogQuery.isError ||
                                availableCatalogTypes.length === 0
                              }
                              canDeselect={false}
                              aria-label={intl.formatMessage({
                                id: 'project.materials.safetyInspection.typeCatalog.title',
                              })}
                              className="min-w-0 flex-1"
                            />
                          </FormControl>
                        </FormItem>
                        <FormField
                          control={form.control}
                          name="typeName"
                          rules={{
                            validate: (value) =>
                              value.trim().length > 0 ||
                              typeNameRequiredMessage,
                          }}
                          render={({ field }) => (
                            <FormItem layout="horizontal" labelWidth="md">
                              <FormLabel>
                                {intl.formatMessage({
                                  id: 'project.materials.safetyInspection.typeConfig.name',
                                })}
                                <span className="text-destructive"> *</span>
                              </FormLabel>
                              <FormControl>
                                <Input
                                  {...field}
                                  required
                                  pattern={'.*\\S.*'}
                                  title={typeNameRequiredMessage}
                                  onBlur={() => {
                                    field.onBlur();
                                    void form.trigger('typeName');
                                  }}
                                />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        {catalogQuery.isError ? (
                          <ErrorState
                            title={intl.formatMessage({
                              id: 'project.materials.safetyInspection.typeCatalog.errors.load',
                            })}
                            description={getApiErrorMessage(catalogQuery.error)}
                            onRetry={() => void catalogQuery.refetch()}
                          />
                        ) : !catalogQuery.isPending &&
                          availableCatalogTypes.length === 0 ? (
                          <p className="text-sm text-muted-foreground">
                            {intl.formatMessage({
                              id: 'project.materials.safetyInspection.typeConfig.noAvailableCatalogTypes',
                            })}
                          </p>
                        ) : null}
                      </>
                    ) : null}
                    {saveMutation.isError ? (
                      <ErrorState
                        title={intl.formatMessage({
                          id: 'project.materials.safetyInspection.typeConfig.errors.saveTitle',
                        })}
                        description={getApiErrorMessage(saveMutation.error)}
                        className="py-2"
                      />
                    ) : null}
                    <FormItem layout="horizontal" labelWidth="md">
                      <FormLabel>
                        {intl.formatMessage({
                          id: 'project.materials.safetyInspection.typeConfig.interval',
                        })}
                      </FormLabel>
                      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_12rem] gap-2">
                        <FormField
                          control={form.control}
                          name="intervalValue"
                          render={({ field }) => (
                            <FormControl>
                              <Input
                                {...field}
                                type="number"
                                min={1}
                                aria-label={intl.formatMessage({
                                  id: 'project.materials.safetyInspection.typeConfig.interval',
                                })}
                              />
                            </FormControl>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="intervalUnit"
                          render={({ field }) => (
                            <FormControl>
                              <OptionSelect
                                options={intervalUnitOptions}
                                value={field.value}
                                onChange={(value) =>
                                  field.onChange(value ?? 'month')
                                }
                                aria-label={intl.formatMessage({
                                  id: 'project.materials.safetyInspection.typeConfig.interval',
                                })}
                              />
                            </FormControl>
                          )}
                        />
                      </div>
                    </FormItem>
                    {scopeKind === 'material' && unsavedNewTypeId ? (
                      <FormItem layout="horizontal" labelWidth="md">
                        <FormLabel>
                          {intl.formatMessage({
                            id: 'project.materials.safetyInspection.typeConfig.startsOn',
                          })}
                        </FormLabel>
                        <FormField
                          control={form.control}
                          name="startsOn"
                          render={({ field }) => (
                            <FormControl>
                              <DatePickerInput
                                value={field.value}
                                onChange={field.onChange}
                                onBlur={field.onBlur}
                                calendarLabel={intl.formatMessage({
                                  id: 'project.materials.safetyInspection.typeConfig.startsOn',
                                })}
                                valueMode="iso-date"
                                variant="md"
                              />
                            </FormControl>
                          )}
                        />
                      </FormItem>
                    ) : null}
                    <div className="w-full min-w-0 space-y-3">
                      <FormField
                        control={form.control}
                        name="checklist"
                        render={({ field }) => (
                          <SafetyInspectionChecklistEditor
                            groups={field.value ?? EMPTY_CHECKLIST}
                            onChange={field.onChange}
                            showCount
                          />
                        )}
                      />
                    </div>
                    {!deferSave ? (
                      <div className="flex justify-end gap-2 border-t pt-4">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={cancelEditing}
                          disabled={saveMutation.isPending}
                        >
                          {intl.formatMessage({
                            id: 'common.actions.cancel',
                          })}
                        </Button>
                        <Button
                          type="button"
                          onClick={() => void save()}
                          loading={saveMutation.isPending}
                          loadingText={intl.formatMessage({
                            id: 'common.state.saving',
                          })}
                          disabled={
                            (!editingType && !newTypeId) ||
                            !watchedCatalogTypeId
                          }
                        >
                          {intl.formatMessage({
                            id: 'common.actions.save',
                          })}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </FormProvider>
              </div>
            ) : selectedType ? (
              <SafetyInspectionTypeConfigDetails
                type={selectedType}
                scopeKind={scopeKind}
                enabled={isTypeEnabled(selectedType)}
                canToggle={canManage && !readOnly}
                readOnly={readOnly}
                isSaving={saveMutation.isPending}
                materialId={scopeId}
                inspectionTypeId={selectedType.typeId}
                showNextDueDate={scopeExists && showMaterialSchedules}
                nextDueType={currentMaterialSchedule}
                nextDueDateLoading={materialSchedulesQuery.isPending}
                nextDueDateError={materialSchedulesQuery.isError}
                nextDueDateErrorValue={materialSchedulesQuery.error}
                onRetryNextDueDate={() => void materialSchedulesQuery.refetch()}
                canEditNextDueDate={canManage && isTypeEnabled(selectedType)}
                returnTo={returnTo}
                catalogTypeOptions={(catalogQuery.data ?? []).map(
                  (catalogType) => ({
                    value: catalogType.id,
                    label: catalogType.code
                      ? `${catalogType.name} (${catalogType.code})`
                      : catalogType.name,
                  }),
                )}
                intervalUnitOptions={intervalUnitOptions}
                onEnabledChange={(enabled) =>
                  void updateTypeEnabled(selectedType, enabled)
                }
              />
            ) : null}
          </TabsContent>
        ) : null}
      </Tabs>
      <SafetyInspectionChecklistTemplatePicker
        open={templatePickerOpen}
        onOpenChange={setTemplatePickerOpen}
        onSelect={applyTemplate}
        inspectionTypeId={watchedCatalogTypeId ?? ''}
        inspectionTypeOptions={availableCatalogTypes
          .filter((catalogType) => !catalogType.archivedAt)
          .map((catalogType) => ({
            value: catalogType.id,
            label: catalogType.code
              ? `${catalogType.name} (${catalogType.code})`
              : catalogType.name,
          }))}
        onInspectionTypeChange={(value) => {
          if (value) selectCatalogType(value);
          else form.setValue('catalogTypeId', '', { shouldDirty: true });
        }}
        inspectionTypeLoading={catalogQuery.isPending}
      />
      <ConfirmDialog
        open={deleteTypeDialogOpen}
        onOpenChange={setDeleteTypeDialogOpen}
        title={intl.formatMessage({
          id: 'project.materials.safetyInspection.typeConfig.delete.title',
        })}
        description={intl.formatMessage({
          id: 'project.materials.safetyInspection.typeConfig.delete.description',
        })}
        confirmLabel={intl.formatMessage({ id: 'common.actions.delete' })}
        confirmVariant="destructive"
        isConfirming={saveMutation.isPending}
        onConfirm={() => void removeCurrentType()}
      />
    </div>
  );
}

function SafetyInspectionTypeConfigDetails({
  type,
  scopeKind,
  enabled,
  canToggle,
  readOnly,
  isSaving,
  materialId,
  inspectionTypeId,
  showNextDueDate,
  nextDueType,
  nextDueDateLoading,
  nextDueDateError,
  nextDueDateErrorValue,
  onRetryNextDueDate,
  canEditNextDueDate,
  returnTo,
  catalogTypeOptions,
  intervalUnitOptions,
  onEnabledChange,
}: {
  type: SafetyInspectionTypeConfigView;
  scopeKind: SafetyInspectionConfigScope;
  enabled: boolean;
  canToggle: boolean;
  readOnly: boolean;
  isSaving: boolean;
  materialId: string;
  inspectionTypeId: string;
  showNextDueDate: boolean;
  nextDueType?: MaterialSafetyInspectionType;
  nextDueDateLoading: boolean;
  nextDueDateError: boolean;
  nextDueDateErrorValue: unknown;
  onRetryNextDueDate: () => void;
  canEditNextDueDate: boolean;
  returnTo: string;
  catalogTypeOptions: Array<{ value: string; label: string }>;
  intervalUnitOptions: Array<{
    value: ConfigDraft['intervalUnit'];
    label: string;
  }>;
  onEnabledChange: (enabled: boolean) => void;
}) {
  const intl = useIntl();
  const form = useForm<ConfigDraft>({
    defaultValues: { ...getConfigDraft(type), enabled },
  });
  const selectedCatalogOption = catalogTypeOptions.find(
    (option) => option.value === type.catalogTypeId,
  ) ?? { value: type.catalogTypeId, label: type.catalogTypeId };

  useEffect(() => {
    form.reset({ ...getConfigDraft(type), enabled });
  }, [enabled, form, type]);

  return (
    <FormProvider {...form}>
      <div className="space-y-4">
        <FormField
          control={form.control}
          name="enabled"
          render={({ field }) => (
            <FormItem layout="horizontal" labelWidth="md">
              <FormLabel>
                {intl.formatMessage({
                  id: 'project.materials.safetyInspection.typeConfig.enabled',
                })}
              </FormLabel>
              <FormControl>
                {readOnly ? (
                  <Input
                    value={intl.formatMessage({
                      id: enabled
                        ? 'project.materials.safetyInspection.typeConfig.enabled'
                        : 'project.materials.safetyInspection.schedule.disabled',
                    })}
                    readOnly
                    aria-label={intl.formatMessage({
                      id: 'project.materials.safetyInspection.typeConfig.enabled',
                    })}
                  />
                ) : (
                  <Switch
                    checked={enabled}
                    onCheckedChange={(value) => {
                      field.onChange(value);
                      onEnabledChange(value);
                    }}
                    disabled={!canToggle || isSaving}
                    aria-label={intl.formatMessage({
                      id: 'project.materials.safetyInspection.typeConfig.enabled',
                    })}
                  />
                )}
              </FormControl>
            </FormItem>
          )}
        />
        {scopeKind === 'material' && showNextDueDate ? (
          <SafetyInspectionNextDueDateField
            materialId={materialId}
            inspectionTypeId={inspectionTypeId}
            type={nextDueType}
            isLoading={nextDueDateLoading}
            isError={nextDueDateError}
            error={nextDueDateErrorValue}
            onRetry={onRetryNextDueDate}
            canEdit={canEditNextDueDate}
            returnTo={returnTo}
          />
        ) : null}
        <FormField
          control={form.control}
          name="catalogTypeId"
          render={() => (
            <FormItem layout="horizontal" labelWidth="md">
              <FormLabel>
                {intl.formatMessage({
                  id: 'project.materials.safetyInspection.typeCatalog.title',
                })}
                <span className="text-destructive"> *</span>
              </FormLabel>
              <FormControl>
                <Input
                  value={selectedCatalogOption.label}
                  readOnly
                  aria-label={intl.formatMessage({
                    id: 'project.materials.safetyInspection.typeCatalog.title',
                  })}
                />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="typeName"
          render={({ field }) => (
            <FormItem layout="horizontal" labelWidth="md">
              <FormLabel>
                {intl.formatMessage({
                  id: 'project.materials.safetyInspection.typeConfig.name',
                })}
                <span className="text-destructive"> *</span>
              </FormLabel>
              <FormControl>
                <Input {...field} readOnly />
              </FormControl>
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="intervalValue"
          render={({ field }) => (
            <FormItem layout="horizontal" labelWidth="md">
              <FormLabel>
                {intl.formatMessage({
                  id: 'project.materials.safetyInspection.typeConfig.interval',
                })}
              </FormLabel>
              <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_12rem] gap-2">
                <FormControl>
                  <Input {...field} type="number" readOnly />
                </FormControl>
                <FormField
                  control={form.control}
                  name="intervalUnit"
                  render={({ field: unitField }) => (
                    <FormControl>
                      <Input
                        value={
                          intervalUnitOptions.find(
                            (option) => option.value === unitField.value,
                          )?.label ?? unitField.value
                        }
                        readOnly
                        aria-label={intl.formatMessage({
                          id: 'project.materials.safetyInspection.typeConfig.interval',
                        })}
                      />
                    </FormControl>
                  )}
                />
              </div>
            </FormItem>
          )}
        />
        <div className="space-y-2">
          <p className="text-sm text-foreground">
            <FormattedMessage
              id="project.materials.safetyInspection.checklist.count"
              values={{
                strong: (chunks) => (
                  <strong className="font-semibold">{chunks}</strong>
                ),
                groups: type.checklist?.length ?? 0,
                criteria:
                  type.checklist?.reduce(
                    (count, group) => count + group.criteria.length,
                    0,
                  ) ?? 0,
              }}
            />
          </p>
          <SafetyInspectionChecklistDisplay
            groups={type.checklist ?? []}
            showCount={false}
          />
        </div>
      </div>
    </FormProvider>
  );
}

function SafetyInspectionNextDueDateField({
  materialId,
  inspectionTypeId,
  type,
  isLoading,
  isError,
  error,
  onRetry,
  canEdit,
  returnTo,
}: {
  materialId: string;
  inspectionTypeId: string;
  type?: MaterialSafetyInspectionType;
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  onRetry: () => void;
  canEdit: boolean;
  returnTo: string;
}) {
  const intl = useIntl();
  const [isEditing, setIsEditing] = useState(false);
  const [nextDueDate, setNextDueDate] = useState(type?.dueDate ?? '');
  const updateMutation = useUpdateMaterialSafetyInspectionNextDueDateMutation();
  const savedDate = type?.dueDate ?? '';

  useEffect(() => {
    if (!isEditing) setNextDueDate(savedDate);
  }, [isEditing, savedDate]);

  const saveNextDueDate = async () => {
    if (!nextDueDate || nextDueDate === savedDate) return;
    try {
      await updateMutation.mutateAsync({
        materialId,
        inspectionTypeId,
        nextDueDate,
      });
      setIsEditing(false);
      toast.success(
        intl.formatMessage({
          id: 'project.materials.safetyInspection.toasts.nextDueUpdated',
        }),
      );
    } catch (saveError) {
      toast.error(getApiErrorMessage(saveError));
    }
  };

  const inspectionPath = type?.activeInspectionId
    ? buildPath(ROUTES.PROJECT.MATERIAL_SAFETY_INSPECTION_DETAIL, {
        id: materialId,
        inspectionId: type.activeInspectionId,
      })
    : null;

  return (
    <FormItem layout="horizontal" labelWidth="md">
      <FormLabel>
        {intl.formatMessage({
          id: 'project.materials.safetyInspection.queue.nextDue',
        })}
      </FormLabel>
      {isError ? (
        <ErrorState
          title={intl.formatMessage({
            id: 'project.materials.safetyInspection.schedule.loadTitle',
          })}
          description={getApiErrorMessage(error)}
          onRetry={onRetry}
        />
      ) : (
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          {isEditing ? (
            <DatePickerInput
              value={nextDueDate}
              onChange={(value) =>
                setNextDueDate(typeof value === 'string' ? value : '')
              }
              calendarLabel={intl.formatMessage({
                id: 'project.materials.safetyInspection.queue.nextDue',
              })}
              valueMode="iso-date"
              variant="md"
              disabled={updateMutation.isPending}
              className="min-w-0 flex-1"
            />
          ) : (
            <span className="min-w-0 flex-1 text-sm text-foreground">
              {isLoading
                ? intl.formatMessage({ id: 'common.state.loading' })
                : savedDate
                  ? formatDate(new Date(`${savedDate}T00:00:00`))
                  : '—'}
            </span>
          )}
          {isEditing ? (
            <>
              <Button
                type="button"
                size="sm"
                onClick={() => void saveNextDueDate()}
                loading={updateMutation.isPending}
                loadingText={intl.formatMessage({ id: 'common.state.saving' })}
                disabled={
                  !canEdit ||
                  isLoading ||
                  !nextDueDate ||
                  nextDueDate === savedDate
                }
              >
                <Save />
                {intl.formatMessage({ id: 'common.actions.save' })}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsEditing(false)}
                disabled={updateMutation.isPending}
              >
                <X />
                {intl.formatMessage({ id: 'common.actions.cancel' })}
              </Button>
            </>
          ) : canEdit ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setNextDueDate(savedDate);
                setIsEditing(true);
              }}
              disabled={isLoading}
            >
              <Pencil />
              {intl.formatMessage({ id: 'common.actions.edit' })}
            </Button>
          ) : null}
          {inspectionPath ? (
            <Button type="button" variant="ghost" size="sm" asChild>
              <Link to={inspectionPath} state={{ returnTo }}>
                <Eye />
                {intl.formatMessage({
                  id: 'project.materials.safetyInspection.actions.view',
                })}
              </Link>
            </Button>
          ) : null}
        </div>
      )}
    </FormItem>
  );
}
