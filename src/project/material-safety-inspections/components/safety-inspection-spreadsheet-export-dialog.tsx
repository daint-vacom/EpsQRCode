import { useEffect, useState } from 'react';
import { useMaterialGroupsQuery } from '@/project/material-groups/hooks/use-material-groups';
import { loadMaterials } from '@/project/materials/api/materials.api';
import type { Material } from '@/project/materials/model/material';
import { loadSpreadsheetTemplate } from '@/project/spreadsheets/api/spreadsheet-templates.api';
import {
  useSpreadsheetTemplateQuery,
  useSpreadsheetTemplatesQuery,
} from '@/project/spreadsheets/hooks/use-spreadsheet-templates';
import { LoaderCircle } from 'lucide-react';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/errors';
import {
  readXlsxFile,
  SpreadsheetError,
  type SpreadsheetWorkbook,
} from '@/lib/spreadsheets/xlsx';
import { useUser } from '@/providers/user-provider';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { OptionSelect, type SelectOption } from '@/components/ui/option-select';
import { Progress } from '@/components/ui/progress';
import {
  loadSafetyInspection,
  loadSafetyInspectionList,
} from '../api/safety-inspections.api';
import type {
  SafetyInspection,
  SafetyInspectionListFilters,
} from '../model/safety-inspection';
import { analyzeSafetyInspectionWorkbook } from '../spreadsheet/safety-inspection-spreadsheet-common';
import {
  exportSafetyInspectionsWorkbook,
  type SafetyInspectionExportRecord,
} from '../spreadsheet/safety-inspection-spreadsheet-export';
import { SafetyInspectionSpreadsheetExportDialogShell } from './safety-inspection-spreadsheet-export-dialog-shell.generated';

type ExportScope = 'filtered' | 'all';

export interface SafetyInspectionSingleExportTarget {
  inspection: SafetyInspection;
  material: Material | null;
  groupName?: string | null;
}

interface SafetyInspectionSpreadsheetExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filters?: Omit<SafetyInspectionListFilters, 'page' | 'pageSize'>;
  singleRecord?: SafetyInspectionSingleExportTarget;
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

async function fetchAllMaterialsMap(): Promise<Map<string, Material>> {
  const byId = new Map<string, Material>();
  let page = 1;
  while (true) {
    const result = await loadMaterials({ page, pageSize: 500 }, undefined, {
      resolveImages: false,
    });
    for (const item of result.items) {
      byId.set(item.id, item);
    }
    if (result.items.length === 0 || byId.size >= result.total) break;
    page += 1;
  }
  return byId;
}

async function fetchInspectionDetailsInBatches(
  ids: string[],
  onProgress: (done: number, total: number) => void,
): Promise<Map<string, SafetyInspection>> {
  const result = new Map<string, SafetyInspection>();
  const batchSize = 6;
  let processed = 0;
  for (let i = 0; i < ids.length; i += batchSize) {
    const batch = ids.slice(i, i + batchSize);
    const loaded = await Promise.all(
      batch.map((id) => loadSafetyInspection(id)),
    );
    for (const item of loaded) {
      if (item) result.set(item.id, item);
    }
    processed += batch.length;
    onProgress(processed, ids.length);
  }
  return result;
}

export function SafetyInspectionSpreadsheetExportDialog({
  open,
  onOpenChange,
  filters,
  singleRecord,
}: SafetyInspectionSpreadsheetExportDialogProps) {
  const intl = useIntl();
  const { hasPermission } = useUser();
  const canLoadSharedTemplate = hasPermission('files:file_manager:view');
  const templatesQuery = useSpreadsheetTemplatesQuery(
    'safetyInspectionExport',
    open && canLoadSharedTemplate,
  );
  const groupsQuery = useMaterialGroupsQuery(open);
  const templates = templatesQuery.data ?? [];

  const [scope, setScope] = useState<ExportScope>('filtered');
  const [templateSource, setTemplateSource] = useState<string>('default');
  const [customFile, setCustomFile] = useState<File | null>(null);
  const [customWorkbook, setCustomWorkbook] =
    useState<SpreadsheetWorkbook | null>(null);
  const [embedImages, setEmbedImages] = useState(true);
  const [fileLoading, setFileLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState({ processed: 0, total: 0 });
  const [error, setError] = useState('');

  const selectedTemplate =
    templates.find((t) => t.id === templateSource) ?? templates[0] ?? null;
  const effectiveTemplateSource =
    templateSource === 'custom'
      ? 'custom'
      : canLoadSharedTemplate
        ? (selectedTemplate?.id ?? 'bundled:safetyInspectionExport')
        : 'bundled:safetyInspectionExport';

  const selectedTemplateQuery = useSpreadsheetTemplateQuery(
    'safetyInspectionExport',
    effectiveTemplateSource === 'custom' ? null : effectiveTemplateSource,
    open,
  );

  useEffect(() => {
    if (!open) {
      setError('');
      setExporting(false);
      setProgress({ processed: 0, total: 0 });
      return;
    }
  }, [open]);

  const templateOptions: SelectOption[] = [
    ...(templates.length > 0
      ? templates.map((template) => ({
          value: template.id,
          label: template.isBundled
            ? `${template.fileName} · ${intl.formatMessage({ id: 'settings.spreadsheetTemplates.defaultTemplate' })}`
            : template.fileName,
        }))
      : [
          {
            value: 'bundled:safetyInspectionExport',
            label: intl.formatMessage({
              id: 'settings.spreadsheetTemplates.defaultTemplate',
            }),
          },
        ]),
    {
      value: 'custom',
      label: intl.formatMessage({
        id: 'project.materials.safetyInspection.spreadsheet.customTemplate',
      }),
    },
  ];

  const scopeOptions: SelectOption[] = [
    {
      value: 'filtered',
      label: intl.formatMessage({
        id: 'project.materials.safetyInspection.spreadsheet.filteredScope',
      }),
    },
    {
      value: 'all',
      label: intl.formatMessage({
        id: 'project.materials.safetyInspection.spreadsheet.allScope',
      }),
    },
  ];

  const handleCustomTemplate = async (file?: File) => {
    if (!file) return;
    setFileLoading(true);
    setError('');
    try {
      const wb = await readXlsxFile(file);
      const layouts = analyzeSafetyInspectionWorkbook(wb);
      if (layouts.length === 0) {
        throw new Error(
          'Biểu mẫu tải lên chưa có sheet checklist hoặc cột mapping hợp lệ.',
        );
      }
      setCustomFile(file);
      setCustomWorkbook(wb);
    } catch (err) {
      setCustomFile(null);
      setCustomWorkbook(null);
      setError(
        err instanceof SpreadsheetError
          ? intl.formatMessage({ id: err.message })
          : getApiErrorMessage(err),
      );
    } finally {
      setFileLoading(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    setError('');
    setProgress({ processed: 0, total: 0 });
    try {
      let sourceBlob: Blob;
      let wb: SpreadsheetWorkbook;
      if (effectiveTemplateSource === 'custom') {
        if (!customFile || !customWorkbook) {
          throw new Error('Vui lòng chọn tệp biểu mẫu Excel (.xlsx).');
        }
        sourceBlob = customFile;
        wb = customWorkbook;
      } else {
        const loaded =
          selectedTemplateQuery.data ??
          (await loadSpreadsheetTemplate(
            'safetyInspectionExport',
            effectiveTemplateSource,
          ));
        sourceBlob = loaded.sourceBlob;
        wb = loaded.workbook;
      }

      const groupNameById = new Map(
        (groupsQuery.data ?? []).map((group) => [group.id, group.name]),
      );

      let records: SafetyInspectionExportRecord[] = [];
      let fileName = 'phieu-kiem-dinh.xlsx';

      if (singleRecord) {
        const groupName =
          singleRecord.groupName ??
          (singleRecord.material?.modelSnapshot.groupId
            ? groupNameById.get(singleRecord.material.modelSnapshot.groupId)
            : null);
        records = [{ ...singleRecord, groupName }];
        const code =
          singleRecord.inspection.code ||
          singleRecord.material?.code ||
          singleRecord.inspection.id;
        fileName = `phieu-kiem-dinh-${code}.xlsx`;
      } else {
        const listFilterBase: SafetyInspectionListFilters =
          scope === 'filtered' ? { ...filters } : {};
        const listRows = [];
        let page = 1;
        while (true) {
          const res = await loadSafetyInspectionList({
            ...listFilterBase,
            page,
            pageSize: 200,
          });
          listRows.push(...res.items);
          if (res.items.length === 0 || listRows.length >= res.total) break;
          page += 1;
        }
        if (listRows.length === 0) {
          throw new Error('Không có phiếu kiểm định nào phù hợp để xuất.');
        }

        const [materialsById, detailsById] = await Promise.all([
          fetchAllMaterialsMap(),
          fetchInspectionDetailsInBatches(
            listRows.map((row) => row.id),
            (processed, total) => setProgress({ processed, total }),
          ),
        ]);

        records = listRows
          .map((row) => {
            const detail = detailsById.get(row.id);
            if (!detail) return null;
            const material = materialsById.get(row.materialId) ?? null;
            const groupName = material?.modelSnapshot.groupId
              ? (groupNameById.get(material.modelSnapshot.groupId) ?? null)
              : null;
            return {
              inspection: detail,
              material,
              groupName,
            };
          })
          .filter(
            (item): item is SafetyInspectionExportRecord => item !== null,
          );

        const dateStamp = new Date().toISOString().slice(0, 10);
        fileName =
          records.length === 1 && records[0]?.material?.code
            ? `phieu-kiem-dinh-${records[0].material.code}.xlsx`
            : `phieu-kiem-dinh-${dateStamp}.xlsx`;
      }

      const blob = await exportSafetyInspectionsWorkbook({
        sourceBlob,
        workbook: wb,
        records,
        embedImages,
      });

      downloadBlob(blob, fileName);
      toast.success(
        intl.formatMessage({
          id: 'project.materials.safetyInspection.spreadsheet.exportSuccess',
        }),
      );
      onOpenChange(false);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const templateLoading =
    effectiveTemplateSource !== 'custom' && selectedTemplateQuery.isPending;
  const percent =
    progress.total > 0
      ? Math.min(100, Math.round((progress.processed / progress.total) * 100))
      : 0;

  return (
    <SafetyInspectionSpreadsheetExportDialogShell
      open={open}
      onOpenChange={onOpenChange}
      onExport={() => void handleExport()}
      isExporting={exporting}
      exportDisabled={
        exporting ||
        fileLoading ||
        templateLoading ||
        (effectiveTemplateSource === 'custom' && !customWorkbook)
      }
    >
      <div className="space-y-4">
        {!singleRecord ? (
          <div className="space-y-1.5">
            <Label>
              {intl.formatMessage({
                id: 'project.materials.safetyInspection.spreadsheet.exportScope',
              })}
            </Label>
            <OptionSelect
              value={scope}
              onChange={(val) => setScope(val as ExportScope)}
              options={scopeOptions}
              searchable={false}
            />
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label>
            {intl.formatMessage({
              id: 'project.materials.safetyInspection.spreadsheet.templateLabel',
            })}
          </Label>
          <OptionSelect
            value={effectiveTemplateSource}
            onChange={(val) => {
              setTemplateSource(val);
              setError('');
            }}
            options={templateOptions}
            searchable={false}
          />
          {templateLoading ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <LoaderCircle className="size-3.5 animate-spin" />
              {intl.formatMessage({ id: 'common.state.loading' })}
            </p>
          ) : null}
        </div>

        {effectiveTemplateSource === 'custom' ? (
          <div className="space-y-1.5">
            <Label htmlFor="safety-inspection-custom-export-template">
              {intl.formatMessage({
                id: 'project.materials.safetyInspection.spreadsheet.chooseTemplateFile',
              })}
            </Label>
            <Input
              id="safety-inspection-custom-export-template"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              disabled={fileLoading || exporting}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = '';
                void handleCustomTemplate(file);
              }}
            />
            {customFile ? (
              <p className="text-xs text-muted-foreground">{customFile.name}</p>
            ) : null}
          </div>
        ) : null}

        <label className="flex items-center gap-2.5 text-sm text-foreground">
          <Checkbox
            checked={embedImages}
            onCheckedChange={(checked) => setEmbedImages(checked === true)}
          />
          <span>
            {intl.formatMessage({
              id: 'project.materials.safetyInspection.spreadsheet.embedImages',
            })}
          </span>
        </label>

        {exporting && progress.total > 0 ? (
          <div className="space-y-1.5">
            <Progress value={percent} />
            <p className="text-xs text-muted-foreground">
              {progress.processed}/{progress.total}
            </p>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    </SafetyInspectionSpreadsheetExportDialogShell>
  );
}
