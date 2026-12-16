/**
 * Scaffolded by editor-table-builder from `src/project/handover/table/handover-item.editor-table.fixture.ts`. Run `npm run gen:editor-table` — do NOT hand-write this file.
 * You own this file now — fill computed cell stubs and wire it into the page/card layout. To change
 * columns or viewport behavior, edit the spec and re-gen to a scratch path, then reconcile your edits.
 */
import type { ReactNode } from 'react';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { MaterialConditionSelect } from '@/project/materials/components/material-condition-select';
import { MaterialSelectionDialog } from '@/project/materials/components/material-selection-dialog';
import {
  MaterialConditionBadge,
  MaterialConditionCountBadges,
} from '@/project/materials/components/material-value-badges';
import type {
  Material,
  MaterialListFilters,
} from '@/project/materials/model/material';
import type { ParsedMaterialScanInput } from '@/project/materials/utils/material-qr';
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table';
import type { PaginationState } from '@tanstack/react-table';
import {
  Eye,
  ListPlus,
  Pencil,
  Power,
  QrCode,
  Scissors,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { Controller, useFieldArray } from 'react-hook-form';
import type { UseFormReturn } from 'react-hook-form';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/errors';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DataGridProvider } from '@/components/ui/data-grid';
import { DataGridActionButton } from '@/components/ui/data-grid-columns';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { TableCell, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { MaterialIdentity } from '@/components/material-identity';
import {
  lookupHandoverScanMaterial,
  lookupHandoverScanMaterialByCode,
} from '../api/handover-qr-scan.api';
import type { HandoverQrScanEvent } from '../api/handover-qr-scan.api';
import { HandoverGroupRow } from '../components/handover-group-row';
import { HandoverGroupedTable } from '../components/handover-grouped-table';
import type { HandoverQrScanFeedback } from '../components/handover-qr-camera-scanner';
import { HandoverQrScannerDialog } from '../components/handover-qr-scanner-dialog';
import { HandoverRemoteScanDialog } from '../components/handover-remote-scan-dialog';
import { useHandoverRemoteScanSession } from '../hooks/use-handover-remote-scan-session';
import type { HandoverItem, HandoverItemInput } from '../model/handover';
import type { HandoverFormValues } from '../model/handover-form-schema';

interface HandoverItemsEditorTableProps {
  form: UseFormReturn<HandoverFormValues>;
  materials: Material[];
  materialFilters: Omit<MaterialListFilters, 'search' | 'page' | 'pageSize'>;
  initialMaterialSearch: string;
  allowReservedByHandoverId?: string;
  handoverId?: string | null;
  handoverCode?: string | null;
  fillHeight?: boolean;
  toolbarContent?: ReactNode;
  readOnly?: boolean;
  readOnlyItems?: HandoverItem[];
  groupByModel?: boolean;
  preferSnapshot?: boolean;
  onViewMaterial?: (materialId: string) => void;
  onEditMaterial?: (materialId: string) => void;
}

export function HandoverItemsEditorTable({
  form,
  materials,
  materialFilters,
  initialMaterialSearch,
  allowReservedByHandoverId,
  handoverId = null,
  handoverCode = null,
  fillHeight = false,
  toolbarContent,
  readOnly = false,
  readOnlyItems = [],
  groupByModel = false,
  preferSnapshot = false,
  onViewMaterial,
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
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const [targetGroupId, setTargetGroupId] = useState<string | null>(null);
  const [selectedForSplit, setSelectedForSplit] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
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
    {
      key: string;
      groupId: string;
      modelId: string | null;
      modelCode: string;
      indices: number[];
    }
  >();
  fields.forEach((field, index) => {
    const materialId = watchedRows[index]?.materialId ?? field.materialId;
    const materialModelCode = materialById.get(materialId)?.modelSnapshot.code;
    const modelId = materialById.get(materialId)?.modelSnapshot.id ?? null;
    const snapshotModelCode = snapshotById.get(materialId)?.modelCode;
    const modelCode =
      (preferSnapshot
        ? snapshotModelCode || materialModelCode
        : materialModelCode || snapshotModelCode) || '';
    const groupId = watchedRows[index]?.groupId ?? field.groupId;
    const key =
      groupByModel && groupId ? `group:${groupId}` : `item:${field.fieldId}`;
    const group = groups.get(key);
    if (group) group.indices.push(index);
    else
      groups.set(key, { key, groupId, modelId, modelCode, indices: [index] });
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
    Boolean(onViewMaterial || onEditMaterial) || !readOnly;

  const selectedMaterialIds = watchedRows
    .map((row) => row.materialId)
    .filter(Boolean);
  const handleMaterialConfirm = (
    selectedIds: string[],
    addedMaterials: Material[],
  ) => {
    if (targetGroupId) {
      const currentIds = new Set(watchedRows.map((row) => row.materialId));
      const newMaterials = addedMaterials.filter(
        (material) =>
          selectedIds.includes(material.id) && !currentIds.has(material.id),
      );
      setDialogMaterials((current) => {
        const knownIds = new Set(current.map((material) => material.id));
        return [
          ...current,
          ...newMaterials.filter((material) => !knownIds.has(material.id)),
        ];
      });
      newMaterials.forEach((material) =>
        append({
          materialId: material.id,
          groupId: targetGroupId,
          condition: material.condition,
          note: material.note ?? '',
        }),
      );
      setTargetGroupId(null);
      return;
    }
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
    const groupIdsByModel = new Map<string, string>();
    newMaterials.forEach((material) => {
      const modelId = material.modelSnapshot.id;
      const groupId = groupIdsByModel.get(modelId) ?? crypto.randomUUID();
      groupIdsByModel.set(modelId, groupId);
      append({
        materialId: material.id,
        groupId,
        condition: material.condition,
        note: material.note ?? '',
      });
    });
  };

  const materialByIdRef = useRef(materialById);
  materialByIdRef.current = materialById;
  const knownGroupByModelRef = useRef<Map<string, string>>(new Map());
  knownGroupByModelRef.current = new Map(
    tableRows
      .filter((group): group is typeof group & { modelId: string } =>
        Boolean(group.modelId),
      )
      .map((group) => [group.modelId, group.groupId]),
  );

  const appendScannedMaterial = useCallback(
    (material: Material): HandoverQrScanFeedback => {
      const currentRows = form.getValues('items') ?? [];
      const materialName =
        material.nameOverride?.trim() || material.modelSnapshot.name;

      if (currentRows.some((row) => row.materialId === material.id)) {
        return {
          status: 'duplicate',
          message: intl.formatMessage(
            { id: 'project.handover.qr.scanner.alreadyInHandover' },
            { code: material.code },
          ),
          materialCode: material.code,
          materialName,
        };
      }

      setDialogMaterials((current) => {
        if (current.some((entry) => entry.id === material.id)) return current;
        return [...current, material];
      });

      const modelId = material.modelSnapshot.id;
      let groupId = groupByModel
        ? knownGroupByModelRef.current.get(modelId)
        : undefined;
      if (!groupId && groupByModel) {
        const matchedRow = currentRows.find((row) => {
          const rowMaterial = materialByIdRef.current.get(row.materialId);
          return rowMaterial?.modelSnapshot.id === modelId;
        });
        groupId = matchedRow?.groupId;
      }
      if (!groupId) {
        groupId = crypto.randomUUID();
      }
      if (groupByModel) {
        knownGroupByModelRef.current.set(modelId, groupId);
      }

      append({
        materialId: material.id,
        groupId,
        condition: material.condition,
        note: material.note ?? '',
      });

      return {
        status: 'success',
        message: intl.formatMessage(
          { id: 'project.handover.qr.scanner.added' },
          { code: material.code, name: materialName },
        ),
        materialCode: material.code,
        materialName,
      };
    },
    [append, form, groupByModel, intl],
  );

  const handleDirectScanInput = useCallback(
    async (input: ParsedMaterialScanInput): Promise<HandoverQrScanFeedback> => {
      const currentRows = form.getValues('items') ?? [];
      if (
        input.kind === 'id' &&
        currentRows.some((row) => row.materialId === input.materialId)
      ) {
        const existing = materialByIdRef.current.get(input.materialId);
        const code = existing?.code ?? input.materialId;
        return {
          status: 'duplicate',
          message: intl.formatMessage(
            { id: 'project.handover.qr.scanner.alreadyInHandover' },
            { code },
          ),
          materialCode: existing?.code,
          materialName:
            existing?.nameOverride?.trim() || existing?.modelSnapshot.name,
        };
      }

      try {
        const result =
          input.kind === 'id'
            ? await lookupHandoverScanMaterial(
                input.materialId,
                materialFilters,
                allowReservedByHandoverId,
              )
            : await lookupHandoverScanMaterialByCode(
                input.code,
                materialFilters,
                allowReservedByHandoverId,
              );

        if (!result.accepted || !result.material) {
          return {
            status: 'error',
            message:
              result.message ??
              intl.formatMessage({
                id: 'project.handover.qr.scanner.invalidQr',
              }),
            materialCode: input.kind === 'code' ? input.code : undefined,
          };
        }

        return appendScannedMaterial(result.material);
      } catch (error) {
        return {
          status: 'error',
          message: getApiErrorMessage(error),
        };
      }
    },
    [
      allowReservedByHandoverId,
      appendScannedMaterial,
      form,
      intl,
      materialFilters,
    ],
  );

  const handleRemoteEvents = useCallback(
    (events: HandoverQrScanEvent[]) => {
      let addedCount = 0;
      let lastAddedLabel = '';
      for (const event of events) {
        if (!event.accepted || !event.material) {
          continue;
        }
        const feedback = appendScannedMaterial(event.material);
        if (feedback.status === 'success') {
          addedCount += 1;
          lastAddedLabel = feedback.message;
        }
      }
      if (addedCount === 1 && lastAddedLabel) {
        toast.success(lastAddedLabel);
      } else if (addedCount > 1) {
        toast.success(
          intl.formatMessage(
            { id: 'project.handover.qr.remote.syncedCount' },
            { count: addedCount },
          ),
        );
      }
    },
    [appendScannedMaterial, intl],
  );

  const remoteSession = useHandoverRemoteScanSession({
    mode: 'sender_add',
    handoverId,
    context: {
      handoverCode,
      materialFilters,
      allowReservedByHandoverId: allowReservedByHandoverId ?? null,
    },
    existingMaterialIds: selectedMaterialIds,
    onRemoteEvents: handleRemoteEvents,
  });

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
              <>
                {selectedForSplit.size > 0 ? (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      const nextGroupBySource = new Map<string, string>();
                      fields.forEach((field, index) => {
                        if (!selectedForSplit.has(field.materialId)) return;
                        const currentGroupId =
                          watchedRows[index]?.groupId ?? field.groupId;
                        let newGroupId = nextGroupBySource.get(currentGroupId);
                        if (!newGroupId) {
                          newGroupId = crypto.randomUUID();
                          nextGroupBySource.set(currentGroupId, newGroupId);
                        }
                        form.setValue(`items.${index}.groupId`, newGroupId, {
                          shouldDirty: true,
                        });
                      });
                      setSelectedForSplit(new Set());
                    }}
                  >
                    <Scissors />
                    {intl.formatMessage({
                      id: 'project.handover.actions.splitGroup',
                    })}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsQrScannerOpen(true)}
                >
                  <QrCode />
                  {intl.formatMessage({
                    id: 'project.handover.qr.actions.scanDirect',
                  })}
                </Button>
                {remoteSession.isSessionActive ? (
                  <div className="flex items-center gap-1.5">
                    <Badge variant="info" appearance="light">
                      {intl.formatMessage(
                        { id: 'project.handover.qr.remote.connectedBadge' },
                        { count: remoteSession.acceptedCount },
                      )}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={remoteSession.openRemoteScan}
                    >
                      <Smartphone />
                      {intl.formatMessage({
                        id: 'project.handover.qr.actions.showPairingQr',
                      })}
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      appearance="ghost"
                      mode="icon"
                      aria-label={intl.formatMessage({
                        id: 'project.handover.qr.actions.endRemoteSession',
                      })}
                      onClick={remoteSession.endRemoteScan}
                    >
                      <Power />
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={remoteSession.openRemoteScan}
                  >
                    <Smartphone />
                    {intl.formatMessage({
                      id: 'project.handover.qr.actions.scanWithPhone',
                    })}
                  </Button>
                )}
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => {
                    setTargetGroupId(null);
                    setIsMaterialDialogOpen(true);
                  }}
                >
                  <ListPlus />
                  {intl.formatMessage({
                    id: 'project.handover.actions.addItem',
                  })}
                </Button>
              </>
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
            <HandoverGroupedTable hasActions={showActionColumn}>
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
                  const isGroup = groupByModel;
                  const isExpanded = expandedModels.has(group.key);
                  const firstItem = watchedRows[group.indices[0]];
                  const firstMaterial = materialById.get(
                    firstItem?.materialId ?? '',
                  );
                  const firstSnapshot = snapshotById.get(
                    firstItem?.materialId ?? '',
                  );
                  const conditionCounts = group.indices.reduce(
                    (counts, index) => {
                      const condition = watchedRows[index]?.condition;
                      if (condition === 'good' || condition === 'damaged')
                        counts[condition] += 1;
                      return counts;
                    },
                    { good: 0, damaged: 0 },
                  );

                  return (
                    <Fragment key={group.key}>
                      {isGroup ? (
                        <HandoverGroupRow
                          number={groupNumber}
                          expanded={isExpanded}
                          onToggle={() =>
                            setExpandedModels((current) => {
                              const next = new Set(current);
                              if (next.has(group.key)) next.delete(group.key);
                              else next.add(group.key);
                              return next;
                            })
                          }
                          identity={
                            <MaterialIdentity
                              name={
                                (preferSnapshot && firstSnapshot?.modelName) ||
                                firstMaterial?.modelSnapshot.name ||
                                firstSnapshot?.modelName ||
                                group.modelCode
                              }
                              code={group.modelCode}
                              imageUrl={
                                firstMaterial?.modelImages.find(
                                  (image) => image.isCover,
                                )?.url ?? firstMaterial?.modelImageUrl
                              }
                            />
                          }
                          quantity={intl.formatNumber(group.indices.length)}
                          condition={
                            <MaterialConditionCountBadges
                              counts={conditionCounts}
                            />
                          }
                          note={
                            group.indices.every(
                              (index) =>
                                watchedRows[index]?.note === firstItem?.note,
                            )
                              ? firstItem?.note || '—'
                              : '…'
                          }
                          hasActions={showActionColumn}
                          actions={
                            <div className="flex justify-end gap-1">
                              {!readOnly ? (
                                <Button
                                  type="button"
                                  variant="secondary"
                                  size="sm"
                                  onClick={() => {
                                    setTargetGroupId(group.groupId);
                                    setIsMaterialDialogOpen(true);
                                  }}
                                >
                                  <ListPlus />
                                  {intl.formatMessage({
                                    id: 'project.handover.actions.selectItem',
                                  })}
                                </Button>
                              ) : null}
                            </div>
                          }
                        />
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
                                      ? 'flex min-w-0 items-center gap-2 ps-6'
                                      : 'flex min-w-0 items-center'
                                  }
                                >
                                  {!readOnly && isGroup ? (
                                    <Checkbox
                                      className="shrink-0"
                                      checked={selectedForSplit.has(
                                        row?.materialId ?? '',
                                      )}
                                      aria-label={intl.formatMessage({
                                        id: 'project.handover.actions.selectItemForSplit',
                                      })}
                                      onCheckedChange={(checked) =>
                                        setSelectedForSplit((current) => {
                                          const next = new Set(current);
                                          if (
                                            checked === true &&
                                            row?.materialId
                                          )
                                            next.add(row.materialId);
                                          else if (row?.materialId)
                                            next.delete(row.materialId);
                                          return next;
                                        })
                                      }
                                    />
                                  ) : null}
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
                                        )?.url ??
                                        (material.useModelImages
                                          ? material.modelImageUrl
                                          : undefined)
                                      }
                                    />
                                  ) : materialSnapshot ? (
                                    <MaterialIdentity
                                      name={materialSnapshot.materialName}
                                      code={materialSnapshot.materialCode}
                                      imageUrl={
                                        material?.images.find(
                                          (image) => image.isCover,
                                        )?.url ??
                                        (material?.useModelImages
                                          ? material.modelImageUrl
                                          : undefined)
                                      }
                                    />
                                  ) : null}
                                </div>
                                {rowErrors?.materialId?.message ? (
                                  <p className="mt-1 text-xs text-destructive">
                                    {rowErrors.materialId.message}
                                  </p>
                                ) : null}
                              </TableCell>
                              <TableCell className="px-4 py-2 tabular-nums">
                                1
                              </TableCell>
                              <TableCell className="w-48 max-w-48 px-4 py-2 align-middle">
                                <Controller
                                  control={form.control}
                                  name={`items.${index}.condition`}
                                  render={({ field: inputField }) =>
                                    readOnly ? (
                                      <MaterialConditionBadge
                                        value={inputField.value}
                                      />
                                    ) : (
                                      <MaterialConditionSelect
                                        value={inputField.value}
                                        onChange={inputField.onChange}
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
                                        aria-invalid={Boolean(rowErrors?.note)}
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
            </HandoverGroupedTable>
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
        <>
          <MaterialSelectionDialog
            open={isMaterialDialogOpen}
            onOpenChange={(open) => {
              setIsMaterialDialogOpen(open);
              if (!open) setTargetGroupId(null);
            }}
            title={intl.formatMessage({
              id: 'project.handover.materialSelection.title',
            })}
            filters={{
              ...materialFilters,
              ...(targetGroupId
                ? {
                    modelId:
                      tableRows.find((group) => group.groupId === targetGroupId)
                        ?.modelId ?? undefined,
                  }
                : {}),
            }}
            initialSearch={initialMaterialSearch}
            allowReservedByHandoverId={allowReservedByHandoverId}
            selectedMaterialIds={targetGroupId ? [] : selectedMaterialIds}
            excludedMaterialIds={targetGroupId ? selectedMaterialIds : []}
            onConfirm={handleMaterialConfirm}
          />
          <HandoverQrScannerDialog
            open={isQrScannerOpen}
            onOpenChange={setIsQrScannerOpen}
            title={intl.formatMessage({
              id: 'project.handover.qr.dialogs.senderDirectTitle',
            })}
            onScanInput={handleDirectScanInput}
          />
          <HandoverRemoteScanDialog
            open={remoteSession.dialogOpen}
            onOpenChange={remoteSession.setDialogOpen}
            title={intl.formatMessage({
              id: 'project.handover.qr.dialogs.senderRemoteTitle',
            })}
            session={remoteSession.session}
            creating={remoteSession.creating}
            createError={remoteSession.createError}
            syncedEvents={remoteSession.syncedEvents}
            onRetryCreate={remoteSession.retryCreateSession}
            onEndSession={remoteSession.endRemoteScan}
          />
        </>
      ) : null}
    </DataGridProvider>
  );
}
