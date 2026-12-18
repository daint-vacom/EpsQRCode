import { useMemo, useState } from 'react';
import { FilterCountChips } from '@/project/shared/filter-count-chips';
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { getApiErrorMessage } from '@/lib/errors';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { Button } from '@/components/ui/button';
import { Card, CardFooter, CardTable } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridHeader } from '@/components/ui/data-grid-header';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OptionSelect } from '@/components/ui/option-select';
import { PageHeader } from '@/components/ui/page-header';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { SafetyInspectionChecklistEditor } from '../components/safety-inspection-checklist-editor';
import { SafetyInspectionChecklistTemplateDialog } from '../components/safety-inspection-checklist-template-dialog.generated';
import { SafetyInspectionTypeCatalogDialog } from '../components/safety-inspection-type-catalog-dialog.generated';
import {
  useDeleteSafetyInspectionChecklistTemplateMutation,
  useSafetyInspectionChecklistTemplatesQuery,
  useSaveSafetyInspectionChecklistTemplateMutation,
} from '../hooks/use-safety-inspection-checklist-templates';
import {
  useArchiveSafetyInspectionTypeCatalogMutation,
  useSafetyInspectionTypeCatalogQuery,
  useSaveSafetyInspectionTypeCatalogMutation,
} from '../hooks/use-safety-inspection-type-catalog';
import {
  SAFETY_INSPECTION_CHECKLIST_TEMPLATE_MANAGE_PERMISSIONS,
  SAFETY_INSPECTION_CHECKLIST_TEMPLATE_VIEW_PERMISSIONS,
  safetyInspectionChecklistTemplateFormSchema,
  type SafetyInspectionChecklistTemplate,
  type SafetyInspectionChecklistTemplateRow,
} from '../model/safety-inspection-checklist-template';
import {
  safetyInspectionTypeCatalogFormSchema,
  type SafetyInspectionTypeCatalogItem,
} from '../model/safety-inspection-type-catalog';
import {
  SAFETY_INSPECTION_CHECKLIST_TEMPLATE_ROW_COLUMN_PINNING,
  useSafetyInspectionChecklistTemplateRowColumns,
} from '../table/safety-inspection-checklist-template.columns.generated';

const EMPTY_TEMPLATES: SafetyInspectionChecklistTemplate[] = [];

export function SafetyInspectionChecklistTemplatesPage() {
  const intl = useIntl();
  const { hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const canView =
    SAFETY_INSPECTION_CHECKLIST_TEMPLATE_VIEW_PERMISSIONS.some(hasPermission);
  const canManage =
    SAFETY_INSPECTION_CHECKLIST_TEMPLATE_MANAGE_PERMISSIONS.some(hasPermission);
  const query = useSafetyInspectionChecklistTemplatesQuery(
    !isPermissionsPending && canView,
  );
  const typeCatalogQuery = useSafetyInspectionTypeCatalogQuery(
    !isPermissionsPending && canView,
  );
  const archiveTypeMutation = useArchiveSafetyInspectionTypeCatalogMutation();
  const saveTypeMutation = useSaveSafetyInspectionTypeCatalogMutation();
  const saveMutation = useSaveSafetyInspectionChecklistTemplateMutation();
  const deleteMutation = useDeleteSafetyInspectionChecklistTemplateMutation();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] =
    useState<SafetyInspectionChecklistTemplate | null>(null);
  const [deleting, setDeleting] =
    useState<SafetyInspectionChecklistTemplate | null>(null);
  const [selectedTypeFilter, setSelectedTypeFilter] = useState('');
  const [typeDialogOpen, setTypeDialogOpen] = useState(false);
  const [editingType, setEditingType] =
    useState<SafetyInspectionTypeCatalogItem | null>(null);
  const [deletingType, setDeletingType] =
    useState<SafetyInspectionTypeCatalogItem | null>(null);
  const [typeCode, setTypeCode] = useState('');
  const [typeName, setTypeName] = useState('');
  const [typeValidationMessage, setTypeValidationMessage] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [inspectionTypeId, setInspectionTypeId] = useState('');
  const [intervalValue, setIntervalValue] = useState('1');
  const [intervalUnit, setIntervalUnit] = useState<'day' | 'month' | 'quarter'>(
    'month',
  );
  const [checklist, setChecklist] = useState<
    SafetyInspectionChecklistTemplate['checklist']
  >([]);
  const [validationMessage, setValidationMessage] = useState('');
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  const templates = query.data ?? EMPTY_TEMPLATES;
  const allRows = useMemo<SafetyInspectionChecklistTemplateRow[]>(
    () =>
      templates.map((template) => ({
        id: template.id,
        name: template.name,
        inspectionTypeId: template.inspectionTypeId,
        inspectionTypeName: template.inspectionTypeName,
        inspectionTypeArchivedAt: template.inspectionTypeArchivedAt,
        intervalValue: template.intervalValue,
        intervalUnit: template.intervalUnit,
        updatedAt: template.updatedAt,
        groupCount: template.checklist.length,
        criterionCount: template.checklist.reduce(
          (count, group) => count + group.criteria.length,
          0,
        ),
      })),
    [templates],
  );
  const rows = useMemo(
    () =>
      selectedTypeFilter
        ? allRows.filter((row) => row.inspectionTypeId === selectedTypeFilter)
        : allRows,
    [allRows, selectedTypeFilter],
  );
  const types = (typeCatalogQuery.data ?? []).filter(
    (type) => !type.archivedAt,
  );
  const selectedType = types.find((type) => type.id === selectedTypeFilter);

  const openCreate = () => {
    setEditing(null);
    setTemplateName('');
    setInspectionTypeId(selectedTypeFilter);
    setIntervalValue('1');
    setIntervalUnit('month');
    setChecklist([]);
    setValidationMessage('');
    setDialogOpen(true);
  };
  const openEdit = (row: SafetyInspectionChecklistTemplateRow) => {
    const template = templates.find((item) => item.id === row.id);
    if (!template || !canManage) return;
    setEditing(template);
    setTemplateName(template.name);
    setInspectionTypeId(template.inspectionTypeId ?? '');
    setIntervalValue(String(template.intervalValue ?? 1));
    setIntervalUnit(template.intervalUnit ?? 'month');
    setChecklist(template.checklist);
    setValidationMessage('');
    setDialogOpen(true);
  };
  const columns = useSafetyInspectionChecklistTemplateRowColumns({
    onEdit: openEdit,
    onDelete: (row) => {
      const template = templates.find((item) => item.id === row.id);
      if (canManage && template) setDeleting(template);
    },
  });
  const table = useReactTable({
    data: rows,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    state: {
      columnPinning: SAFETY_INSPECTION_CHECKLIST_TEMPLATE_ROW_COLUMN_PINNING,
      columnVisibility: { actions: canManage },
    },
  });

  const save = async () => {
    if (!canManage || saveMutation.isPending) return;
    const selectedType = typeCatalogQuery.data?.find(
      (type) => type.id === inspectionTypeId,
    );
    if (!selectedType) {
      setValidationMessage(
        intl.formatMessage({
          id: 'project.materials.safetyInspectionTemplates.validation.type',
        }),
      );
      return;
    }
    const result = safetyInspectionChecklistTemplateFormSchema.safeParse({
      name: templateName,
      inspectionTypeId,
      intervalValue: Number(intervalValue),
      intervalUnit,
      checklist,
    });
    if (!result.success) {
      setValidationMessage(
        result.error.issues[0]?.message ?? 'Vui lòng kiểm tra lại thông tin.',
      );
      return;
    }
    try {
      await saveMutation.mutateAsync({
        id: editing?.id ?? null,
        ...result.data,
      });
      toast.success(
        intl.formatMessage({
          id: 'project.materials.safetyInspectionTemplates.toasts.saved',
        }),
      );
      setDialogOpen(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  };
  const openTypeCreate = () => {
    setEditingType(null);
    setTypeCode('');
    setTypeName('');
    setTypeValidationMessage('');
    setTypeDialogOpen(true);
  };
  const openTypeEdit = () => {
    if (!selectedType || selectedType.isSystem || !canManage) return;
    setEditingType(selectedType);
    setTypeCode(selectedType.code);
    setTypeName(selectedType.name);
    setTypeValidationMessage('');
    setTypeDialogOpen(true);
  };
  const saveType = async () => {
    if (!canManage || editingType?.isSystem || saveTypeMutation.isPending) {
      return;
    }
    const result = safetyInspectionTypeCatalogFormSchema.safeParse({
      code: typeCode,
      name: typeName,
    });
    if (!result.success) {
      setTypeValidationMessage(
        result.error.issues[0]?.message ?? 'Vui lòng kiểm tra lại thông tin.',
      );
      return;
    }
    try {
      const savedType = await saveTypeMutation.mutateAsync({
        id: editingType?.id ?? null,
        ...result.data,
      });
      setSelectedTypeFilter(savedType.id);
      setTypeDialogOpen(false);
      toast.success(
        intl.formatMessage({
          id: 'project.materials.safetyInspection.typeCatalog.toasts.saved',
        }),
      );
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  };
  const archiveType = async () => {
    if (
      !canManage ||
      !deletingType ||
      deletingType.isSystem ||
      archiveTypeMutation.isPending
    ) {
      return;
    }
    try {
      await archiveTypeMutation.mutateAsync(deletingType.id);
      setSelectedTypeFilter('');
      setTypeDialogOpen(false);
      setEditingType(null);
      setDeletingType(null);
      toast.success(
        intl.formatMessage({
          id: 'project.materials.safetyInspection.typeCatalog.toasts.archived',
        }),
      );
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  };
  const requestClose = () => {
    if (saveMutation.isPending) return;
    if (
      editing ||
      templateName.trim() ||
      inspectionTypeId !== selectedTypeFilter ||
      intervalValue !== '1' ||
      checklist.length
    ) {
      setDiscardConfirmOpen(true);
      return;
    }
    setDialogOpen(false);
  };
  const discardChanges = () => {
    setDiscardConfirmOpen(false);
    setDialogOpen(false);
  };
  const remove = async () => {
    if (!canManage || !deleting) return;
    try {
      await deleteMutation.mutateAsync(deleting.id);
      toast.success(
        intl.formatMessage({
          id: 'project.materials.safetyInspectionTemplates.toasts.deleted',
        }),
      );
      setDeleting(null);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-admin-page-section p-4 lg:p-5">
      <PageHeader
        title={intl.formatMessage({
          id: 'project.materials.safetyInspectionTemplates.page.title',
        })}
        icon={PROJECT_FEATURE_ICONS.safetyInspectionCatalog}
        actions={
          canManage ? (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={openTypeCreate}
              >
                <Plus />
                {intl.formatMessage({
                  id: 'project.materials.safetyInspection.typeCatalog.actions.create',
                })}
              </Button>
              {selectedType && !selectedType.isSystem ? (
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  onClick={openTypeEdit}
                >
                  <Pencil />
                  {intl.formatMessage({
                    id: 'project.materials.safetyInspection.typeCatalog.actions.editSelected',
                  })}
                </Button>
              ) : null}
              <Separator orientation="vertical" className="mx-1 h-6" />
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={openCreate}
              >
                <Plus />
                {intl.formatMessage({
                  id: 'project.materials.safetyInspectionTemplates.actions.create',
                })}
              </Button>
            </div>
          ) : null
        }
      />
      <div className="flex min-w-0 items-center gap-2">
        <FilterCountChips
          ariaLabel={intl.formatMessage({
            id: 'project.materials.safetyInspection.typeCatalog.title',
          })}
          value={selectedTypeFilter}
          onValueChange={setSelectedTypeFilter}
          disabled={
            !canView || isPermissionsPending || typeCatalogQuery.isPending
          }
          options={[
            {
              value: '',
              label: intl.formatMessage({
                id: 'project.management.filters.all',
              }),
              count: allRows.length,
            },
            ...types.map((type) => ({
              value: type.id,
              label: type.code ? `${type.name} (${type.code})` : type.name,
              count: allRows.filter((row) => row.inspectionTypeId === type.id)
                .length,
            })),
          ]}
        />
      </div>
      {typeCatalogQuery.isError ? (
        <ErrorState
          title={intl.formatMessage({
            id: 'project.materials.safetyInspection.typeCatalog.errors.load',
          })}
          description={getApiErrorMessage(typeCatalogQuery.error)}
          onRetry={() => void typeCatalogQuery.refetch()}
        />
      ) : null}
      <DataGrid
        table={table}
        recordCount={rows.length}
        isLoading={
          isPermissionsPending ||
          (canView && (query.isPending || typeCatalogQuery.isPending))
        }
        isFetching={query.isFetching || typeCatalogQuery.isFetching}
        emptyMessage={intl.formatMessage({
          id: 'project.materials.safetyInspectionTemplates.empty',
        })}
      >
        <Card className="min-h-[28rem] min-w-0 flex-1 overflow-hidden">
          <DataGridHeader
            variant="stats"
            recordCountLabel={intl.formatMessage({
              id: 'project.materials.safetyInspectionTemplates.count',
            })}
          />
          <CardTable className="min-h-0 flex-1">
            {!isPermissionsPending && !canView ? (
              <ErrorState
                title={intl.formatMessage({
                  id: 'project.materials.safetyChecklistTemplates.errors.permission',
                })}
                description={intl.formatMessage({
                  id: 'project.materials.safetyChecklistTemplates.errors.permission',
                })}
              />
            ) : query.isError ? (
              <ErrorState
                title={intl.formatMessage({
                  id: 'project.materials.safetyChecklistTemplates.errors.load',
                })}
                description={getApiErrorMessage(query.error)}
                onRetry={() => void query.refetch()}
              />
            ) : (
              <ScrollArea className="h-full">
                <DataGridTable />
                <ScrollBar orientation="horizontal" />
              </ScrollArea>
            )}
          </CardTable>
          <CardFooter className="justify-between">
            {canView && !isPermissionsPending && !query.isError ? (
              <DataGridPagination />
            ) : null}
          </CardFooter>
        </Card>
      </DataGrid>

      <SafetyInspectionChecklistTemplateDialog
        open={dialogOpen}
        onOpenChange={(open) => (open ? setDialogOpen(true) : requestClose())}
        dialogTitle={intl.formatMessage({
          id: editing
            ? 'project.materials.safetyChecklistTemplates.dialog.editTitle'
            : 'project.materials.safetyChecklistTemplates.dialog.addTitle',
        })}
        footer={
          <div className="flex w-full justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={requestClose}
              disabled={saveMutation.isPending}
            >
              {intl.formatMessage({ id: 'common.actions.cancel' })}
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={saveMutation.isPending}
              loadingText={intl.formatMessage({ id: 'common.state.saving' })}
              disabled={typeCatalogQuery.isPending || typeCatalogQuery.isError}
              onClick={() => void save()}
            >
              {intl.formatMessage({ id: 'common.actions.save' })}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {typeCatalogQuery.isError ? (
            <ErrorState
              title={intl.formatMessage({
                id: 'project.materials.safetyInspection.typeCatalog.errors.load',
              })}
              description={getApiErrorMessage(typeCatalogQuery.error)}
              onRetry={() => void typeCatalogQuery.refetch()}
            />
          ) : null}
          <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center">
            <Label htmlFor="safety-inspection-template-name">
              {intl.formatMessage({
                id: 'project.materials.safetyInspectionTemplates.fields.name',
              })}
              <span className="text-destructive"> *</span>
            </Label>
            <Input
              id="safety-inspection-template-name"
              value={templateName}
              onChange={(event) => setTemplateName(event.target.value)}
              aria-invalid={Boolean(validationMessage && !templateName.trim())}
              disabled={!canManage}
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center">
            <Label htmlFor="safety-inspection-template-type">
              {intl.formatMessage({
                id: 'project.materials.safetyInspectionTemplates.fields.type',
              })}
              <span className="text-destructive"> *</span>
            </Label>
            <OptionSelect
              options={(typeCatalogQuery.data ?? [])
                .filter(
                  (type) => !type.archivedAt || type.id === inspectionTypeId,
                )
                .map((type) => ({
                  value: type.id,
                  label: `${type.name}${type.archivedAt ? ` (${intl.formatMessage({ id: 'project.materials.safetyInspection.typeCatalog.archived' })})` : ''}`,
                }))}
              value={inspectionTypeId}
              onChange={(value) => setInspectionTypeId(value ?? '')}
              disabled={typeCatalogQuery.isPending || !canManage}
              aria-label={intl.formatMessage({
                id: 'project.materials.safetyInspectionTemplates.fields.type',
              })}
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center">
            <Label htmlFor="safety-inspection-template-interval">
              {intl.formatMessage({
                id: 'project.materials.safetyInspectionTemplates.fields.interval',
              })}
              <span className="text-destructive"> *</span>
            </Label>
            <div className="grid grid-cols-[minmax(0,1fr)_12rem] gap-2">
              <Input
                id="safety-inspection-template-interval"
                type="number"
                min={1}
                value={intervalValue}
                onChange={(event) => setIntervalValue(event.target.value)}
                aria-invalid={Boolean(
                  validationMessage && Number(intervalValue) < 1,
                )}
                disabled={!canManage}
              />
              <OptionSelect
                options={(['day', 'month', 'quarter'] as const).map((unit) => ({
                  value: unit,
                  label: intl.formatMessage({
                    id: `project.materials.safetyInspection.typeConfig.units.${unit}`,
                  }),
                }))}
                value={intervalUnit}
                onChange={(value) =>
                  setIntervalUnit(
                    (value as 'day' | 'month' | 'quarter' | null) ?? 'month',
                  )
                }
                disabled={!canManage}
                aria-label={intl.formatMessage({
                  id: 'project.materials.safetyInspectionTemplates.fields.interval',
                })}
              />
            </div>
          </div>
          <div className="space-y-2">
            <SafetyInspectionChecklistEditor
              groups={checklist}
              onChange={setChecklist}
            />
          </div>
          {validationMessage ? (
            <p role="alert" className="text-sm text-destructive">
              {validationMessage}
            </p>
          ) : null}
        </div>
      </SafetyInspectionChecklistTemplateDialog>
      <SafetyInspectionTypeCatalogDialog
        open={typeDialogOpen}
        onOpenChange={(open) => {
          if (
            !open &&
            (saveTypeMutation.isPending || archiveTypeMutation.isPending)
          ) {
            return;
          }
          setTypeDialogOpen(open);
        }}
        dialogTitle={intl.formatMessage({
          id: editingType
            ? 'project.materials.safetyInspection.typeCatalog.dialog.edit'
            : 'project.materials.safetyInspection.typeCatalog.dialog.create',
        })}
        footer={
          <div className="flex w-full items-center justify-between gap-2">
            {editingType && !editingType.isSystem ? (
              <Button
                type="button"
                variant="destructive"
                onClick={() => setDeletingType(editingType)}
                disabled={saveTypeMutation.isPending}
              >
                <Trash2 />
                {intl.formatMessage({ id: 'common.actions.delete' })}
              </Button>
            ) : null}
            <div className="ms-auto flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setTypeDialogOpen(false)}
                disabled={saveTypeMutation.isPending}
              >
                {intl.formatMessage({ id: 'common.actions.cancel' })}
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={saveTypeMutation.isPending}
                loadingText={intl.formatMessage({ id: 'common.state.saving' })}
                disabled={editingType?.isSystem}
                onClick={() => void saveType()}
              >
                {intl.formatMessage({ id: 'common.actions.save' })}
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center">
            <Label htmlFor="safety-inspection-type-code">
              {intl.formatMessage({
                id: 'project.materials.safetyInspection.typeCatalog.fields.code',
              })}
              <span className="text-destructive"> *</span>
            </Label>
            <Input
              id="safety-inspection-type-code"
              value={typeCode}
              onChange={(event) => setTypeCode(event.target.value)}
              aria-invalid={Boolean(typeValidationMessage && !typeCode.trim())}
              disabled={editingType?.isSystem}
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center">
            <Label htmlFor="safety-inspection-type-name">
              {intl.formatMessage({
                id: 'project.materials.safetyInspection.typeCatalog.fields.name',
              })}
              <span className="text-destructive"> *</span>
            </Label>
            <Input
              id="safety-inspection-type-name"
              value={typeName}
              onChange={(event) => setTypeName(event.target.value)}
              aria-invalid={Boolean(typeValidationMessage && !typeName.trim())}
              disabled={editingType?.isSystem}
            />
          </div>
          {typeValidationMessage ? (
            <p role="alert" className="text-sm text-destructive">
              {typeValidationMessage}
            </p>
          ) : null}
        </div>
      </SafetyInspectionTypeCatalogDialog>
      <ConfirmDialog
        open={deletingType !== null}
        onOpenChange={(open) => !open && setDeletingType(null)}
        title={intl.formatMessage({
          id: 'project.materials.safetyInspection.typeCatalog.delete.title',
        })}
        description={intl.formatMessage(
          {
            id: 'project.materials.safetyInspection.typeCatalog.delete.description',
          },
          { name: deletingType?.name ?? '' },
        )}
        confirmLabel={intl.formatMessage({ id: 'common.actions.delete' })}
        confirmVariant="destructive"
        isConfirming={archiveTypeMutation.isPending}
        closeOnConfirm={false}
        onConfirm={() => void archiveType()}
      />
      <ConfirmDialog
        open={discardConfirmOpen}
        onOpenChange={setDiscardConfirmOpen}
        title={intl.formatMessage({
          id: 'project.materials.safetyInspectionTemplates.discard.title',
        })}
        description={intl.formatMessage({
          id: 'project.materials.safetyInspectionTemplates.discard.description',
        })}
        confirmLabel={intl.formatMessage({
          id: 'project.materials.safetyInspectionTemplates.discard.confirm',
        })}
        confirmVariant="destructive"
        onConfirm={discardChanges}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={intl.formatMessage({
          id: 'project.materials.safetyInspectionTemplates.delete.title',
        })}
        description={intl.formatMessage(
          {
            id: 'project.materials.safetyInspectionTemplates.delete.description',
          },
          {
            name: deleting?.name ?? '',
          },
        )}
        confirmLabel={intl.formatMessage({ id: 'common.actions.delete' })}
        confirmVariant="destructive"
        isConfirming={deleteMutation.isPending}
        closeOnConfirm={false}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
