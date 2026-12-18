import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pendingDocumentCountsKey } from '@/project/layout/use-my-pending-document-counts';
import { loadMaterials } from '@/project/materials/api/materials.api';
import type { Material } from '@/project/materials/model/material';
import { safetyInspectionReportKeys } from '@/project/reports/hooks/use-safety-inspection-report';
import { downloadSpreadsheetTemplateFile } from '@/project/spreadsheets/api/spreadsheet-templates.api';
import { useSpreadsheetTemplatesQuery } from '@/project/spreadsheets/hooks/use-spreadsheet-templates';
import { useQueryClient } from '@tanstack/react-query';
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
  type PaginationState,
  type RowSelectionState,
} from '@tanstack/react-table';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  LoaderCircle,
  Upload,
  X,
} from 'lucide-react';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/errors';
import {
  MAX_SPREADSHEET_FILE_BYTES,
  readXlsxFile,
  SpreadsheetError,
} from '@/lib/spreadsheets/xlsx';
import { useUser } from '@/providers/user-provider';
import { Button } from '@/components/ui/button';
import { Card, CardFooter, CardTable } from '@/components/ui/card';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import {
  FileUploadContent,
  type FileUploadContentHandle,
} from '@/components/ui/file-upload/file-upload-content';
import { FileIcon } from '@/components/ui/files/file-icon';
import { Label } from '@/components/ui/label';
import { OptionSelect } from '@/components/ui/option-select';
import { Progress } from '@/components/ui/progress';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import {
  Stepper,
  StepperContent,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from '@/components/ui/stepper';
import { Switch } from '@/components/ui/switch';
import {
  loadMaterialSafetyInspectionTypes,
  saveMaterialSafetyInspection,
  startMaterialSafetyInspectionDraft,
} from '../api/safety-inspections.api';
import { useSafetyInspectionTypeCatalogQuery } from '../hooks/use-safety-inspection-type-catalog';
import { safetyInspectionKeys } from '../hooks/use-safety-inspections';
import type { MaterialSafetyInspectionType } from '../model/safety-inspection';
import {
  buildSafetyInspectionImportPreviewRows,
  matchMaterialForInspectionEntry,
  parseSafetyInspectionWorkbook,
  toSafetyInspectionFormValues,
  type SafetyInspectionImportOutcome,
  type SafetyInspectionSpreadsheetSource,
} from '../spreadsheet/safety-inspection-spreadsheet-import';
import {
  SAFETY_INSPECTION_IMPORT_PREVIEW_ROW_COLUMN_PINNING,
  useSafetyInspectionImportPreviewRowColumns,
} from '../table/safety-inspection-spreadsheet-import-preview.columns.generated';
import { SafetyInspectionSpreadsheetImportDialogShell } from './safety-inspection-spreadsheet-import-dialog-shell.generated';

interface SafetyInspectionSpreadsheetImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function fetchAllMaterialsForMatching(): Promise<Material[]> {
  const all: Material[] = [];
  let page = 1;
  while (true) {
    const res = await loadMaterials({ page, pageSize: 500 }, undefined, {
      resolveImages: false,
    });
    all.push(...res.items);
    if (res.items.length === 0 || all.length >= res.total) break;
    page += 1;
  }
  return all;
}

export function SafetyInspectionSpreadsheetImportDialog({
  open,
  onOpenChange,
}: SafetyInspectionSpreadsheetImportDialogProps) {
  const intl = useIntl();
  const queryClient = useQueryClient();
  const { user, hasPermission } = useUser();
  const canLoadSharedTemplate = hasPermission('files:file_manager:view');
  const templatesQuery = useSpreadsheetTemplatesQuery(
    'safetyInspectionImport',
    open && canLoadSharedTemplate,
  );
  const typeCatalogQuery = useSafetyInspectionTypeCatalogQuery(open);
  const templates = useMemo(
    () => templatesQuery.data ?? [],
    [templatesQuery.data],
  );
  const fileUploadRef = useRef<FileUploadContentHandle>(null);

  const [step, setStep] = useState(1);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [defaultInspectionTypeId, setDefaultInspectionTypeId] = useState('');
  const [completeImmediately, setCompleteImmediately] = useState(true);
  const [sources, setSources] = useState<SafetyInspectionSpreadsheetSource[]>(
    [],
  );
  const [fileReading, setFileReading] = useState(false);
  const [templateDownloading, setTemplateDownloading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [preparingPreview, setPreparingPreview] = useState(false);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [typesByMaterialId, setTypesByMaterialId] = useState<
    Map<string, MaterialSafetyInspectionType[]>
  >(() => new Map());
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  });
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({
    processed: 0,
    total: 0,
  });
  const [outcomes, setOutcomes] = useState<
    SafetyInspectionImportOutcome[] | null
  >(null);

  const selectedTemplate =
    templates.find((t) => t.id === selectedTemplateId) ?? templates[0] ?? null;

  useEffect(() => {
    if (open) return;
    setStep(1);
    setSelectedTemplateId('');
    setDefaultInspectionTypeId('');
    setCompleteImmediately(true);
    setSources([]);
    setFileReading(false);
    setTemplateDownloading(false);
    setUploadError('');
    setPreparingPreview(false);
    setMaterials([]);
    setTypesByMaterialId(new Map());
    setRowSelection({});
    setPagination({ pageIndex: 0, pageSize: 20 });
    setImporting(false);
    setImportProgress({ processed: 0, total: 0 });
    setOutcomes(null);
  }, [open]);

  const templateOptions = useMemo(
    () =>
      templates.length > 0
        ? templates.map((template) => ({
            value: template.id,
            label: template.isBundled
              ? `${template.fileName} · ${intl.formatMessage({ id: 'settings.spreadsheetTemplates.defaultTemplate' })}`
              : template.fileName,
          }))
        : [
            {
              value: 'bundled:safetyInspectionImport',
              label: intl.formatMessage({
                id: 'settings.spreadsheetTemplates.defaultTemplate',
              }),
            },
          ],
    [intl, templates],
  );

  const activeInspectionTypeOptions = useMemo(
    () =>
      (typeCatalogQuery.data ?? [])
        .filter((item) => !item.archivedAt)
        .map((item) => ({
          value: item.id,
          label: item.name,
        })),
    [typeCatalogQuery.data],
  );

  const allEntries = useMemo(
    () => sources.flatMap((source) => source.entries),
    [sources],
  );

  const previewRows = useMemo(
    () =>
      buildSafetyInspectionImportPreviewRows({
        entries: allEntries,
        materials,
        inspectionTypesByMaterialId: typesByMaterialId,
        defaultInspectionTypeId: defaultInspectionTypeId || undefined,
        fallbackInspectorName: user?.name ?? '',
        completeImmediately,
      }),
    [
      allEntries,
      completeImmediately,
      defaultInspectionTypeId,
      materials,
      typesByMaterialId,
      user?.name,
    ],
  );

  const validRows = useMemo(
    () => previewRows.filter((row) => row.isValid),
    [previewRows],
  );

  useEffect(() => {
    const nextSelection: RowSelectionState = {};
    for (const row of previewRows) {
      if (row.isValid) nextSelection[row.id] = true;
    }
    setRowSelection(nextSelection);
  }, [previewRows]);

  const columns = useSafetyInspectionImportPreviewRowColumns();
  const table = useReactTable({
    data: previewRows,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    enableRowSelection: (row) => row.original.isValid,
    onRowSelectionChange: setRowSelection,
    onPaginationChange: setPagination,
    state: {
      rowSelection,
      pagination,
      columnPinning: SAFETY_INSPECTION_IMPORT_PREVIEW_ROW_COLUMN_PINNING,
    },
  });

  const selectedValidRows = useMemo(
    () => validRows.filter((row) => rowSelection[row.id]),
    [rowSelection, validRows],
  );

  const handleDownloadTemplate = async () => {
    setTemplateDownloading(true);
    setUploadError('');
    try {
      const targetId = canLoadSharedTemplate
        ? selectedTemplate?.id
        : 'bundled:safetyInspectionImport';
      const { fileName, blob } = await downloadSpreadsheetTemplateFile(
        'safetyInspectionImport',
        targetId,
      );
      downloadBlob(blob, fileName);
    } catch (error) {
      setUploadError(getApiErrorMessage(error));
    } finally {
      setTemplateDownloading(false);
    }
  };

  const handleReadFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;
      setFileReading(true);
      setUploadError('');
      setOutcomes(null);

      const newSources: SafetyInspectionSpreadsheetSource[] = [];
      for (const file of files) {
        const sourceId = crypto.randomUUID();
        try {
          const workbook = await readXlsxFile(file);
          const parsed = parseSafetyInspectionWorkbook(
            sourceId,
            file.name,
            workbook,
          );
          newSources.push({
            id: sourceId,
            file,
            status: parsed.errors.length > 0 ? 'error' : 'success',
            workbook,
            entries: parsed.entries,
            globalErrors: parsed.errors,
          });
        } catch (error) {
          newSources.push({
            id: sourceId,
            file,
            status: 'error',
            workbook: null,
            entries: [],
            globalErrors: [
              error instanceof SpreadsheetError
                ? intl.formatMessage({ id: error.message })
                : getApiErrorMessage(error),
            ],
          });
        }
      }

      setSources((current) => [...current, ...newSources]);
      setFileReading(false);
    },
    [intl],
  );

  const handleRemoveSource = (sourceId: string) => {
    setSources((current) => current.filter((item) => item.id !== sourceId));
  };

  const handleProceedToPreview = async () => {
    if (allEntries.length === 0) return;
    setPreparingPreview(true);
    setUploadError('');
    try {
      const fetchedMaterials = await fetchAllMaterialsForMatching();
      const matchedIds = Array.from(
        new Set(
          allEntries
            .map(
              (entry) =>
                matchMaterialForInspectionEntry(entry, fetchedMaterials)?.id,
            )
            .filter((id): id is string => Boolean(id)),
        ),
      );

      const typesMap = new Map<string, MaterialSafetyInspectionType[]>();
      const batchSize = 8;
      for (let i = 0; i < matchedIds.length; i += batchSize) {
        const batch = matchedIds.slice(i, i + batchSize);
        const results = await Promise.all(
          batch.map(async (materialId) => ({
            materialId,
            types: await loadMaterialSafetyInspectionTypes(materialId),
          })),
        );
        for (const item of results) {
          typesMap.set(item.materialId, item.types);
        }
      }

      setMaterials(fetchedMaterials);
      setTypesByMaterialId(typesMap);
      setPagination((current) => ({ ...current, pageIndex: 0 }));
      setStep(2);
    } catch (error) {
      setUploadError(getApiErrorMessage(error));
    } finally {
      setPreparingPreview(false);
    }
  };

  const handleExecuteImport = async () => {
    if (selectedValidRows.length === 0) return;
    setImporting(true);
    setImportProgress({ processed: 0, total: selectedValidRows.length });
    const nextOutcomes: SafetyInspectionImportOutcome[] = [];

    for (let i = 0; i < selectedValidRows.length; i += 1) {
      const row = selectedValidRows[i]!;
      try {
        if (!row.materialId || !row.inspectionTypeId) {
          throw new Error('Thiếu thiết bị hoặc loại kiểm định.');
        }
        const values = toSafetyInspectionFormValues(row);
        const inspectionId = await startMaterialSafetyInspectionDraft(
          row.materialId,
          row.inspectionTypeId,
          values.inspectorName,
          values.inspectedAt,
        );
        await saveMaterialSafetyInspection({
          inspectionId,
          materialId: row.materialId,
          values,
          attachments: [],
          files: [],
          complete: completeImmediately,
        });
        nextOutcomes.push({
          rowId: row.id,
          fileName: row.fileName,
          sheetName: row.sheetName,
          materialCode: row.materialCode,
          materialName: row.materialName,
          status: 'success',
          inspectionId,
          message: completeImmediately ? 'Đã hoàn tất' : 'Đã lưu nháp',
        });
      } catch (error) {
        nextOutcomes.push({
          rowId: row.id,
          fileName: row.fileName,
          sheetName: row.sheetName,
          materialCode: row.materialCode,
          materialName: row.materialName,
          status: 'error',
          message: getApiErrorMessage(error),
        });
      }
      setImportProgress({
        processed: i + 1,
        total: selectedValidRows.length,
      });
    }

    setOutcomes(nextOutcomes);
    setImporting(false);

    const successCount = nextOutcomes.filter(
      (item) => item.status === 'success',
    ).length;
    if (successCount > 0) {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: safetyInspectionKeys.all }),
        queryClient.invalidateQueries({
          queryKey: safetyInspectionReportKeys.all,
        }),
        queryClient.invalidateQueries({ queryKey: pendingDocumentCountsKey }),
      ]);
      toast.success(
        intl.formatMessage(
          {
            id: 'project.materials.safetyInspection.spreadsheet.importSummary',
          },
          { success: successCount, total: nextOutcomes.length },
        ),
      );
    }
  };

  const successOutcomeCount =
    outcomes?.filter((o) => o.status === 'success').length ?? 0;
  const errorOutcomes = outcomes?.filter((o) => o.status === 'error') ?? [];
  const percent =
    importProgress.total > 0
      ? Math.min(
          100,
          Math.round((importProgress.processed / importProgress.total) * 100),
        )
      : 0;

  const footer =
    step === 1 ? (
      <div className="flex w-full items-center justify-end gap-2">
        <Button
          type="button"
          variant="primary"
          disabled={allEntries.length === 0 || fileReading || preparingPreview}
          loading={preparingPreview}
          loadingText={intl.formatMessage({ id: 'common.state.loading' })}
          onClick={() => void handleProceedToPreview()}
        >
          {intl.formatMessage({
            id: 'project.materials.safetyInspection.spreadsheet.nextPreview',
          })}
          <ArrowRight />
        </Button>
      </div>
    ) : (
      <div className="flex w-full flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={importing}
          onClick={() => {
            setOutcomes(null);
            setStep(1);
          }}
        >
          <ArrowLeft />
          {intl.formatMessage({
            id: 'project.materials.safetyInspection.spreadsheet.backUpload',
          })}
        </Button>
        {outcomes ? (
          <Button
            type="button"
            variant="primary"
            onClick={() => onOpenChange(false)}
          >
            {intl.formatMessage({ id: 'common.actions.close' })}
          </Button>
        ) : (
          <Button
            type="button"
            variant="primary"
            disabled={selectedValidRows.length === 0 || importing}
            loading={importing}
            loadingText={intl.formatMessage({
              id: 'project.materials.safetyInspection.spreadsheet.importing',
            })}
            onClick={() => void handleExecuteImport()}
          >
            <Upload />
            {intl.formatMessage(
              {
                id: 'project.materials.safetyInspection.spreadsheet.importNow',
              },
              { count: selectedValidRows.length },
            )}
          </Button>
        )}
      </div>
    );

  return (
    <SafetyInspectionSpreadsheetImportDialogShell
      open={open}
      onOpenChange={onOpenChange}
      footer={footer}
      fullScreen={step === 2}
    >
      <Stepper
        value={step}
        onValueChange={(next) => {
          if (next === 1 && !importing) {
            setOutcomes(null);
            setStep(1);
          }
        }}
        className="flex h-full min-h-0 flex-col gap-4"
      >
        <StepperNav className="shrink-0">
          <StepperItem step={1}>
            <StepperTrigger>
              <StepperIndicator>1</StepperIndicator>
              <StepperTitle>
                {intl.formatMessage({
                  id: 'project.materials.safetyInspection.spreadsheet.importStepUpload',
                })}
              </StepperTitle>
            </StepperTrigger>
            <StepperSeparator />
          </StepperItem>
          <StepperItem step={2}>
            <StepperTrigger disabled={allEntries.length === 0}>
              <StepperIndicator>2</StepperIndicator>
              <StepperTitle>
                {intl.formatMessage({
                  id: 'project.materials.safetyInspection.spreadsheet.importStepPreview',
                })}
              </StepperTitle>
            </StepperTrigger>
          </StepperItem>
        </StepperNav>

        <StepperContent value={1} className="space-y-4">
          <div className="grid gap-4 rounded-lg border border-border bg-muted/20 p-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>
                {intl.formatMessage({
                  id: 'project.materials.safetyInspection.spreadsheet.templateLabel',
                })}
              </Label>
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-1">
                  <OptionSelect
                    value={
                      canLoadSharedTemplate
                        ? (selectedTemplate?.id ?? '')
                        : 'bundled:safetyInspectionImport'
                    }
                    onChange={setSelectedTemplateId}
                    options={templateOptions}
                    searchable={false}
                  />
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  loading={templateDownloading}
                  loadingText={intl.formatMessage({
                    id: 'settings.spreadsheetTemplates.downloading',
                  })}
                  onClick={() => void handleDownloadTemplate()}
                >
                  <Download />
                  {intl.formatMessage({
                    id: 'project.materials.safetyInspection.spreadsheet.downloadTemplate',
                  })}
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label>
                {intl.formatMessage({
                  id: 'project.materials.safetyInspection.spreadsheet.defaultTypeLabel',
                })}
              </Label>
              <OptionSelect
                value={defaultInspectionTypeId}
                onChange={setDefaultInspectionTypeId}
                placeholder={intl.formatMessage({
                  id: 'project.materials.safetyInspection.allTypes',
                })}
                options={activeInspectionTypeOptions}
                canDeselect
              />
            </div>

            <div className="flex items-start justify-between gap-3 md:col-span-2">
              <div className="space-y-0.5">
                <Label htmlFor="safety-inspection-complete-switch">
                  {intl.formatMessage({
                    id: 'project.materials.safetyInspection.spreadsheet.completeModeLabel',
                  })}
                </Label>
                <p className="text-xs text-muted-foreground">
                  {intl.formatMessage({
                    id: 'project.materials.safetyInspection.spreadsheet.completeModeHelp',
                  })}
                </p>
              </div>
              <Switch
                id="safety-inspection-complete-switch"
                checked={completeImmediately}
                onCheckedChange={setCompleteImmediately}
              />
            </div>
          </div>

          <FileUploadContent
            ref={fileUploadRef}
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            maxFileSize={MAX_SPREADSHEET_FILE_BYTES}
            disabled={fileReading}
            isUploading={fileReading}
            showUploadButton={false}
            autoUpload
            dragActiveLabel={intl.formatMessage({
              id: 'project.materials.safetyInspection.spreadsheet.uploadFiles',
            })}
            dragHint={intl.formatMessage({
              id: 'project.materials.safetyInspection.spreadsheet.uploadHint',
            })}
            onUpload={handleReadFiles}
            onUploadError={(error) => setUploadError(getApiErrorMessage(error))}
          />

          {uploadError ? (
            <p role="alert" className="text-sm text-destructive">
              {uploadError}
            </p>
          ) : null}

          {sources.length > 0 ? (
            <ul className="divide-y rounded-md border border-border">
              {sources.map((source) => (
                <li
                  key={source.id}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <FileIcon
                      fileType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                      fileName={source.file.name}
                      alt=""
                      aria-hidden="true"
                      className="size-5 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {source.file.name}
                      </p>
                      {source.status === 'success' ? (
                        <p className="text-xs text-muted-foreground">
                          {source.entries.length} phiếu kiểm định hợp lệ được
                          nhận diện
                        </p>
                      ) : (
                        <p className="text-xs text-destructive">
                          {source.globalErrors.join(' ')}
                        </p>
                      )}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    mode="icon"
                    size="sm"
                    aria-label="Xóa tệp"
                    onClick={() => handleRemoveSource(source.id)}
                  >
                    <X className="size-4" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </StepperContent>

        <StepperContent
          value={2}
          className="flex min-h-0 flex-1 flex-col gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <div className="flex items-center gap-2">
              {validRows.length === previewRows.length ? (
                <CheckCircle2 className="size-4 text-[var(--color-success-accent,var(--color-green-600))]" />
              ) : (
                <AlertCircle className="size-4 text-warning" />
              )}
              <span className="font-medium text-foreground">
                {intl.formatMessage(
                  {
                    id: 'project.materials.safetyInspection.spreadsheet.validCount',
                  },
                  { valid: validRows.length, total: previewRows.length },
                )}
              </span>
            </div>
            {importing ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <LoaderCircle className="size-3.5 animate-spin" />
                <span>
                  {importProgress.processed}/{importProgress.total}
                </span>
              </div>
            ) : null}
          </div>

          {importing ? <Progress value={percent} /> : null}

          {outcomes ? (
            <div className="space-y-2 rounded-md border border-border bg-muted/30 p-3 text-sm">
              <p className="font-medium text-foreground">
                {intl.formatMessage(
                  {
                    id: 'project.materials.safetyInspection.spreadsheet.importSummary',
                  },
                  { success: successOutcomeCount, total: outcomes.length },
                )}
              </p>
              {errorOutcomes.length > 0 ? (
                <ul className="list-inside list-disc space-y-1 text-xs text-destructive">
                  {errorOutcomes.map((item) => (
                    <li key={item.rowId}>
                      {item.materialCode} ({item.sheetName}): {item.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          <DataGrid
            table={table}
            recordCount={previewRows.length}
            tableLayout={{ dense: true }}
          >
            <Card className="min-h-0 flex-1 overflow-hidden">
              <CardTable className="min-h-0 flex-1">
                <ScrollArea className="h-full">
                  <DataGridTable />
                  <ScrollBar orientation="horizontal" />
                </ScrollArea>
              </CardTable>
              <CardFooter className="justify-between">
                <DataGridPagination />
              </CardFooter>
            </Card>
          </DataGrid>
        </StepperContent>
      </Stepper>
    </SafetyInspectionSpreadsheetImportDialogShell>
  );
}
