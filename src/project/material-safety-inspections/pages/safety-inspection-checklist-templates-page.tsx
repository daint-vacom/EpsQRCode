import { useMemo, useState } from 'react';
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import { Plus } from 'lucide-react';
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
import { PageHeader } from '@/components/ui/page-header';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Textarea } from '@/components/ui/textarea';
import { SafetyInspectionChecklistEditor } from '../components/safety-inspection-checklist-editor';
import { SafetyInspectionChecklistTemplateDialog } from '../components/safety-inspection-checklist-template-dialog.generated';
import {
  useDeleteSafetyInspectionChecklistTemplateMutation,
  useSafetyInspectionChecklistTemplatesQuery,
  useSaveSafetyInspectionChecklistTemplateMutation,
} from '../hooks/use-safety-inspection-checklist-templates';
import {
  SAFETY_INSPECTION_CHECKLIST_TEMPLATE_MANAGE_PERMISSIONS,
  SAFETY_INSPECTION_CHECKLIST_TEMPLATE_VIEW_PERMISSIONS,
  safetyInspectionChecklistTemplateFormSchema,
  type SafetyInspectionChecklistTemplate,
  type SafetyInspectionChecklistTemplateRow,
} from '../model/safety-inspection-checklist-template';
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
  const saveMutation = useSaveSafetyInspectionChecklistTemplateMutation();
  const deleteMutation = useDeleteSafetyInspectionChecklistTemplateMutation();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] =
    useState<SafetyInspectionChecklistTemplate | null>(null);
  const [deleting, setDeleting] =
    useState<SafetyInspectionChecklistTemplate | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [checklist, setChecklist] = useState<
    SafetyInspectionChecklistTemplate['checklist']
  >([]);
  const [validationMessage, setValidationMessage] = useState('');
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  const templates = query.data ?? EMPTY_TEMPLATES;
  const rows = useMemo<SafetyInspectionChecklistTemplateRow[]>(
    () =>
      templates.map((template) => ({
        id: template.id,
        name: template.name,
        description: template.description,
        updatedAt: template.updatedAt,
        groupCount: template.checklist.length,
        criterionCount: template.checklist.reduce(
          (count, group) => count + group.criteria.length,
          0,
        ),
      })),
    [templates],
  );
  const openCreate = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setChecklist([]);
    setValidationMessage('');
    setDialogOpen(true);
  };
  const openEdit = (row: SafetyInspectionChecklistTemplateRow) => {
    const template = templates.find((item) => item.id === row.id);
    if (!template || !canManage) return;
    setEditing(template);
    setName(template.name);
    setDescription(template.description ?? '');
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
    const result = safetyInspectionChecklistTemplateFormSchema.safeParse({
      name,
      description,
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
          id: 'project.materials.safetyChecklistTemplates.toasts.saved',
        }),
      );
      setDialogOpen(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  };
  const requestClose = () => {
    if (saveMutation.isPending) return;
    if (editing || name || description || checklist.length) {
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
          id: 'project.materials.safetyChecklistTemplates.toasts.deleted',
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
          id: 'project.materials.safetyChecklistTemplates.page.title',
        })}
        icon={PROJECT_FEATURE_ICONS.safetyChecklistTemplates}
        actions={
          canManage ? (
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={openCreate}
            >
              <Plus />
              {intl.formatMessage({
                id: 'project.materials.safetyChecklistTemplates.actions.create',
              })}
            </Button>
          ) : null
        }
      />
      <DataGrid
        table={table}
        recordCount={rows.length}
        isLoading={isPermissionsPending || (canView && query.isPending)}
        isFetching={query.isFetching}
      >
        <Card className="min-h-[28rem] min-w-0 flex-1 overflow-hidden">
          <DataGridHeader
            variant="stats"
            recordCountLabel={intl.formatMessage({
              id: 'project.materials.safetyChecklistTemplates.count',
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
              onClick={() => void save()}
            >
              {intl.formatMessage({ id: 'common.actions.save' })}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center">
            <Label htmlFor="safety-checklist-template-name">
              {intl.formatMessage({
                id: 'project.materials.safetyChecklistTemplates.fields.name',
              })}
              <span className="text-destructive"> *</span>
            </Label>
            <Input
              id="safety-checklist-template-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={Boolean(validationMessage && !name.trim())}
            />
          </div>
          <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-start">
            <Label htmlFor="safety-checklist-template-description">
              {intl.formatMessage({
                id: 'project.materials.safetyChecklistTemplates.fields.description',
              })}
            </Label>
            <Textarea
              id="safety-checklist-template-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <h3 className="text-sm font-medium">
              {intl.formatMessage({
                id: 'project.materials.safetyChecklistTemplates.fields.contents',
              })}
            </h3>
            <SafetyInspectionChecklistEditor
              groups={checklist}
              onChange={setChecklist}
              allowTemplateSelection={false}
            />
          </div>
          {validationMessage ? (
            <p role="alert" className="text-sm text-destructive">
              {validationMessage}
            </p>
          ) : null}
        </div>
      </SafetyInspectionChecklistTemplateDialog>
      <ConfirmDialog
        open={discardConfirmOpen}
        onOpenChange={setDiscardConfirmOpen}
        title={intl.formatMessage({
          id: 'project.materials.safetyChecklistTemplates.discard.title',
        })}
        description={intl.formatMessage({
          id: 'project.materials.safetyChecklistTemplates.discard.description',
        })}
        confirmLabel={intl.formatMessage({
          id: 'project.materials.safetyChecklistTemplates.discard.confirm',
        })}
        confirmVariant="destructive"
        onConfirm={discardChanges}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={intl.formatMessage({
          id: 'project.materials.safetyChecklistTemplates.delete.title',
        })}
        description={intl.formatMessage(
          {
            id: 'project.materials.safetyChecklistTemplates.delete.description',
          },
          { name: deleting?.name ?? '' },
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
