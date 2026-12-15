/**
 * Scaffolded by editor-table-builder from `src/project/handover/table/handover-item.editor-table.fixture.ts`. Run `npm run gen:editor-table` — do NOT hand-write this file.
 * You own this file now — fill computed cell stubs and wire it into the page/card layout. To change
 * columns or viewport behavior, edit the spec and re-gen to a scratch path, then reconcile your edits.
 */
import type { ReactNode } from 'react';
import { Fragment, useEffect, useState } from 'react';
import { MaterialSelectionDialog } from '@/project/materials/components/material-selection-dialog';
import type {
  Material,
  MaterialListFilters,
} from '@/project/materials/model/material';
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import type { PaginationState } from '@tanstack/react-table';
import {
  ChevronDown,
  ChevronRight,
  Eye,
  ListPlus,
  Pencil,
  Trash2,
} from 'lucide-react';
import { Controller, useFieldArray } from 'react-hook-form';
import type { UseFormReturn } from 'react-hook-form';
import { useIntl } from 'react-intl';
import { Button } from '@/components/ui/button';
import { DataGridProvider } from '@/components/ui/data-grid';
import { DataGridActionButton } from '@/components/ui/data-grid-columns';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { OptionSelect } from '@/components/ui/option-select';
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { MaterialIdentity } from '@/components/material-identity';
import type { HandoverSenderMaterialPreview } from '../components/handover-sender-material-drawer';
import type { HandoverItem, HandoverItemInput } from '../model/handover';
import type { HandoverFormValues } from '../model/handover-form-schema';

interface HandoverItemsEditorTableProps {
  form: UseFormReturn<HandoverFormValues>;
  materials: Material[];
  materialFilters: Omit<MaterialListFilters, 'search' | 'page' | 'pageSize'>;
  initialMaterialSearch: string;
  allowReservedByHandoverId?: string;
  fillHeight?: boolean;
  toolbarContent?: ReactNode;
  readOnly?: boolean;
  readOnlyItems?: HandoverItem[];
  groupByModel?: boolean;
  preferSnapshot?: boolean;
  onViewMaterial?: (materialId: string) => void;
  onViewMaterialGroup?: (items: HandoverSenderMaterialPreview[]) => void;
  onEditMaterial?: (materialId: string) => void;
}

export function HandoverItemsEditorTable({
  form,
  materials,
  materialFilters,
  initialMaterialSearch,
  allowReservedByHandoverId,
  fillHeight = false,
  toolbarContent,
  readOnly = false,
  readOnlyItems = [],
  groupByModel = false,
  preferSnapshot = false,
  onViewMaterial,
  onViewMaterialGroup,
  onEditMaterial,
}: HandoverItemsEditorTableProps) {
  const intl = useIntl();
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'items',
    keyName: 'fieldId',
  });
  const watchedRows = form.watch('items') ?? [];
  const [dialogMaterials, setDialogMaterials] = useState<Material[]>([]);
  const [isMaterialDialogOpen, setIsMaterialDialogOpen] = useState(false);
  const [expandedModels, setExpandedModels] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  });
  const materialById = new Map(
    [...materials, ...dialogMaterials].map((material) => [
      material.id,
      material,
    ]),
  );
  const snapshotById = new Map(
    readOnlyItems.map((item) => [item.materialId, item]),
  );
  const groups = new Map<
    string,
    { key: string; modelCode: string; indices: number[] }
  >();
  fields.forEach((field, index) => {
    const materialId = watchedRows[index]?.materialId ?? field.materialId;
    const materialModelCode = materialById.get(materialId)?.modelSnapshot.code;
    const snapshotModelCode = snapshotById.get(materialId)?.modelCode;
    const modelCode =
      (preferSnapshot
        ? snapshotModelCode || materialModelCode
        : materialModelCode || snapshotModelCode) || '';
    const key =
      groupByModel && modelCode
        ? `model:${modelCode}`
        : `item:${field.fieldId}`;
    const group = groups.get(key);
    if (group) group.indices.push(index);
    else groups.set(key, { key, modelCode, indices: [index] });
  });
  const tableRows = [...groups.values()];
  const paginationTable = useReactTable({
    data: tableRows,
    columns: [],
    autoResetPageIndex: false,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    state: { pagination },
    onPaginationChange: setPagination,
  });
  const pageStartIndex = pagination.pageIndex * pagination.pageSize;
  const visibleGroups = tableRows.slice(
    pageStartIndex,
    pageStartIndex + pagination.pageSize,
  );

  useEffect(() => {
    setPagination((current) => {
      const lastPageIndex = Math.max(
        0,
        Math.ceil(tableRows.length / current.pageSize) - 1,
      );
      return current.pageIndex > lastPageIndex
        ? { ...current, pageIndex: lastPageIndex }
        : current;
    });
  }, [tableRows.length]);
  const showActionColumn =
    Boolean(onViewMaterial || onViewMaterialGroup || onEditMaterial) ||
    !readOnly;

  const selectedMaterialIds = watchedRows
    .map((row) => row.materialId)
    .filter(Boolean);
  const handleMaterialConfirm = (
    selectedIds: string[],
    addedMaterials: Material[],
  ) => {
    const selectedIdSet = new Set(selectedIds);
    const removeIndices = fields
      .map((_field, index) => index)
      .filter(
        (index) => !selectedIdSet.has(watchedRows[index]?.materialId ?? ''),
      )
      .reverse();
    removeIndices.forEach(remove);

    const currentIds = new Set(
      watchedRows
        .map((row) => row.materialId)
        .filter((id) => selectedIdSet.has(id)),
    );
    const newMaterials = addedMaterials.filter(
      (material) =>
        selectedIdSet.has(material.id) && !currentIds.has(material.id),
    );
    setDialogMaterials((current) => {
      const knownIds = new Set(current.map((material) => material.id));
      return [
        ...current,
        ...newMaterials.filter((material) => !knownIds.has(material.id)),
      ];
    });
    newMaterials.forEach((material) => {
      append({
        materialId: material.id,
        condition: material.condition,
        note: material.note ?? '',
      });
    });
  };

  return (
    <DataGridProvider table={paginationTable} recordCount={tableRows.length}>
      <div
        className={
          fillHeight
            ? 'flex h-full min-h-0 min-w-0 w-full flex-col overflow-hidden'
            : 'flex h-fit min-h-0 min-w-0 w-full flex-1 flex-col overflow-hidden'
        }
      >
        <div className="flex min-w-0 shrink-0 flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground">
              {intl.formatMessage(
                { id: 'project.handover.table.materialHandoverCount' },
                { count: fields.length },
              )}
            </h2>
          </div>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
            {toolbarContent}
            {!readOnly ? (
              <Button
                type="button"
                variant="primary"
                onClick={() => setIsMaterialDialogOpen(true)}
              >
                <ListPlus />
                {intl.formatMessage({ id: 'project.handover.actions.addItem' })}
              </Button>
            ) : null}
          </div>
        </div>
        <div
          className={
            fillHeight
              ? 'min-h-0 min-w-0 flex-1 overflow-auto'
              : 'max-h-[70dvh] min-w-0 overflow-auto'
          }
        >
          <div className="min-w-[920px]">
            <table className="w-full caption-bottom text-foreground text-sm">
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky top-0 z-20 bg-muted w-14">
                    STT
                  </TableHead>
                  <TableHead className="sticky top-0 z-20 bg-muted min-w-64">
                    Thiết bị
                  </TableHead>
                  <TableHead className="sticky top-0 z-20 w-24 bg-muted">
                    {intl.formatMessage({
                      id: 'project.materials.grouping.quantity',
                    })}
                  </TableHead>
                  <TableHead className="sticky top-0 z-20 bg-muted w-32 max-w-32">
                    Tình trạng
                  </TableHead>
                  <TableHead className="sticky top-0 z-20 bg-muted min-w-72">
                    {intl.formatMessage({ id: 'project.handover.fields.note' })}
                  </TableHead>
                  {showActionColumn ? (
                    <TableHead className="sticky top-0 right-0 z-30 min-w-24 bg-muted w-24 text-right shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.45)]"></TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {fields.length === 0 ? (
                  <TableRow hoverable={false}>
                    <TableCell
                      colSpan={showActionColumn ? 6 : 5}
                      className="h-28 text-center"
                    >
                      <div className="flex flex-col items-center gap-3">
                        <span className="text-muted-foreground">
                          {intl.formatMessage({
                            id: 'project.handover.empty.editorItems',
                          })}
                        </span>
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  visibleGroups.map((group, pageOffset) => {
                    const groupNumber = pageStartIndex + pageOffset + 1;
                    const isGroup = group.indices.length > 1;
                    const isExpanded = expandedModels.has(group.key);
                    const firstItem = watchedRows[group.indices[0]];
                    const firstMaterial = materialById.get(
                      firstItem?.materialId ?? '',
                    );
                    const firstSnapshot = snapshotById.get(
                      firstItem?.materialId ?? '',
                    );

                    return (
                      <Fragment key={group.key}>
                        {isGroup ? (
                          <TableRow hoverable={false}>
                            <TableCell className="px-4 py-2 text-muted-foreground">
                              {groupNumber}
                            </TableCell>
                            <TableCell className="px-4 py-2">
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                className="flex min-w-0 items-center gap-2 text-start"
                                onClick={() =>
                                  setExpandedModels((current) => {
                                    const next = new Set(current);
                                    if (next.has(group.key))
                                      next.delete(group.key);
                                    else next.add(group.key);
                                    return next;
                                  })
                                }
                              >
                                {isExpanded ? (
                                  <ChevronDown className="size-4 shrink-0" />
                                ) : (
                                  <ChevronRight className="size-4 shrink-0" />
                                )}
                                <MaterialIdentity
                                  name={
                                    (preferSnapshot &&
                                      firstSnapshot?.modelName) ||
                                    firstMaterial?.modelSnapshot.name ||
                                    firstSnapshot?.modelName ||
                                    group.modelCode
                                  }
                                  code={group.modelCode}
                                  imageUrl={
                                    firstMaterial?.modelImages.find(
                                      (image) => image.isCover,
                                    )?.url
                                  }
                                />
                              </button>
                            </TableCell>
                            <TableCell className="px-4 py-2 tabular-nums">
                              {intl.formatNumber(group.indices.length)}
                            </TableCell>
                            <TableCell className="px-4 py-2">
                              {firstItem &&
                              group.indices.every(
                                (index) =>
                                  watchedRows[index]?.condition ===
                                  firstItem.condition,
                              )
                                ? intl.formatMessage({
                                    id: `project.handover.condition.${firstItem.condition}`,
                                  })
                                : '…'}
                            </TableCell>
                            <TableCell className="px-4 py-2">
                              {group.indices.every(
                                (index) =>
                                  watchedRows[index]?.note === firstItem?.note,
                              )
                                ? firstItem?.note || '—'
                                : '…'}
                            </TableCell>
                            {showActionColumn ? (
                              <TableCell className="sticky right-0 z-10 bg-card px-3 py-2 text-right">
                                {onViewMaterialGroup ? (
                                  <DataGridActionButton
                                    action="primary"
                                    aria-label={intl.formatMessage({
                                      id: 'project.handover.actions.viewMaterialGroup',
                                    })}
                                    type="button"
                                    mode="link"
                                    size="sm"
                                    onClick={() => {
                                      const items = group.indices.map(
                                        (index) => {
                                          const row =
                                            watchedRows[index] ?? fields[index];
                                          const snapshot = snapshotById.get(
                                            row.materialId,
                                          );
                                          const material = materialById.get(
                                            row.materialId,
                                          );
                                          return {
                                            materialId: row.materialId,
                                            materialCode:
                                              snapshot?.materialCode ??
                                              material?.code ??
                                              '',
                                            materialName:
                                              snapshot?.materialName ??
                                              (material?.nameOverride ||
                                                material?.modelSnapshot.name) ??
                                              '',
                                            modelCode: group.modelCode,
                                            modelName:
                                              snapshot?.modelName ??
                                              material?.modelSnapshot.name ??
                                              '',
                                            serialNumber: snapshot
                                              ? snapshot.serialNumber
                                              : (material?.serialNumber ??
                                                null),
                                            senderCondition: row.condition,
                                            senderNote: row.note,
                                          };
                                        },
                                      );
                                      onViewMaterialGroup(items);
                                    }}
                                  >
                                    <Eye className="size-3.5" />
                                    {intl.formatMessage({
                                      id: 'project.materials.actions.viewShort',
                                    })}
                                  </DataGridActionButton>
                                ) : null}
                              </TableCell>
                            ) : null}
                          </TableRow>
                        ) : null}
                        {(!isGroup || isExpanded) &&
                          group.indices.map((index, childOffset) => {
                            const field = fields[index];
                            const row = watchedRows[index] as
                              | HandoverItemInput
                              | undefined;
                            const material = materialById.get(
                              row?.materialId ?? '',
                            );
                            const canEditMaterial = Boolean(
                              onEditMaterial &&
                              material &&
                              !material.borrowerPartyId &&
                              !material.activeLoanHandoverId,
                            );
                            const materialSnapshot = snapshotById.get(
                              row?.materialId ?? '',
                            );
                            const rowErrors =
                              form.formState.errors.items?.[index];

                            return (
                              <TableRow key={field.fieldId} hoverable={false}>
                                <TableCell className="px-4 py-2 align-middle text-muted-foreground">
                                  {isGroup
                                    ? `${groupNumber}.${childOffset + 1}`
                                    : groupNumber}
                                </TableCell>
                                <TableCell className="px-4 py-2 align-middle">
                                  <div
                                    className={
                                      isGroup
                                        ? 'flex min-w-0 ps-6'
                                        : 'flex min-w-0'
                                    }
                                  >
                                    {material &&
                                    !(preferSnapshot && materialSnapshot) ? (
                                      <MaterialIdentity
                                        name={
                                          material.nameOverride?.trim() ||
                                          material.modelSnapshot.name
                                        }
                                        code={material.code}
                                        imageUrl={
                                          material.images.find(
                                            (image) => image.isCover,
                                          )?.url
                                        }
                                      />
                                    ) : materialSnapshot ? (
                                      <MaterialIdentity
                                        name={materialSnapshot.materialName}
                                        code={materialSnapshot.materialCode}
                                        imageUrl={
                                          material?.images.find(
                                            (image) => image.isCover,
                                          )?.url
                                        }
                                      />
                                    ) : null}
                                    {rowErrors?.materialId?.message ? (
                                      <p className="mt-1 text-xs text-destructive">
                                        {rowErrors.materialId.message}
                                      </p>
                                    ) : null}
                                  </div>
                                </TableCell>
                                <TableCell className="px-4 py-2 tabular-nums">
                                  1
                                </TableCell>
                                <TableCell className="w-32 max-w-32 px-4 py-2 align-middle">
                                  <Controller
                                    control={form.control}
                                    name={`items.${index}.condition`}
                                    render={({ field: inputField }) =>
                                      readOnly ? (
                                        <span>
                                          {intl.formatMessage({
                                            id: `project.handover.condition.${inputField.value}`,
                                          })}
                                        </span>
                                      ) : (
                                        <OptionSelect
                                          value={inputField.value}
                                          onChange={inputField.onChange}
                                          options={[
                                            {
                                              value: 'good',
                                              label: intl.formatMessage({
                                                id: 'project.handover.condition.good',
                                              }),
                                            },
                                            {
                                              value: 'damaged',
                                              label: intl.formatMessage({
                                                id: 'project.handover.condition.damaged',
                                              }),
                                            },
                                          ]}
                                          searchable={false}
                                        />
                                      )
                                    }
                                  />
                                </TableCell>
                                <TableCell className="px-4 py-2 align-middle">
                                  <Controller
                                    control={form.control}
                                    name={`items.${index}.note`}
                                    render={({ field: inputField }) => (
                                      <div className="space-y-1">
                                        <Textarea
                                          {...inputField}
                                          rows={1}
                                          variant="md"
                                          autoResize
                                          className="block min-h-8.5 resize-none py-[6px]"
                                          aria-label={`${intl.formatMessage({
                                            id: 'project.handover.fields.note',
                                          })} ${index + 1}`}
                                          aria-invalid={Boolean(
                                            rowErrors?.note,
                                          )}
                                          readOnly={readOnly}
                                        />
                                        {rowErrors?.note?.message ? (
                                          <p className="text-xs text-destructive">
                                            {rowErrors.note.message}
                                          </p>
                                        ) : null}
                                      </div>
                                    )}
                                  />
                                </TableCell>
                                {showActionColumn ? (
                                  <TableCell className="sticky right-0 z-10 min-w-24 align-middle bg-card px-3 py-2 shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.35)]">
                                    <div className="flex justify-end gap-1">
                                      {canEditMaterial ? (
                                        <DataGridActionButton
                                          action="primary"
                                          aria-label={intl.formatMessage({
                                            id: 'project.handover.actions.editMaterial',
                                          })}
                                          type="button"
                                          mode="link"
                                          size="sm"
                                          disabled={!row?.materialId}
                                          onClick={() =>
                                            row?.materialId &&
                                            onEditMaterial?.(row.materialId)
                                          }
                                        >
                                          <Pencil className="size-3.5" />
                                          {intl.formatMessage({
                                            id: 'project.handover.actions.editMaterial',
                                          })}
                                        </DataGridActionButton>
                                      ) : null}
                                      {!canEditMaterial && onViewMaterial ? (
                                        <DataGridActionButton
                                          action="primary"
                                          aria-label={intl.formatMessage({
                                            id: 'project.handover.actions.viewMaterial',
                                          })}
                                          type="button"
                                          mode="link"
                                          size="sm"
                                          disabled={!row?.materialId}
                                          onClick={() =>
                                            row?.materialId &&
                                            onViewMaterial(row.materialId)
                                          }
                                        >
                                          <Eye className="size-3.5" />
                                          {intl.formatMessage({
                                            id: 'project.materials.actions.viewShort',
                                          })}
                                        </DataGridActionButton>
                                      ) : null}
                                      {!readOnly ? (
                                        <Button
                                          aria-label={intl.formatMessage({
                                            id: 'project.handover.labels.removeMaterial',
                                          })}
                                          type="button"
                                          variant="destructive"
                                          appearance="ghost"
                                          mode="icon"
                                          size="sm"
                                          onClick={() => remove(index)}
                                        >
                                          <Trash2 />
                                        </Button>
                                      ) : null}
                                    </div>
                                  </TableCell>
                                ) : null}
                              </TableRow>
                            );
                          })}
                      </Fragment>
                    );
                  })
                )}
              </TableBody>
            </table>
          </div>
        </div>
        {fields.length > 0 ? (
          <div className="shrink-0 border-t border-border px-4 py-2">
            <DataGridPagination
              sizes={[10, 25, 50]}
              sizesDescription={intl.formatMessage({
                id: groupByModel
                  ? 'project.handover.table.groupPaginationSizeDescription'
                  : 'project.handover.table.paginationSizeDescription',
              })}
              info={intl.formatMessage(
                {
                  id: groupByModel
                    ? 'project.handover.table.groupPaginationInfo'
                    : 'project.handover.table.paginationInfo',
                },
                { from: '{from}', to: '{to}', count: '{count}' },
              )}
            />
          </div>
        ) : null}
      </div>
      {!readOnly ? (
        <MaterialSelectionDialog
          open={isMaterialDialogOpen}
          onOpenChange={setIsMaterialDialogOpen}
          title={intl.formatMessage({
            id: 'project.handover.materialSelection.title',
          })}
          filters={materialFilters}
          initialSearch={initialMaterialSearch}
          allowReservedByHandoverId={allowReservedByHandoverId}
          selectedMaterialIds={selectedMaterialIds}
          onConfirm={handleMaterialConfirm}
        />
      ) : null}
    </DataGridProvider>
  );
}
