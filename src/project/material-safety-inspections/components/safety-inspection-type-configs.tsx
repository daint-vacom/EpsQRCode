import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ClipboardCheck, Plus } from 'lucide-react';
import { FormProvider, useForm, useWatch } from 'react-hook-form';
import { useIntl } from 'react-intl';
import { formatDate } from '@/lib/date';
import { getApiErrorMessage } from '@/lib/errors';
import { Alert, AlertDescription, AlertIcon } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { DatePickerInput } from '@/components/ui/inputs/date-picker-input';
import { PageLoading } from '@/components/ui/loading';
import { OptionSelect } from '@/components/ui/option-select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  useSafetyInspectionSchedulePreviewQuery,
  useSafetyInspectionTypeConfigsQuery,
  useSaveSafetyInspectionTypeConfigMutation,
} from '../hooks/use-safety-inspection-type-configs';
import type {
  SafetyInspectionConfigScope,
  SafetyInspectionTypeConfigView,
  SaveSafetyInspectionTypeConfigInput,
} from '../model/safety-inspection-type-config';
import { SafetyInspectionChecklistDisplay } from './safety-inspection-checklist-display';
import { SafetyInspectionChecklistEditor } from './safety-inspection-checklist-editor';
import {
  formatSafetyInspectionInterval,
  formatSafetyInspectionSource,
} from './safety-inspection-schedule-cells';

interface ConfigDraft {
  isOverridden: boolean;
  name: string;
  inheritName: boolean;
  checklist: SafetyInspectionTypeConfigView['checklist'];
  checklistMode: 'replace' | 'append';
  inheritChecklist: boolean;
  intervalValue: string;
  intervalUnit: 'day' | 'month' | 'quarter';
  inheritInterval: boolean;
  enabled: boolean;
  inheritEnabled: boolean;
  startsOn: string;
  inheritStartsOn: boolean;
}

interface StagedConfigDraft {
  values: ConfigDraft;
  input: SaveSafetyInspectionTypeConfigInput;
}

const EMPTY_CHECKLIST: NonNullable<ConfigDraft['checklist']> = [];
const ADD_INSPECTION_TYPE_TAB = '__add_safety_inspection_type__';
const INSPECTION_TYPE_TAB_CLASS_NAME =
  'border border-border bg-background text-foreground hover:bg-muted/50 data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:hover:bg-primary [&[data-state=active]_svg]:text-primary-foreground';

function getConfigDraft(type: SafetyInspectionTypeConfigView): ConfigDraft {
  const direct = type.directConfig;
  const isOverridden =
    direct?.isOverridden ??
    (direct
      ? direct.nameOverride != null ||
        direct.checklist != null ||
        direct.intervalValue != null ||
        direct.intervalUnit != null ||
        direct.enabled != null
      : !type.hasParent);
  return {
    isOverridden,
    name: direct?.nameOverride ?? type.typeName,
    inheritName: direct?.nameOverride == null && type.hasParent,
    checklist: direct?.checklist ?? type.checklist ?? EMPTY_CHECKLIST,
    checklistMode: direct?.checklistMode ?? 'replace',
    inheritChecklist: direct?.checklist == null && type.hasParent,
    intervalValue: String(direct?.intervalValue ?? type.intervalValue ?? 1),
    intervalUnit: direct?.intervalUnit ?? type.intervalUnit ?? 'month',
    inheritInterval: direct?.intervalValue == null && type.hasParent,
    enabled: direct?.enabled ?? type.enabled,
    inheritEnabled: direct?.enabled == null && type.hasParent,
    startsOn: direct?.startsOn ?? type.startsOn ?? '',
    inheritStartsOn: false,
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

export interface SafetyInspectionTypeConfigsProps {
  scopeKind: SafetyInspectionConfigScope;
  scopeId: string;
  canManage?: boolean;
  readOnly?: boolean;
  deferSave?: boolean;
  scopeExists?: boolean;
  inheritedScopeKind?: SafetyInspectionConfigScope;
  inheritedScopeId?: string | null;
  onDraftsChange?: (drafts: SaveSafetyInspectionTypeConfigInput[]) => void;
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
  onDraftsChange,
}: SafetyInspectionTypeConfigsProps) {
  const intl = useIntl();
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
  const types = scopeExists
    ? (query.data ?? [])
    : (inheritedQuery.data ?? []).map((type) => ({
        ...type,
        hasParent: true,
        directConfig: null,
        sourceKind: inheritedScopeKind ?? type.sourceKind,
        sourceId: inheritedScopeId ?? type.sourceId,
      }));
  const saveMutation = useSaveSafetyInspectionTypeConfigMutation();
  const [selectedTypeId, setSelectedTypeId] = useState<string | null>(null);
  const [editingType, setEditingType] =
    useState<SafetyInspectionTypeConfigView | null>(null);
  const [newTypeId, setNewTypeId] = useState<string | null>(null);
  const [recalculate, setRecalculate] = useState(false);
  const initializedTypeId = useRef<string | null>(null);
  const baselineDrafts = useRef(new Map<string, ConfigDraft>());
  const stagedDrafts = useRef(new Map<string, StagedConfigDraft>());
  const form = useForm<ConfigDraft>({
    defaultValues: {
      name: '',
      isOverridden: true,
      inheritName: false,
      checklist: EMPTY_CHECKLIST,
      checklistMode: 'replace',
      inheritChecklist: false,
      intervalValue: '1',
      intervalUnit: 'month',
      inheritInterval: false,
      enabled: true,
      inheritEnabled: false,
      startsOn: '',
      inheritStartsOn: false,
    },
  });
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
  const watchedIntervalValue = useWatch({
    control: form.control,
    name: 'intervalValue',
  });
  const watchedIntervalUnit = useWatch({
    control: form.control,
    name: 'intervalUnit',
  });
  const watchedEnabled = useWatch({ control: form.control, name: 'enabled' });
  const watchedIsOverridden = useWatch({
    control: form.control,
    name: 'isOverridden',
  });
  const canRecalculate = Boolean(
    editingType?.enabled && watchedIsOverridden && watchedEnabled,
  );
  const shouldRecalculate = recalculate && canRecalculate;
  const selectedType =
    types.find((type) => type.typeId === selectedTypeId) ??
    (!selectedTypeId ? types[0] : undefined) ??
    null;
  const activeTabId = selectedTypeId ?? selectedType?.typeId ?? newTypeId;
  const watchedName = useWatch({ control: form.control, name: 'name' });
  const watchedDraft = useWatch({ control: form.control });
  const watchedDraftSnapshot = JSON.stringify(watchedDraft);
  const previewIntervalValue = Number(watchedIntervalValue);
  const previewQuery = useSafetyInspectionSchedulePreviewQuery(
    scopeKind,
    scopeId,
    editingType?.typeId ?? null,
    Number.isInteger(previewIntervalValue) && previewIntervalValue > 0
      ? previewIntervalValue
      : null,
    watchedIntervalUnit,
    shouldRecalculate,
  );

  const buildSaveInput = useCallback(
    (
      typeId: string,
      draft: ConfigDraft,
    ): SaveSafetyInspectionTypeConfigInput => {
      const intervalValue = !draft.isOverridden
        ? null
        : Number(draft.intervalValue);
      return {
        scopeKind,
        scopeId,
        typeId,
        name: draft.isOverridden ? draft.name.trim() || null : null,
        checklist: draft.isOverridden ? draft.checklist : null,
        checklistMode: 'replace',
        intervalValue:
          intervalValue != null && Number.isInteger(intervalValue)
            ? intervalValue
            : null,
        intervalUnit: draft.isOverridden ? draft.intervalUnit : null,
        enabled: draft.isOverridden ? draft.enabled : null,
        startsOn: scopeKind === 'material' ? draft.startsOn || null : null,
        isOverridden: draft.isOverridden,
        recalculate: shouldRecalculate,
        expectedPreviewToken: shouldRecalculate
          ? (previewQuery.data?.token ?? null)
          : null,
      };
    },
    [previewQuery.data?.token, scopeId, scopeKind, shouldRecalculate],
  );

  const stageCurrentDraft = useCallback(() => {
    if (!deferSave || !onDraftsChange) return;
    const typeId = newTypeId ?? editingType?.typeId;
    if (!typeId) return;

    const values = cloneConfigDraft(form.getValues());
    const baseline = baselineDrafts.current.get(typeId);
    const isDirty =
      Boolean(newTypeId) ||
      !baseline ||
      JSON.stringify(values) !== JSON.stringify(baseline) ||
      recalculate;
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
    recalculate,
  ]);

  useEffect(() => {
    stageCurrentDraft();
  }, [stageCurrentDraft, watchedDraftSnapshot]);

  const openNew = () => {
    setRecalculate(false);
    const typeId = crypto.randomUUID();
    setEditingType(null);
    setNewTypeId(typeId);
    setSelectedTypeId(typeId);
    baselineDrafts.current.delete(typeId);
    initializedTypeId.current = typeId;
    saveMutation.reset();
    form.reset({
      name: '',
      isOverridden: true,
      inheritName: false,
      checklist: [],
      checklistMode: 'replace',
      inheritChecklist: false,
      intervalValue: '1',
      intervalUnit: 'month',
      inheritInterval: false,
      enabled: true,
      inheritEnabled: false,
      startsOn: new Date().toISOString().slice(0, 10),
      inheritStartsOn: false,
    });
  };

  const openEdit = (type: SafetyInspectionTypeConfigView) => {
    setRecalculate(false);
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
  }, [canManage, form, newTypeId, readOnly, selectedType]);

  const cancelEditing = () => {
    if (saveMutation.isPending) return;
    setRecalculate(false);
    saveMutation.reset();
    if (newTypeId) {
      setNewTypeId(null);
      initializedTypeId.current = null;
      const fallbackType = types.find((type) => type.typeId !== newTypeId);
      stagedDrafts.current.delete(newTypeId);
      onDraftsChange?.(
        [...stagedDrafts.current.values()].map((staged) => staged.input),
      );
      if (fallbackType) {
        openEdit(fallbackType);
      } else {
        setSelectedTypeId(null);
        setEditingType(null);
        form.reset();
      }
      return;
    }
    if (selectedType) openEdit(selectedType);
  };

  const save = async () => {
    const draft = form.getValues();
    const typeId = newTypeId ?? editingType?.typeId;
    if (!typeId) return;
    const name = draft.isOverridden
      ? draft.name.trim()
      : (editingType?.typeName ?? '');
    if (!name && !editingType) {
      form.setError('name', {
        type: 'required',
        message: intl.formatMessage({
          id: 'project.materials.safetyInspection.typeConfig.validation.name',
        }),
      });
      return;
    }
    const intervalValue = !draft.isOverridden
      ? null
      : Number(draft.intervalValue);
    if (
      draft.isOverridden &&
      (!Number.isInteger(intervalValue) || (intervalValue ?? 0) < 1)
    ) {
      form.setError('intervalValue', {
        type: 'validate',
        message: intl.formatMessage({
          id: 'project.materials.safetyInspection.typeConfig.validation.interval',
        }),
      });
      return;
    }
    if (
      draft.isOverridden &&
      (!draft.checklist?.length ||
        draft.checklist.some((group) => group.criteria.length === 0))
    ) {
      return;
    }
    if (shouldRecalculate && !previewQuery.data?.token) return;
    try {
      await saveMutation.mutateAsync(buildSaveInput(typeId, draft));
    } catch {
      return;
    }
    setSelectedTypeId(typeId);
    setEditingType(null);
    setNewTypeId(null);
    setRecalculate(false);
    initializedTypeId.current = null;
    stagedDrafts.current.delete(typeId);
    baselineDrafts.current.delete(typeId);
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
          if (value === ADD_INSPECTION_TYPE_TAB) {
            stageCurrentDraft();
            openNew();
            return;
          }
          const type = types.find((item) => item.typeId === value);
          if (type) {
            if (canManage && !readOnly) {
              stageCurrentDraft();
              openEdit(type);
            } else setSelectedTypeId(type.typeId);
          }
        }}
        className="min-w-0 space-y-4"
      >
        <div className="max-w-full overflow-x-auto">
          <TabsList
            aria-label={intl.formatMessage({
              id: 'project.materials.safetyInspection.typeConfig.title',
            })}
            variant="button"
            shape="pill"
            size="sm"
            className="w-max bg-transparent p-0"
          >
            {types.map((type) => (
              <TabsTrigger
                key={type.typeId}
                value={type.typeId}
                disabled={Boolean(newTypeId && type.typeId !== newTypeId)}
                className={INSPECTION_TYPE_TAB_CLASS_NAME}
              >
                {type.typeId === selectedTypeId
                  ? watchedName.trim() || type.typeName
                  : type.typeName}
              </TabsTrigger>
            ))}
            {newTypeId ? (
              <TabsTrigger
                value={newTypeId}
                className={INSPECTION_TYPE_TAB_CLASS_NAME}
              >
                {watchedName.trim() ||
                  intl.formatMessage({
                    id: 'project.materials.safetyInspection.typeConfig.newDraftTab',
                  })}
              </TabsTrigger>
            ) : null}
            {canManage && !readOnly ? (
              <TabsTrigger
                value={ADD_INSPECTION_TYPE_TAB}
                disabled={Boolean(newTypeId)}
                className="border border-dashed border-primary text-primary data-[state=active]:bg-transparent data-[state=active]:text-primary"
              >
                <Plus />
                {intl.formatMessage({
                  id: 'project.materials.safetyInspection.typeConfig.add',
                })}
              </TabsTrigger>
            ) : null}
          </TabsList>
        </div>
        {!types.length && !newTypeId ? (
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
            {canManage && !readOnly ? (
              <div className="space-y-4">
                <FormProvider {...form}>
                  <div className="space-y-4">
                    {editingType?.hasParent ? (
                      <Alert variant="info" appearance="light" size="sm">
                        <AlertIcon />
                        <AlertDescription>
                          {intl.formatMessage(
                            {
                              id: watchedIsOverridden
                                ? 'project.materials.safetyInspection.typeConfig.overrideNotice'
                                : 'project.materials.safetyInspection.typeConfig.inheritedNotice',
                            },
                            {
                              source: intl.formatMessage({
                                id: `project.materials.safetyInspection.typeConfig.source.${scopeKind === 'material' ? 'model' : 'group'}`,
                              }),
                            },
                          )}
                        </AlertDescription>
                      </Alert>
                    ) : null}
                    {editingType?.hasParent ? (
                      <FormField
                        control={form.control}
                        name="isOverridden"
                        render={({ field }) => (
                          <label className="flex items-center gap-2 text-sm">
                            <Checkbox
                              checked={field.value}
                              onCheckedChange={(checked) => {
                                field.onChange(checked === true);
                                if (checked !== true) setRecalculate(false);
                              }}
                            />
                            {intl.formatMessage({
                              id: 'project.materials.safetyInspection.typeConfig.override',
                            })}
                          </label>
                        )}
                      />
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
                    <FormField
                      control={form.control}
                      name="inheritName"
                      render={() => (
                        <FormItem layout="horizontal" labelWidth="md">
                          <FormLabel>
                            {intl.formatMessage({
                              id: 'project.materials.safetyInspection.typeConfig.name',
                            })}
                          </FormLabel>
                          <div className="flex min-w-0 items-center gap-3">
                            <FormField
                              control={form.control}
                              name="name"
                              render={({ field }) => (
                                <FormControl>
                                  <Input
                                    {...field}
                                    disabled={!watchedIsOverridden}
                                    aria-label={intl.formatMessage({
                                      id: 'project.materials.safetyInspection.typeConfig.name',
                                    })}
                                  />
                                </FormControl>
                              )}
                            />
                          </div>
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="inheritInterval"
                      render={() => (
                        <FormItem layout="horizontal" labelWidth="md">
                          <FormLabel>
                            {intl.formatMessage({
                              id: 'project.materials.safetyInspection.typeConfig.interval',
                            })}
                          </FormLabel>
                          <div className="flex min-w-0 items-center gap-3">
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
                                      disabled={!watchedIsOverridden}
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
                                      disabled={!watchedIsOverridden}
                                      aria-label={intl.formatMessage({
                                        id: 'project.materials.safetyInspection.typeConfig.interval',
                                      })}
                                    />
                                  </FormControl>
                                )}
                              />
                            </div>
                          </div>
                        </FormItem>
                      )}
                    />
                    {scopeKind === 'material' ? (
                      <FormField
                        control={form.control}
                        name="inheritStartsOn"
                        render={() => (
                          <FormItem layout="horizontal" labelWidth="md">
                            <FormLabel>
                              {intl.formatMessage({
                                id: 'project.materials.safetyInspection.typeConfig.startsOn',
                              })}
                            </FormLabel>
                            <div className="flex items-center gap-3">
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
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {intl.formatMessage({
                                id: 'project.materials.safetyInspection.typeConfig.materialStartsOnHelp',
                              })}
                            </p>
                          </FormItem>
                        )}
                      />
                    ) : null}
                    {canRecalculate ? (
                      <div className="space-y-2">
                        <label className="flex items-center gap-2 text-sm">
                          <Checkbox
                            checked={recalculate}
                            onCheckedChange={(checked) =>
                              setRecalculate(checked === true)
                            }
                          />
                          {intl.formatMessage({
                            id: 'project.materials.safetyInspection.typeConfig.recalculate',
                          })}
                        </label>
                        {recalculate ? (
                          previewQuery.isPending ? (
                            <PageLoading
                              label={intl.formatMessage({
                                id: 'common.state.loading',
                              })}
                            />
                          ) : previewQuery.isError ? (
                            <ErrorState
                              title={intl.formatMessage({
                                id: 'project.materials.safetyInspection.typeConfig.previewError',
                              })}
                              description={getApiErrorMessage(
                                previewQuery.error,
                              )}
                              onRetry={() => void previewQuery.refetch()}
                            />
                          ) : previewQuery.data ? (
                            <div className="space-y-2 rounded-md border p-3">
                              <p className="text-sm">
                                {intl.formatMessage(
                                  {
                                    id: 'project.materials.safetyInspection.typeConfig.previewCount',
                                  },
                                  { count: previewQuery.data.total },
                                )}
                              </p>
                              {previewQuery.data.items.length ? (
                                <div className="max-h-48 space-y-2 overflow-y-auto">
                                  {previewQuery.data.items.map((item) => (
                                    <div
                                      key={item.materialId}
                                      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm"
                                    >
                                      <span className="min-w-0 truncate">
                                        {item.name}{' '}
                                        <span className="text-muted-foreground">
                                          ({item.code})
                                        </span>
                                      </span>
                                      <span className="shrink-0 text-muted-foreground">
                                        {item.oldDueDate ?? '—'} →{' '}
                                        {item.newDueDate}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          ) : null
                        ) : null}
                      </div>
                    ) : null}
                    <div className="w-full min-w-0 space-y-3">
                      <fieldset
                        disabled={!watchedIsOverridden}
                        className="w-full min-w-0"
                      >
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
                      </fieldset>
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
                            shouldRecalculate && !previewQuery.data?.token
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
              />
            ) : null}
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  );
}

function SafetyInspectionTypeConfigDetails({
  type,
  scopeKind,
}: {
  type: SafetyInspectionTypeConfigView;
  scopeKind: SafetyInspectionConfigScope;
}) {
  const intl = useIntl();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">
            {type.typeName}
          </h3>
          <Badge variant={type.enabled ? 'success' : 'secondary'}>
            {intl.formatMessage({
              id: type.enabled
                ? 'project.materials.safetyInspection.typeConfig.active'
                : 'project.materials.safetyInspection.typeConfig.inactive',
            })}
          </Badge>
        </div>
      </div>

      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1">
          <dt className="text-xs text-muted-foreground">
            {intl.formatMessage({
              id: 'project.materials.safetyInspection.schedule.interval',
            })}
          </dt>
          <dd className="text-sm text-foreground">
            {formatSafetyInspectionInterval(
              intl,
              type.intervalValue,
              type.intervalUnit,
            )}
          </dd>
        </div>
        <div className="space-y-1">
          <dt className="text-xs text-muted-foreground">
            {intl.formatMessage({
              id: 'project.materials.safetyInspection.schedule.source',
            })}
          </dt>
          <dd className="text-sm text-foreground">
            {formatSafetyInspectionSource(intl, type.sourceKind)}
          </dd>
        </div>
        {scopeKind === 'material' ? (
          <div className="space-y-1">
            <dt className="text-xs text-muted-foreground">
              {intl.formatMessage({
                id: 'project.materials.safetyInspection.typeConfig.startsOn',
              })}
            </dt>
            <dd className="text-sm text-foreground">
              {type.startsOn
                ? formatDate(new Date(`${type.startsOn}T00:00:00`))
                : '—'}
            </dd>
          </div>
        ) : null}
      </dl>

      <div className="space-y-2">
        <p className="text-sm text-foreground">
          {intl.formatMessage(
            {
              id: 'project.materials.safetyInspection.checklist.count',
            },
            {
              groups: type.checklist?.length ?? 0,
              criteria:
                type.checklist?.reduce(
                  (count, group) => count + group.criteria.length,
                  0,
                ) ?? 0,
            },
          )}
        </p>
        <SafetyInspectionChecklistDisplay
          groups={type.checklist ?? []}
          showCount={false}
        />
      </div>
    </div>
  );
}
