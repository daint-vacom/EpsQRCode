/**
 * Scaffolded by form-builder from `src/project/material-groups/forms/material-group.form.fixture.ts`. Run `npm run gen:form` — do NOT hand-write this file.
 * You own this file now — keep create and edit dialog state separate in the parent. Create forms
 * keep their draft when closed; edit forms reset after the selected entity is assigned on the next
 * open. Never clear the selected entity or reset the form while an edit dialog is closing. To change
 * fields, widths or layout, edit the spec and re-gen to a scratch path, then reconcile your edits.
 * Do not hand-edit this banner or the generated options consts — that's how review detects a
 * bypassed builder.
 */
import { useMemo, useState, type KeyboardEvent } from 'react';
import { CodeInputField } from '@/project/code-generation/components/code-input-field';
import type { MaterialLabelTemplate } from '@/project/material-labels/model/material-label-template';
import type { MaterialModelFormValues } from '@/project/material-models/model/material-model';
import { MaterialSpecificationsTable } from '@/project/material-models/table/material-specifications-table';
import { SafetyInspectionTypeConfigs } from '@/project/material-safety-inspections/components/safety-inspection-type-configs';
import type { SaveSafetyInspectionTypeConfigInput } from '@/project/material-safety-inspections/model/safety-inspection-type-config';
import { zodResolver } from '@hookform/resolvers/zod';
import { ClipboardCheck, Info, SlidersHorizontal } from 'lucide-react';
import { useForm } from 'react-hook-form';
import type {
  SubmitErrorHandler,
  UseFormProps,
  UseFormReturn,
} from 'react-hook-form';
import { useIntl } from 'react-intl';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  MultiSelect,
  type MultiSelectOption,
} from '@/components/ui/multi-select';
import { OptionSelect, type SelectOption } from '@/components/ui/option-select';
import { ShortcutTooltip } from '@/components/ui/shortcut-tooltip';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { MaterialGroupSelect } from '../components/material-group-select';
import {
  materialGroupFormSchema,
  ROOT_MATERIAL_GROUP_PARENT,
  type MaterialGroupFormValues,
} from '../model/material-group';
import type { MaterialGroup } from '../model/material-group';

export const materialGroupDefaultValues: MaterialGroupFormValues = {
  code: '',
  codeMode: 'auto',
  name: '',
  parentId: ROOT_MATERIAL_GROUP_PARENT,
  description: '',
  specifications: [],
  safetyInspectionChecklist: [],
  recommendedLabelTemplateIds: [],
  defaultLabelTemplateId: null,
};

// TODO(scaffold): replace with the real entity type used for edit-mode mapping.
type MaterialGroupFormSource = MaterialGroup;

export function useMaterialGroupForm(
  options?: Omit<UseFormProps<MaterialGroupFormValues>, 'resolver'>,
) {
  return useForm<MaterialGroupFormValues>({
    resolver: zodResolver(materialGroupFormSchema),
    defaultValues: materialGroupDefaultValues,
    ...options,
  });
}

export function mapMaterialGroupToFormValues(
  entity: MaterialGroupFormSource,
): MaterialGroupFormValues {
  return {
    code: entity.code,
    codeMode: 'manual',
    name: entity.name,
    parentId: entity.parentId ?? ROOT_MATERIAL_GROUP_PARENT,
    description: entity.description,
    specifications: entity.specifications.map((specification) => ({
      ...specification,
      values: [...specification.values],
      valueLabels: [...specification.valueLabels],
    })),
    safetyInspectionChecklist: (entity.safetyInspectionChecklist ?? []).map(
      (group) => ({
        ...group,
        criteria: group.criteria.map((criterion) => ({ ...criterion })),
      }),
    ),
    recommendedLabelTemplateIds: [
      ...(entity.recommendedLabelTemplateIds ?? []),
    ],
    defaultLabelTemplateId: entity.defaultLabelTemplateId ?? null,
  };
}

interface MaterialGroupFormProps {
  form: UseFormReturn<MaterialGroupFormValues>;
  onSubmit: (values: MaterialGroupFormValues) => void;
  id?: string;
  mode: 'create' | 'edit';
  codePattern: string;
  resetKey: string;
  inspectionScopeId?: string;
  onInspectionDraftsChange?: (
    drafts: SaveSafetyInspectionTypeConfigInput[],
  ) => void;
  parentIdOptions: SelectOption<MaterialGroup>[];
  labelTemplates?: readonly MaterialLabelTemplate[];
}

export function MaterialGroupForm({
  form,
  onSubmit,
  id = 'materialGroup-form',
  mode,
  codePattern,
  resetKey,
  inspectionScopeId,
  onInspectionDraftsChange,
  parentIdOptions,
  labelTemplates = [],
}: MaterialGroupFormProps) {
  const intl = useIntl();
  const codeMode = form.watch('codeMode');
  const selectedParentId = form.watch('parentId');
  const recommendedTemplateIds =
    form.watch('recommendedLabelTemplateIds') ?? [];
  const specificationCount = form.watch('specifications')?.length ?? 0;
  const [inspectionTypeCount, setInspectionTypeCount] = useState(0);
  const [activeTab, setActiveTab] = useState('general');
  const parentGroups = useMemo(
    () =>
      parentIdOptions.flatMap((option) => (option.data ? [option.data] : [])),
    [parentIdOptions],
  );
  const activeTemplates = useMemo(
    () => labelTemplates.filter((template) => template.isActive),
    [labelTemplates],
  );
  const templateOptions = useMemo<MultiSelectOption[]>(
    () =>
      activeTemplates.map((template) => ({
        value: template.id,
        label: `${template.name} (${template.widthMm}×${template.heightMm} mm)`,
        searchableText: `${template.name} ${template.description ?? ''} ${template.widthMm}x${template.heightMm}`,
      })),
    [activeTemplates],
  );
  const defaultTemplateOptions = useMemo<SelectOption[]>(
    () =>
      activeTemplates.map((template) => ({
        value: template.id,
        label: `${template.name} (${template.widthMm}×${template.heightMm} mm)`,
        searchableText: `${template.name} ${template.description ?? ''} ${template.widthMm}x${template.heightMm}`,
      })),
    [activeTemplates],
  );
  const inheritedTemplateNames = useMemo(() => {
    if (
      recommendedTemplateIds.length > 0 ||
      !selectedParentId ||
      selectedParentId === ROOT_MATERIAL_GROUP_PARENT
    ) {
      return '';
    }
    const groupsById = new Map(parentGroups.map((group) => [group.id, group]));
    const visited = new Set<string>();
    let current = groupsById.get(selectedParentId);
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      const ids = current.recommendedLabelTemplateIds ?? [];
      if (ids.length > 0) {
        const names = ids
          .map(
            (templateId) =>
              activeTemplates.find((item) => item.id === templateId)?.name,
          )
          .filter(Boolean);
        return names.join(', ');
      }
      current = current.parentId ? groupsById.get(current.parentId) : undefined;
    }
    return '';
  }, [
    activeTemplates,
    parentGroups,
    recommendedTemplateIds.length,
    selectedParentId,
  ]);
  const handleInvalidSubmit: SubmitErrorHandler<MaterialGroupFormValues> = (
    errors,
  ) => {
    setActiveTab(
      errors.safetyInspectionChecklist
        ? 'inspection'
        : errors.specifications
          ? 'technical'
          : 'general',
    );
  };

  return (
    <Form {...form}>
      <form
        id={id}
        onSubmit={form.handleSubmit(onSubmit, handleInvalidSubmit)}
        className="h-full min-h-0"
      >
        <Tabs
          value={activeTab}
          onValueChange={setActiveTab}
          className="flex h-full min-h-0 min-w-0 flex-col"
        >
          <TabsList variant="line" size="md" className="w-full shrink-0 px-6">
            <TabsTrigger value="general">
              <Info className="size-4" aria-hidden="true" />
              {intl.formatMessage({ id: 'materialGroups.tabs.general' })}
            </TabsTrigger>
            <TabsTrigger value="technical" count={specificationCount}>
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              {intl.formatMessage({ id: 'materialGroups.tabs.technical' })}
            </TabsTrigger>
            <TabsTrigger value="inspection" count={inspectionTypeCount}>
              <ClipboardCheck className="size-4" aria-hidden="true" />
              {intl.formatMessage({ id: 'materialGroups.tabs.inspection' })}
            </TabsTrigger>
          </TabsList>
          <TabsContent
            value="general"
            className="mt-0 min-h-0 flex-1 overflow-y-auto px-6 py-5"
          >
            <div className="grid grid-cols-1 gap-x-4 gap-y-5 md:grid-cols-12">
              <FormField
                control={form.control}
                name="code"
                render={({ field }) => (
                  <FormItem
                    className="md:col-span-12"
                    layout="horizontal"
                    labelWidth="md"
                    alignment="first-control"
                  >
                    <FormLabel>
                      {intl.formatMessage({ id: 'materialGroups.fields.code' })}
                      {codeMode === 'manual' && (
                        <span className="text-destructive"> *</span>
                      )}
                    </FormLabel>
                    <FormControl>
                      <CodeInputField
                        variant="md"
                        {...field}
                        mode={mode}
                        codeMode={codeMode}
                        pattern={codePattern}
                        resetKey={resetKey}
                        showCodeModeSelector={mode === 'create'}
                        onCodeModeChange={(nextCodeMode) => {
                          form.setValue('codeMode', nextCodeMode, {
                            shouldDirty: true,
                          });
                          form.setValue('code', '');
                          form.clearErrors('code');
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="parentId"
                render={({ field }) => (
                  <FormItem
                    className="md:col-span-12"
                    layout="horizontal"
                    labelWidth="md"
                  >
                    <FormLabel>
                      {intl.formatMessage({
                        id: 'materialGroups.fields.parent',
                      })}
                    </FormLabel>
                    <FormControl>
                      <MaterialGroupSelect
                        sourceMode="options"
                        groups={parentGroups}
                        includeRootOption
                        value={field.value}
                        onChange={field.onChange}
                        searchable={false}
                        canDeselect={false}
                        placeholder={intl.formatMessage({
                          id: 'materialGroups.fields.root',
                        })}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem
                    className="md:col-span-12"
                    layout="horizontal"
                    labelWidth="md"
                  >
                    <FormLabel>
                      {intl.formatMessage({ id: 'materialGroups.fields.name' })}
                      <span className="text-destructive"> *</span>
                    </FormLabel>
                    <FormControl>
                      <Input variant="md" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem
                    className="md:col-span-12"
                    layout="horizontal"
                    labelWidth="md"
                    alignment="start"
                  >
                    <FormLabel>
                      {intl.formatMessage({
                        id: 'materialGroups.fields.description',
                      })}
                    </FormLabel>
                    <FormControl>
                      <Textarea rows={3} {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="recommendedLabelTemplateIds"
                render={({ field }) => (
                  <FormItem
                    className="md:col-span-12"
                    layout="horizontal"
                    labelWidth="md"
                    alignment="start"
                  >
                    <FormLabel>
                      {intl.formatMessage({
                        id: 'materialGroups.fields.recommendedLabelTemplates',
                      })}
                    </FormLabel>
                    <FormControl>
                      <div className="min-w-0 space-y-1.5">
                        <MultiSelect
                          ariaLabel={intl.formatMessage({
                            id: 'materialGroups.fields.recommendedLabelTemplates',
                          })}
                          value={field.value ?? []}
                          options={templateOptions}
                          placeholder={intl.formatMessage({
                            id: 'materialGroups.fields.recommendedLabelTemplatesPlaceholder',
                          })}
                          emptyMessage={intl.formatMessage({
                            id: 'materialGroups.fields.recommendedLabelTemplatesEmpty',
                          })}
                          showSelectedOptionWrapper
                          selectedOptionsLayout="fit"
                          size="md"
                          onChange={(nextIds) => {
                            field.onChange(nextIds);
                            const currentDefault = form.getValues(
                              'defaultLabelTemplateId',
                            );
                            if (
                              currentDefault &&
                              !nextIds.includes(currentDefault)
                            ) {
                              form.setValue('defaultLabelTemplateId', null, {
                                shouldDirty: true,
                              });
                            }
                          }}
                        />
                        {inheritedTemplateNames ? (
                          <p className="text-xs text-muted-foreground">
                            {intl.formatMessage(
                              {
                                id: 'materialGroups.fields.inheritedLabelTemplatesHint',
                              },
                              { templates: inheritedTemplateNames },
                            )}
                          </p>
                        ) : null}
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="defaultLabelTemplateId"
                render={({ field }) => (
                  <FormItem
                    className="md:col-span-12"
                    layout="horizontal"
                    labelWidth="md"
                  >
                    <FormLabel>
                      {intl.formatMessage({
                        id: 'materialGroups.fields.defaultLabelTemplate',
                      })}
                    </FormLabel>
                    <FormControl>
                      <OptionSelect
                        variant="md"
                        value={field.value ?? ''}
                        options={defaultTemplateOptions}
                        placeholder={intl.formatMessage({
                          id: 'materialGroups.fields.defaultLabelTemplatePlaceholder',
                        })}
                        emptyMessage={intl.formatMessage({
                          id: 'materialGroups.fields.recommendedLabelTemplatesEmpty',
                        })}
                        canDeselect
                        onChange={(nextValue) => {
                          const nextId = nextValue || null;
                          field.onChange(nextId);
                          if (nextId) {
                            const currentRecommended =
                              form.getValues('recommendedLabelTemplateIds') ??
                              [];
                            if (!currentRecommended.includes(nextId)) {
                              form.setValue(
                                'recommendedLabelTemplateIds',
                                [...currentRecommended, nextId],
                                { shouldDirty: true },
                              );
                            }
                          }
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
          </TabsContent>
          <TabsContent
            value="technical"
            className="mt-0 min-h-0 flex-1 overflow-hidden px-6 pb-5 pt-4"
          >
            <Card className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              <MaterialSpecificationsTable
                mode="model"
                form={form as unknown as UseFormReturn<MaterialModelFormValues>}
                allowClipboard={false}
              />
            </Card>
          </TabsContent>
          <TabsContent
            value="inspection"
            forceMount
            className="data-[state=inactive]:hidden mt-0 min-h-0 flex-1 overflow-y-auto px-6 pb-5 pt-4"
          >
            {inspectionScopeId ? (
              <SafetyInspectionTypeConfigs
                scopeKind="group"
                scopeId={inspectionScopeId}
                scopeExists={mode === 'edit'}
                deferSave
                onDraftsChange={onInspectionDraftsChange}
                onAppliedCountChange={setInspectionTypeCount}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                {intl.formatMessage({
                  id: 'project.materials.safetyInspection.config.saveEntityFirst',
                })}
              </p>
            )}
          </TabsContent>
        </Tabs>
      </form>
    </Form>
  );
}

interface MaterialGroupFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  form: UseFormReturn<MaterialGroupFormValues>;
  onSubmit: (values: MaterialGroupFormValues) => void;
  isSaving?: boolean;
  title?: string;
  codePattern: string;
  resetKey: string;
  inspectionScopeId?: string;
  onInspectionDraftsChange?: (
    drafts: SaveSafetyInspectionTypeConfigInput[],
  ) => void;
  parentIdOptions: SelectOption<MaterialGroup>[];
  labelTemplates?: readonly MaterialLabelTemplate[];
}

export function MaterialGroupFormDialog({
  open,
  onOpenChange,
  mode,
  form,
  onSubmit,
  isSaving = false,
  title,
  codePattern,
  resetKey,
  inspectionScopeId,
  onInspectionDraftsChange,
  parentIdOptions,
  labelTemplates = [],
}: MaterialGroupFormDialogProps) {
  const intl = useIntl();
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const handleDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (isSaving || !(event.ctrlKey || event.metaKey)) return;

    const key = event.key.toLowerCase();
    if (key !== 's' && key !== 'enter') return;

    event.preventDefault();
    void form.handleSubmit(onSubmit)();
  };
  const requestClose = (nextOpen: boolean) => {
    if (nextOpen) {
      onOpenChange(true);
      return;
    }

    if (mode === 'edit') {
      setConfirmCloseOpen(true);
      return;
    }

    onOpenChange(false);
  };

  const confirmClose = () => {
    setConfirmCloseOpen(false);
    onOpenChange(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={requestClose}>
        <DialogContent
          className="flex h-[min(90dvh,760px)] max-w-5xl flex-col gap-0 overflow-hidden p-0"
          onOpenAutoFocus={(event) => {
            if (mode !== 'edit') return;

            event.preventDefault();
            form.setFocus('name');
          }}
          onKeyDown={handleDialogKeyDown}
        >
          <DialogHeader className="shrink-0 space-y-1.5 px-6 py-5 text-start">
            <DialogTitle>
              {title ??
                intl.formatMessage({
                  id: 'materialGroups.dialogs.createTitle',
                })}
            </DialogTitle>
          </DialogHeader>

          <DialogBody className="min-h-0 flex-1 overflow-hidden p-0">
            <MaterialGroupForm
              form={form}
              onSubmit={onSubmit}
              id="materialGroup-form"
              mode={mode}
              codePattern={codePattern}
              resetKey={resetKey}
              inspectionScopeId={inspectionScopeId}
              onInspectionDraftsChange={onInspectionDraftsChange}
              parentIdOptions={parentIdOptions}
              labelTemplates={labelTemplates}
            />
          </DialogBody>

          <DialogFooter className="shrink-0 px-6 py-4">
            <ShortcutTooltip
              label={intl.formatMessage({ id: 'common.actions.cancel' })}
              shortcut="Esc"
            >
              <Button
                type="button"
                variant="outline"
                onClick={() => requestClose(false)}
                disabled={isSaving}
              >
                {intl.formatMessage({ id: 'common.actions.cancel' })}
              </Button>
            </ShortcutTooltip>
            <ShortcutTooltip
              label={intl.formatMessage({ id: 'common.actions.save' })}
              shortcut="Ctrl/Cmd + S"
            >
              <Button
                type="submit"
                variant="primary"
                form="materialGroup-form"
                loading={isSaving}
                loadingText={intl.formatMessage({ id: 'common.state.saving' })}
              >
                {intl.formatMessage({ id: 'common.actions.save' })}
              </Button>
            </ShortcutTooltip>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmCloseOpen}
        onOpenChange={setConfirmCloseOpen}
        title={intl.formatMessage({
          id: 'common.dialogs.closeWithUnsavedTitle',
        })}
        description={intl.formatMessage({
          id: 'common.dialogs.closeWithUnsavedDescription',
        })}
        confirmLabel={intl.formatMessage({ id: 'common.actions.close' })}
        confirmVariant="destructive"
        onConfirm={confirmClose}
      />
    </>
  );
}
