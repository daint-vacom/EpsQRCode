import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ROUTES } from '@/constants/routes';
import { useMaterialGroupsQuery } from '@/project/material-groups/hooks/use-material-groups';
import { MaterialSelectionDialog } from '@/project/materials/components/material-selection-dialog';
import { useMaterialsByIdsQuery } from '@/project/materials/hooks/use-materials';
import type { Material } from '@/project/materials/model/material';
import { MATERIAL_PERMISSION_CODES } from '@/project/materials/model/material-permissions';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  Printer,
  RefreshCw,
  RotateCcw,
  Wifi,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { useIntl } from 'react-intl';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { env } from '@/config/env';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { getApiErrorMessage } from '@/lib/errors';
import { navigateBackOrFallback } from '@/lib/navigation';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { NumericInput } from '@/components/ui/inputs/numeric-input';
import { SearchInput } from '@/components/ui/inputs/search-input';
import { Label } from '@/components/ui/label';
import { PageLoading } from '@/components/ui/loading';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SelectOptionContent } from '@/components/ui/select-option-content';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useDetailEntryLayoutHeader } from '@/components/layouts/detail-entry-layout';
import { createMaterialLabelLbxSignedUrl } from '../api/material-label-templates.api';
import {
  executePrintAgentBatch,
  fetchPrintAgentHealth,
  fetchPrintAgentPrinters,
  triggerPrintAgentWake,
  type PrintAgentHealth,
  type PrintAgentJobSnapshot,
  type PrintAgentPrinter,
} from '../api/print-agent.api';
import { MaterialLabelTemplateSelect } from '../components/material-label-template-select';
import {
  useMaterialLabelTemplatePreferencesQuery,
  useMaterialLabelTemplatesQuery,
  useSaveMaterialLabelTemplatePreferencesMutation,
} from '../hooks/use-material-label-templates';
import type {
  LabelCutMode,
  PrintBatchItemStatus,
} from '../model/material-label-template';
import { renderMaterialLabelSvg } from '../utils/lbx-preview-svg';
import {
  getTemplateBoundFieldMessageIds,
  resolveLabelTemplateRecommendation,
  resolvePrintPayloadFields,
  templateHasLabelNoteBinding,
} from '../utils/material-label-bindings';
import {
  getMaterialLabelSelectionKey,
  MATERIAL_LABEL_SELECTION_STATE_KEY,
  readMaterialLabelSelection,
  storeMaterialLabelSelection,
} from '../utils/material-label-print-selection';

type AgentConnectionState = 'checking' | 'connected' | 'disconnected';

export function MaterialLabelPrintPage() {
  const intl = useIntl();
  const navigate = useNavigate();
  const location = useLocation();
  const { hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const canView = hasPermission(MATERIAL_PERMISSION_CODES.view);
  const materialSelectionKey = getMaterialLabelSelectionKey(location.state);
  const requestedTemplateId =
    location.state &&
    typeof location.state === 'object' &&
    'templateId' in location.state &&
    typeof (location.state as { templateId?: unknown }).templateId === 'string'
      ? (location.state as { templateId: string }).templateId
      : '';
  const [materialIds, setMaterialIds] = useState(() =>
    readMaterialLabelSelection(materialSelectionKey),
  );
  const materialIdsKey = materialIds.join(',');

  const updateMaterialSelection = useCallback(
    (nextIds: readonly string[]) => {
      const uniqueIds = [...new Set(nextIds.filter(Boolean))];
      const selectionKey = storeMaterialLabelSelection(
        uniqueIds,
        materialSelectionKey,
      );
      setMaterialIds(uniqueIds);
      navigate(location.pathname, {
        replace: true,
        state: { [MATERIAL_LABEL_SELECTION_STATE_KEY]: selectionKey },
      });
    },
    [location.pathname, materialSelectionKey, navigate],
  );

  const materialQueries = useMaterialsByIdsQuery(
    materialIds,
    canView && !isPermissionsPending,
  );
  const templatesQuery = useMaterialLabelTemplatesQuery(
    canView && !isPermissionsPending,
  );
  const groupsQuery = useMaterialGroupsQuery(canView && !isPermissionsPending);
  const preferencesQuery = useMaterialLabelTemplatePreferencesQuery(
    materialIds,
    canView && !isPermissionsPending,
  );
  const savePreferencesMutation =
    useSaveMaterialLabelTemplatePreferencesMutation();
  const savePreferences = savePreferencesMutation.mutateAsync;

  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [labelNotes, setLabelNotes] = useState<Record<string, string>>({});
  const [defaultCopiesPerMaterial, setDefaultCopiesPerMaterial] = useState(1);
  const [copiesByMaterialId, setCopiesByMaterialId] = useState<
    Record<string, number>
  >({});
  const [labelSvgs, setLabelSvgs] = useState<Record<string, string>>({});
  const [isMaterialSelectionOpen, setIsMaterialSelectionOpen] = useState(false);
  const [materialSearch, setMaterialSearch] = useState('');
  const [materialPageIndex, setMaterialPageIndex] = useState(0);
  const [previewListSize, setPreviewListSize] = useState({
    width: 0,
    height: 0,
    cardHeight: 0,
  });
  const [previewListElement, setPreviewListElement] =
    useState<HTMLDivElement | null>(null);
  const [previewGridElement, setPreviewGridElement] =
    useState<HTMLDivElement | null>(null);
  const [previewCardElement, setPreviewCardElement] =
    useState<HTMLDivElement | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [renderError, setRenderError] = useState<unknown>(null);
  const [renderNonce, setRenderNonce] = useState(0);

  // Print Agent state
  const [agentState, setAgentState] =
    useState<AgentConnectionState>('checking');
  const [agentHealth, setAgentHealth] = useState<PrintAgentHealth | null>(null);
  const [agentPrinters, setAgentPrinters] = useState<PrintAgentPrinter[]>([]);
  const [selectedPrinterName, setSelectedPrinterName] = useState('');
  const [cutMode, setCutMode] = useState<LabelCutMode>('half-cut-chain');
  const [cutAtEnd, setCutAtEnd] = useState(true);
  const [isPrintingBatch, setIsPrintingBatch] = useState(false);
  const [batchSnapshot, setBatchSnapshot] =
    useState<PrintAgentJobSnapshot | null>(null);

  const materialDataKey = materialQueries
    .map((query) => query.dataUpdatedAt)
    .join(',');
  const materialQueriesRef = useRef(materialQueries);
  materialQueriesRef.current = materialQueries;
  const materials = useMemo(() => {
    const expectedCount = materialIdsKey ? materialIdsKey.split(',').length : 0;
    const queryMarkers = materialDataKey ? materialDataKey.split(',') : [];
    const currentQueries = materialQueriesRef.current;
    if (
      currentQueries.length !== expectedCount ||
      queryMarkers.length !== expectedCount
    ) {
      return [];
    }
    return currentQueries
      .map((query) => query.data)
      .filter((material): material is Material => Boolean(material));
  }, [materialDataKey, materialIdsKey]);

  const activeTemplates = useMemo(
    () => (templatesQuery.data ?? []).filter((template) => template.isActive),
    [templatesQuery.data],
  );
  const selectedTemplate = activeTemplates.find(
    (template) => template.id === selectedTemplateId,
  );
  const expectedTapeWidthMm =
    selectedTemplate?.tapeWidthMm ?? selectedTemplate?.heightMm ?? null;

  const refreshAgentStatus = useCallback(async () => {
    setAgentState('checking');
    try {
      const health = await fetchPrintAgentHealth();
      const printers = (await fetchPrintAgentPrinters()).filter(
        (printer) => printer.isBrother,
      );
      setAgentHealth(health);
      setAgentPrinters(printers);
      setAgentState('connected');
      setSelectedPrinterName((current) => {
        if (current && printers.some((printer) => printer.name === current)) {
          return current;
        }
        const preferred =
          printers.find((printer) => printer.isOnline) ??
          printers.find((printer) => printer.isDefault) ??
          printers[0];
        return preferred?.name ?? '';
      });
    } catch {
      setAgentHealth(null);
      setAgentPrinters([]);
      setAgentState('disconnected');
    }
  }, []);

  useEffect(() => {
    void refreshAgentStatus();
  }, [refreshAgentStatus]);

  useEffect(() => {
    if (
      selectedPrinterName &&
      agentPrinters.some((printer) => printer.name === selectedPrinterName)
    ) {
      return;
    }
    setSelectedPrinterName(agentPrinters[0]?.name ?? '');
  }, [agentPrinters, selectedPrinterName]);

  const selectedPrinter = useMemo(
    () =>
      agentPrinters.find((printer) => printer.name === selectedPrinterName) ??
      null,
    [agentPrinters, selectedPrinterName],
  );

  const hasTapeMismatch = Boolean(
    selectedPrinter?.mediaWidthMm &&
    expectedTapeWidthMm &&
    Math.abs(selectedPrinter.mediaWidthMm - expectedTapeWidthMm) > 1,
  );

  const hasLabelNoteInput = useMemo(
    () => templateHasLabelNoteBinding(selectedTemplate),
    [selectedTemplate],
  );
  const selectedTemplateFields = useMemo(
    () =>
      getTemplateBoundFieldMessageIds(selectedTemplate).map((id) =>
        intl.formatMessage({ id }),
      ),
    [intl, selectedTemplate],
  );

  const filteredMaterials = useMemo(() => {
    const query = materialSearch.trim().toLocaleLowerCase();
    if (!query) return materials;
    return materials.filter((material) =>
      [
        material.code,
        material.nameOverride,
        material.modelSnapshot.code,
        material.modelSnapshot.name,
        material.serialNumber,
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase()
        .includes(query),
    );
  }, [materialSearch, materials]);

  const materialCardColumns =
    previewListSize.width >= 1080 ? 3 : previewListSize.width >= 600 ? 2 : 1;
  const previewRows =
    previewListSize.height > 0 && previewListSize.cardHeight > 0
      ? Math.max(
          1,
          Math.floor(
            (previewListSize.height + 12) / (previewListSize.cardHeight + 12),
          ),
        )
      : 1;
  const materialPageSize = Math.max(1, materialCardColumns * previewRows);
  const materialPageCount = Math.max(
    1,
    Math.ceil(filteredMaterials.length / materialPageSize),
  );
  const currentMaterialPage = Math.min(
    materialPageIndex,
    materialPageCount - 1,
  );
  const visibleMaterials = filteredMaterials.slice(
    currentMaterialPage * materialPageSize,
    (currentMaterialPage + 1) * materialPageSize,
  );
  const firstVisibleMaterialId = visibleMaterials[0]?.id;

  useEffect(() => {
    const viewport = previewListElement;
    if (!viewport) return;
    const measure = () => {
      const next = {
        width: viewport.clientWidth,
        height: viewport.clientHeight,
        cardHeight: previewCardElement?.getBoundingClientRect().height ?? 0,
      };
      setPreviewListSize((current) =>
        current.width === next.width &&
        current.height === next.height &&
        current.cardHeight === next.cardHeight
          ? current
          : next,
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    if (previewGridElement) observer.observe(previewGridElement);
    if (previewCardElement) observer.observe(previewCardElement);
    measure();
    return () => observer.disconnect();
  }, [
    firstVisibleMaterialId,
    hasLabelNoteInput,
    previewCardElement,
    previewGridElement,
    previewListElement,
    selectedTemplate?.id,
  ]);

  useEffect(() => {
    setMaterialIds(readMaterialLabelSelection(materialSelectionKey));
  }, [materialSelectionKey]);

  useEffect(() => {
    setMaterialPageIndex(0);
    setBatchSnapshot(null);
    const selectedIds = new Set(
      materialIdsKey ? materialIdsKey.split(',') : [],
    );
    setLabelNotes((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([id]) => selectedIds.has(id)),
      ),
    );
    setCopiesByMaterialId((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([id]) => selectedIds.has(id)),
      ),
    );
  }, [materialIdsKey]);

  useEffect(() => {
    setMaterialPageIndex(0);
  }, [materialSearch, materialPageSize]);

  const preferenceByMaterial = useMemo(
    () =>
      new Map(
        (preferencesQuery.data ?? []).map((preference) => [
          preference.materialId,
          preference.templateId,
        ]),
      ),
    [preferencesQuery.data],
  );
  const labelRecommendation = useMemo(
    () =>
      resolveLabelTemplateRecommendation(
        materials,
        groupsQuery.data ?? [],
        activeTemplates,
        preferenceByMaterial,
      ),
    [activeTemplates, groupsQuery.data, materials, preferenceByMaterial],
  );

  useEffect(() => {
    if (
      selectedTemplateId &&
      activeTemplates.some((item) => item.id === selectedTemplateId)
    ) {
      return;
    }
    if (
      activeTemplates.length === 0 ||
      preferencesQuery.isPending ||
      groupsQuery.isPending
    ) {
      return;
    }
    if (
      requestedTemplateId &&
      activeTemplates.some((item) => item.id === requestedTemplateId)
    ) {
      setSelectedTemplateId(requestedTemplateId);
      return;
    }
    setSelectedTemplateId(labelRecommendation.defaultTemplateId);
  }, [
    activeTemplates,
    groupsQuery.isPending,
    labelRecommendation.defaultTemplateId,
    preferencesQuery.isPending,
    requestedTemplateId,
    selectedTemplateId,
  ]);

  useEffect(() => {
    if (!selectedTemplate || materials.length === 0) {
      setLabelSvgs({});
      setIsRendering(false);
      return;
    }
    let cancelled = false;
    setIsRendering(true);
    setLabelSvgs({});
    setRenderError(null);
    void Promise.all(
      materials.map(
        async (material) =>
          [
            material.id,
            await renderMaterialLabelSvg(
              selectedTemplate,
              material,
              labelNotes[material.id] ?? '',
            ),
          ] as const,
      ),
    )
      .then((entries) => {
        if (!cancelled) setLabelSvgs(Object.fromEntries(entries));
      })
      .catch((error: unknown) => {
        if (!cancelled) setRenderError(error);
      })
      .finally(() => {
        if (!cancelled) setIsRendering(false);
      });
    return () => {
      cancelled = true;
    };
  }, [labelNotes, materials, renderNonce, selectedTemplate]);

  const totalLabelCopies = useMemo(
    () =>
      materials.reduce(
        (sum, material) =>
          sum +
          Math.max(
            1,
            copiesByMaterialId[material.id] ?? defaultCopiesPerMaterial,
          ),
        0,
      ),
    [copiesByMaterialId, defaultCopiesPerMaterial, materials],
  );

  const statusByMaterialId = useMemo(() => {
    const map = new Map<
      string,
      { status: PrintBatchItemStatus; error?: string | null }
    >();
    for (const item of batchSnapshot?.items ?? []) {
      map.set(item.materialId, { status: item.status, error: item.error });
    }
    return map;
  }, [batchSnapshot]);

  const failedMaterials = useMemo(
    () =>
      materials.filter(
        (material) => statusByMaterialId.get(material.id)?.status === 'failed',
      ),
    [materials, statusByMaterialId],
  );

  const materialError = materialQueries.find((query) => query.isError)?.error;
  const isLoading =
    isPermissionsPending ||
    (canView &&
      (materialQueries.some((query) => query.isPending) ||
        templatesQuery.isPending ||
        (!selectedTemplateId &&
          materialIds.length > 0 &&
          preferencesQuery.isPending)));

  const isTemplateMissingLbx = Boolean(
    selectedTemplate && !selectedTemplate.lbxStoragePath,
  );
  const canExecutePrint =
    Boolean(selectedTemplate) &&
    materials.length > 0 &&
    !isRendering &&
    !isPrintingBatch &&
    !savePreferencesMutation.isPending &&
    Boolean(selectedPrinterName) &&
    agentState === 'connected' &&
    !isTemplateMissingLbx;

  const runBatchPrint = useCallback(
    async (targetMaterials: readonly Material[]) => {
      if (
        !selectedTemplate ||
        targetMaterials.length === 0 ||
        !selectedPrinterName
      ) {
        return;
      }

      setIsPrintingBatch(true);
      try {
        let downloadUrl: string | null = null;
        if (selectedTemplate.lbxStoragePath) {
          downloadUrl = await createMaterialLabelLbxSignedUrl(
            selectedTemplate.lbxStoragePath,
            600,
          );
        }

        const requestPayload = {
          printerName: selectedPrinterName,
          cutMode,
          cutAtEnd: cutMode === 'auto-cut' ? true : cutAtEnd,
          expectedTapeWidthMm,
          template: {
            id: selectedTemplate.id,
            fileName:
              selectedTemplate.lbxFileName ?? `${selectedTemplate.name}.lbx`,
            fileHash: selectedTemplate.lbxFileHash ?? selectedTemplate.id,
            downloadUrl,
          },
          items: targetMaterials.map((material) => {
            const { textFields, barcodeFields } = resolvePrintPayloadFields(
              selectedTemplate.lbxSchema.mappings,
              material,
              labelNotes[material.id] ?? '',
            );
            return {
              itemId: `${material.id}-${Date.now()}`,
              materialId: material.id,
              materialCode: material.code,
              materialName:
                material.nameOverride?.trim() || material.modelSnapshot.name,
              copies: Math.max(
                1,
                copiesByMaterialId[material.id] ?? defaultCopiesPerMaterial,
              ),
              textFields,
              barcodeFields,
            };
          }),
        };

        const finalSnapshot = await executePrintAgentBatch(
          requestPayload,
          setBatchSnapshot,
        );

        const printedIds = finalSnapshot.items
          .filter((item) => item.status === 'printed')
          .map((item) => item.materialId);

        if (printedIds.length > 0) {
          const printedPreviews = Object.fromEntries(
            printedIds
              .map((id) => [id, labelSvgs[id]] as const)
              .filter((entry): entry is [string, string] => Boolean(entry[1])),
          );
          await savePreferences({
            materialIds: printedIds,
            template: selectedTemplate,
            previews: printedPreviews,
          });
        }

        if (finalSnapshot.failedItems > 0) {
          toast.error(
            intl.formatMessage(
              { id: 'project.materialLabels.toasts.batchPartialError' },
              {
                printed: finalSnapshot.printedItems,
                total: finalSnapshot.totalItems,
                failed: finalSnapshot.failedItems,
              },
            ),
          );
        } else {
          toast.success(
            intl.formatMessage(
              { id: 'project.materialLabels.toasts.batchCompleted' },
              {
                printed: finalSnapshot.printedItems,
                total: finalSnapshot.totalItems,
              },
            ),
          );
        }
      } catch (error) {
        toast.error(getApiErrorMessage(error));
      } finally {
        setIsPrintingBatch(false);
      }
    },
    [
      copiesByMaterialId,
      cutAtEnd,
      cutMode,
      defaultCopiesPerMaterial,
      expectedTapeWidthMm,
      intl,
      labelNotes,
      labelSvgs,
      savePreferences,
      selectedPrinterName,
      selectedTemplate,
    ],
  );

  const header = useMemo(
    () => ({
      title: intl.formatMessage({
        id: 'project.materialLabels.page.printTitle',
      }),
      icon: PROJECT_FEATURE_ICONS.materialLabelTemplates,
      showBackButton: true,
      backLabel: intl.formatMessage({
        id: 'project.materials.actions.back',
      }),
      onBack: () => navigateBackOrFallback(navigate, ROUTES.PROJECT.MATERIALS),
      actions: (
        <Button asChild variant="outline" size="md">
          <a
            href={env.printAgentDownloadUrl}
            download="Setup_EpsQRCodePrinterPlugin.exe"
          >
            <Download />
            {intl.formatMessage({
              id: 'project.materialLabels.actions.downloadPlugin',
            })}
          </a>
        </Button>
      ),
    }),
    [intl, navigate],
  );
  useDetailEntryLayoutHeader(header);

  const progressPercent =
    batchSnapshot && batchSnapshot.totalItems > 0
      ? Math.round(
          ((batchSnapshot.printedItems + batchSnapshot.failedItems) /
            batchSnapshot.totalItems) *
            100,
        )
      : 0;

  return (
    <div className="flex h-full min-h-0 flex-col gap-admin-page-section p-4 lg:p-5">
      <div className="min-h-0 flex-1 overflow-auto">
        {!isPermissionsPending && !canView ? (
          <ErrorState
            title={intl.formatMessage({
              id: 'project.materialLabels.errors.permission',
            })}
            description={intl.formatMessage({
              id: 'project.materialLabels.errors.permission',
            })}
          />
        ) : materialError ? (
          <ErrorState
            title={intl.formatMessage({
              id: 'project.materialLabels.errors.loadTitle',
            })}
            description={getApiErrorMessage(materialError)}
            onRetry={() =>
              materialQueries.forEach((query) => void query.refetch())
            }
          />
        ) : templatesQuery.isError || preferencesQuery.isError ? (
          <ErrorState
            title={intl.formatMessage({
              id: 'project.materialLabels.errors.loadTitle',
            })}
            description={getApiErrorMessage(
              templatesQuery.error ?? preferencesQuery.error,
            )}
            onRetry={() => {
              void templatesQuery.refetch();
              void preferencesQuery.refetch();
            }}
          />
        ) : isLoading ? (
          <PageLoading
            label={intl.formatMessage({
              id: 'common.state.loading',
            })}
          />
        ) : renderError ? (
          <ErrorState
            title={intl.formatMessage({
              id: 'project.materialLabels.errors.loadTitle',
            })}
            description={getApiErrorMessage(renderError)}
            onRetry={() => setRenderNonce((current) => current + 1)}
          />
        ) : (
          <div className="grid min-h-0 gap-4 lg:h-full lg:grid-cols-[minmax(20rem,26rem)_minmax(0,1fr)]">
            <Card className="flex min-h-0 flex-col">
              <CardContent className="flex flex-1 flex-col gap-4 overflow-auto p-4">
                <div className="flex items-center gap-3 rounded-lg border border-admin-primary-foam bg-admin-primary-foam/40 px-4 py-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-admin-primary text-white">
                    <Boxes className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">
                      {intl.formatMessage({
                        id: 'project.materialLabels.print.selectedMaterials',
                      })}
                    </p>
                    <p className="text-2xl font-semibold leading-tight text-admin-primary">
                      {materials.length}
                    </p>
                  </div>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        mode="icon"
                        size="icon"
                        aria-label={intl.formatMessage({
                          id: 'project.materialLabels.actions.chooseMaterials',
                        })}
                        onClick={() => setIsMaterialSelectionOpen(true)}
                      >
                        <RefreshCw />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {intl.formatMessage({
                        id: 'project.materialLabels.actions.chooseMaterials',
                      })}
                    </TooltipContent>
                  </Tooltip>
                </div>

                {/* Template selection */}
                <div className="space-y-3">
                  <div className="grid gap-2 sm:grid-cols-[8.75rem_minmax(0,1fr)] sm:items-center">
                    <Label htmlFor="material-label-copies-per-material">
                      {intl.formatMessage({
                        id: 'project.materialLabels.print.copiesPerMaterial',
                      })}
                    </Label>
                    <NumericInput
                      id="material-label-copies-per-material"
                      appearance="stepper"
                      min={1}
                      max={99}
                      step={1}
                      decimalScale={0}
                      disabled={isPrintingBatch}
                      value={defaultCopiesPerMaterial}
                      onValueChange={(nextValue) => {
                        const normalized = Math.max(
                          1,
                          Math.min(99, Math.round(nextValue ?? 1)),
                        );
                        setDefaultCopiesPerMaterial(normalized);
                        setCopiesByMaterialId({});
                      }}
                    />
                  </div>
                  <div className="grid gap-2 sm:grid-cols-[8.75rem_minmax(0,1fr)] sm:items-center">
                    <Label>
                      {intl.formatMessage({
                        id: 'project.materialLabels.fields.template',
                      })}
                    </Label>
                    <MaterialLabelTemplateSelect
                      ariaLabel={intl.formatMessage({
                        id: 'project.materialLabels.fields.template',
                      })}
                      value={selectedTemplateId}
                      sourceMode="options"
                      templates={activeTemplates}
                      recommendedTemplateIds={
                        labelRecommendation.recommendedTemplateIds
                      }
                      onChange={setSelectedTemplateId}
                      disabled={activeTemplates.length === 0 || isPrintingBatch}
                    />
                  </div>
                  <div className="grid gap-2 sm:grid-cols-[8.75rem_minmax(0,1fr)] sm:items-start">
                    <Label className="sm:pt-0.5">
                      {intl.formatMessage({
                        id: 'project.materialLabels.print.displayedInformation',
                      })}
                    </Label>
                    <div className="flex min-w-0 flex-wrap gap-1.5">
                      {selectedTemplate ? (
                        <>
                          <Badge variant="secondary" size="md">
                            {`${selectedTemplate.widthMm} × ${selectedTemplate.heightMm} mm`}
                          </Badge>
                          {selectedTemplateFields.map((field) => (
                            <Badge key={field} variant="secondary" size="md">
                              {field}
                            </Badge>
                          ))}
                        </>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}
                    </div>
                  </div>
                </div>

                {isTemplateMissingLbx ? (
                  <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-xs text-foreground">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
                    <span>
                      {intl.formatMessage({
                        id: 'project.materialLabels.print.missingLbxWarning',
                      })}
                    </span>
                  </div>
                ) : null}

                {/* Print Agent Connection */}
                <div className="space-y-3 border-t pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">
                      {intl.formatMessage({
                        id: 'project.materialLabels.print.agentSectionTitle',
                      })}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            mode="icon"
                            size="sm"
                            disabled={
                              agentState === 'checking' || isPrintingBatch
                            }
                            aria-label={intl.formatMessage({
                              id: 'project.materialLabels.actions.refreshAgent',
                            })}
                            onClick={() => void refreshAgentStatus()}
                          >
                            <RefreshCw
                              className={`size-3.5 ${agentState === 'checking' ? 'animate-spin' : ''}`}
                            />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          {intl.formatMessage({
                            id: 'project.materialLabels.actions.refreshAgent',
                          })}
                        </TooltipContent>
                      </Tooltip>
                      {agentState === 'connected' ? (
                        <Badge variant="success" size="sm">
                          <Wifi className="mr-1 size-3" />
                          {intl.formatMessage({
                            id: 'project.materialLabels.print.agentConnected',
                          })}
                        </Badge>
                      ) : agentState === 'checking' ? (
                        <Badge variant="secondary" size="sm">
                          <Loader2 className="mr-1 size-3 animate-spin" />
                          {intl.formatMessage({
                            id: 'project.materialLabels.print.agentChecking',
                          })}
                        </Badge>
                      ) : (
                        <Badge
                          variant="destructive"
                          appearance="light"
                          size="sm"
                        >
                          <WifiOff className="mr-1 size-3" />
                          {intl.formatMessage({
                            id: 'project.materialLabels.print.agentDisconnected',
                          })}
                        </Badge>
                      )}
                    </div>
                  </div>

                  {agentState === 'disconnected' ? (
                    <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
                      <p>
                        {intl.formatMessage({
                          id: 'project.materialLabels.print.agentOfflineHint',
                        })}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button asChild variant="primary" size="sm">
                          <a
                            href={env.printAgentDownloadUrl}
                            download="Setup_EpsQRCodePrinterPlugin.exe"
                          >
                            <Download className="size-3.5" />
                            {intl.formatMessage({
                              id: 'project.materialLabels.actions.downloadPluginShort',
                            })}
                          </a>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => triggerPrintAgentWake()}
                        >
                          <ExternalLink className="size-3.5" />
                          {intl.formatMessage({
                            id: 'project.materialLabels.actions.wakeAgent',
                          })}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void refreshAgentStatus()}
                        >
                          <RefreshCw className="size-3.5" />
                          {intl.formatMessage({
                            id: 'project.materialLabels.actions.refreshAgent',
                          })}
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {agentState === 'connected' ? (
                    <>
                      {agentHealth && !agentHealth.bpacAvailable ? (
                        <div className="flex items-start gap-2 rounded-md border border-warning/40 bg-warning/10 p-3 text-xs text-foreground">
                          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
                          <span>
                            {intl.formatMessage({
                              id: 'project.materialLabels.print.bpacMissingWarning',
                            })}
                          </span>
                        </div>
                      ) : null}

                      <div className="grid gap-2 sm:grid-cols-[8.75rem_minmax(0,1fr)] sm:items-center">
                        <Label>
                          {intl.formatMessage({
                            id: 'project.materialLabels.print.printer',
                          })}
                        </Label>
                        {agentPrinters.length > 0 ? (
                          <Select
                            value={selectedPrinterName}
                            disabled={isPrintingBatch}
                            onValueChange={setSelectedPrinterName}
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {agentPrinters.map((printer) => (
                                <SelectItem
                                  key={printer.name}
                                  value={printer.name}
                                >
                                  {printer.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {intl.formatMessage({
                              id: 'project.materialLabels.print.noPrinters',
                            })}
                          </span>
                        )}
                      </div>

                      {selectedPrinter?.mediaWidthMm ? (
                        <div className="grid gap-2 sm:grid-cols-[8rem_minmax(0,1fr)] sm:items-center">
                          <span className="text-xs text-muted-foreground">
                            {agentHealth?.engine === 'bpac' ? 'b-PAC' : ''}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {intl.formatMessage(
                              {
                                id: 'project.materialLabels.print.installedTape',
                              },
                              { width: selectedPrinter.mediaWidthMm },
                            )}
                          </span>
                        </div>
                      ) : null}

                      {hasTapeMismatch &&
                      selectedPrinter?.mediaWidthMm &&
                      expectedTapeWidthMm ? (
                        <div className="flex items-start gap-2 rounded-md border border-warning/50 bg-warning/10 p-3 text-xs">
                          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
                          <div className="space-y-0.5">
                            <p className="font-semibold text-foreground">
                              {intl.formatMessage({
                                id: 'project.materialLabels.print.tapeMismatchTitle',
                              })}
                            </p>
                            <p className="text-muted-foreground">
                              {intl.formatMessage(
                                {
                                  id: 'project.materialLabels.print.tapeMismatchDescription',
                                },
                                {
                                  expected: expectedTapeWidthMm,
                                  actual: selectedPrinter.mediaWidthMm,
                                },
                              )}
                            </p>
                          </div>
                        </div>
                      ) : null}

                      <div className="grid gap-2 sm:grid-cols-[8.75rem_minmax(0,1fr)] sm:items-center">
                        <Label>
                          {intl.formatMessage({
                            id: 'project.materialLabels.print.cutMode',
                          })}
                        </Label>
                        <Select
                          value={cutMode}
                          disabled={isPrintingBatch}
                          onValueChange={(value) =>
                            setCutMode(value as LabelCutMode)
                          }
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="half-cut-chain">
                              {intl.formatMessage({
                                id: 'project.materialLabels.print.cutModeHalfCutChain',
                              })}
                            </SelectItem>
                            <SelectItem value="auto-cut">
                              {intl.formatMessage({
                                id: 'project.materialLabels.print.cutModeAutoCut',
                              })}
                            </SelectItem>
                            <SelectItem value="chain-only">
                              {intl.formatMessage({
                                id: 'project.materialLabels.print.cutModeChainOnly',
                              })}
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-[8.75rem_minmax(0,1fr)] sm:items-center">
                        <Label
                          htmlFor="material-label-print-cut-at-end"
                          className="cursor-pointer"
                        >
                          {intl.formatMessage({
                            id: 'project.materialLabels.print.cutAtEnd',
                          })}
                        </Label>
                        <div className="flex items-center">
                          <Checkbox
                            id="material-label-print-cut-at-end"
                            checked={cutMode === 'auto-cut' ? true : cutAtEnd}
                            disabled={isPrintingBatch || cutMode === 'auto-cut'}
                            onCheckedChange={(checked) =>
                              setCutAtEnd(checked === true)
                            }
                          />
                        </div>
                      </div>
                    </>
                  ) : null}
                </div>

                {/* Batch progress */}
                {batchSnapshot ? (
                  <div className="space-y-2 rounded-md border bg-muted/30 p-3">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span>
                        {intl.formatMessage({
                          id: 'project.materialLabels.print.progressTitle',
                        })}
                      </span>
                      <span className="tabular-nums">{progressPercent}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full transition-all ${
                          batchSnapshot.failedItems > 0
                            ? 'bg-warning'
                            : 'bg-admin-primary'
                        }`}
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {intl.formatMessage(
                        { id: 'project.materialLabels.print.progressSummary' },
                        {
                          printed: batchSnapshot.printedItems,
                          total: batchSnapshot.totalItems,
                          failed: batchSnapshot.failedItems,
                        },
                      )}
                    </p>
                  </div>
                ) : null}

                {activeTemplates.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {intl.formatMessage({
                      id: 'project.materialLabels.errors.noActiveTemplate',
                    })}
                  </p>
                ) : null}

                <div className="mt-auto space-y-2 border-t pt-4">
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    className="w-full"
                    disabled={!canExecutePrint}
                    loading={
                      isPrintingBatch || savePreferencesMutation.isPending
                    }
                    loadingText={intl.formatMessage({
                      id: 'project.materialLabels.actions.printing',
                    })}
                    onClick={() => void runBatchPrint(materials)}
                  >
                    <Printer />
                    {totalLabelCopies > 0
                      ? intl.formatMessage(
                          {
                            id: 'project.materialLabels.actions.startPrintWithCount',
                          },
                          { count: totalLabelCopies },
                        )
                      : intl.formatMessage({
                          id: 'project.materialLabels.actions.startPrint',
                        })}
                  </Button>

                  {failedMaterials.length > 0 && !isPrintingBatch ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="md"
                      className="w-full"
                      onClick={() => void runBatchPrint(failedMaterials)}
                    >
                      <RotateCcw className="size-4" />
                      {intl.formatMessage(
                        { id: 'project.materialLabels.actions.retryFailed' },
                        { count: failedMaterials.length },
                      )}
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>

            <Card className="flex min-h-[60vh] min-w-0 flex-col overflow-hidden lg:h-full">
              <CardHeader className="shrink-0 flex-row items-center gap-3 space-y-0">
                <SearchInput
                  aria-label={intl.formatMessage({
                    id: 'project.materialLabels.fields.searchMaterials',
                  })}
                  placeholder={intl.formatMessage({
                    id: 'project.materialLabels.fields.searchMaterials',
                  })}
                  value={materialSearch}
                  onSearch={setMaterialSearch}
                  className="min-w-0 flex-1"
                />
                <span className="shrink-0 text-sm text-muted-foreground">
                  {intl.formatMessage(
                    { id: 'project.materialLabels.print.filteredCount' },
                    { count: filteredMaterials.length },
                  )}
                </span>
              </CardHeader>
              <CardContent
                ref={setPreviewListElement}
                className="min-h-0 flex-1 overflow-auto p-4"
              >
                {visibleMaterials.length > 0 ? (
                  <div
                    ref={setPreviewGridElement}
                    className="grid gap-3"
                    style={{
                      gridTemplateColumns: `repeat(${materialCardColumns}, minmax(0, 1fr))`,
                    }}
                  >
                    {visibleMaterials.map((material, index) => {
                      const previewWidth = selectedTemplate?.widthMm ?? 79;
                      const previewHeight = selectedTemplate?.heightMm ?? 24;
                      const previewScale = Math.min(
                        280 / previewWidth,
                        144 / previewHeight,
                      );
                      const itemStatus = statusByMaterialId.get(material.id);
                      const copies =
                        copiesByMaterialId[material.id] ??
                        defaultCopiesPerMaterial;

                      return (
                        <Card
                          key={material.id}
                          ref={index === 0 ? setPreviewCardElement : undefined}
                          className="min-w-0 overflow-hidden"
                        >
                          <CardHeader className="pb-2">
                            <div className="flex w-full min-w-0 items-center gap-2">
                              <SelectOptionContent
                                className="flex-1"
                                title={
                                  material.nameOverride?.trim() ||
                                  material.modelSnapshot.name
                                }
                                description={material.code}
                              />
                              {itemStatus ? (
                                <Badge
                                  variant={
                                    itemStatus.status === 'printed'
                                      ? 'success'
                                      : itemStatus.status === 'failed'
                                        ? 'destructive'
                                        : itemStatus.status === 'printing'
                                          ? 'primary'
                                          : 'secondary'
                                  }
                                  size="sm"
                                >
                                  {itemStatus.status === 'printed' ? (
                                    <CheckCircle2 className="mr-1 size-3" />
                                  ) : itemStatus.status === 'failed' ? (
                                    <XCircle className="mr-1 size-3" />
                                  ) : itemStatus.status === 'printing' ? (
                                    <Loader2 className="mr-1 size-3 animate-spin" />
                                  ) : null}
                                  {intl.formatMessage({
                                    id: `project.materialLabels.print.status${itemStatus.status.charAt(0).toUpperCase()}${itemStatus.status.slice(1)}`,
                                  })}
                                </Badge>
                              ) : null}
                              <NumericInput
                                id={`material-label-copies-${material.id}`}
                                aria-label={intl.formatMessage({
                                  id: 'project.materialLabels.print.copies',
                                })}
                                appearance="stepper"
                                variant="sm"
                                min={1}
                                max={99}
                                step={1}
                                decimalScale={0}
                                disabled={isPrintingBatch}
                                value={copies}
                                onValueChange={(nextValue) => {
                                  const next = Math.max(
                                    1,
                                    Math.min(99, Math.round(nextValue ?? 1)),
                                  );
                                  setCopiesByMaterialId((current) => ({
                                    ...current,
                                    [material.id]: next,
                                  }));
                                }}
                              />
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="destructive"
                                    appearance="ghost"
                                    mode="icon"
                                    size="sm"
                                    disabled={isPrintingBatch}
                                    aria-label={intl.formatMessage({
                                      id: 'project.materialLabels.actions.removeMaterialFromPrint',
                                    })}
                                    onClick={() =>
                                      updateMaterialSelection(
                                        materialIds.filter(
                                          (id) => id !== material.id,
                                        ),
                                      )
                                    }
                                  >
                                    <X />
                                  </Button>
                                </TooltipTrigger>
                                <TooltipContent>
                                  {intl.formatMessage({
                                    id: 'project.materialLabels.actions.removeMaterialFromPrint',
                                  })}
                                </TooltipContent>
                              </Tooltip>
                            </div>
                          </CardHeader>
                          <CardContent className="flex flex-col gap-3">
                            {hasLabelNoteInput ? (
                              <div className="grid gap-1.5">
                                <Label
                                  htmlFor={`material-label-note-${material.id}`}
                                >
                                  {intl.formatMessage({
                                    id: 'project.materialLabels.print.labelNote',
                                  })}
                                </Label>
                                <Input
                                  id={`material-label-note-${material.id}`}
                                  disabled={isPrintingBatch}
                                  value={labelNotes[material.id] ?? ''}
                                  onChange={(event) =>
                                    setLabelNotes((current) => ({
                                      ...current,
                                      [material.id]: event.target.value,
                                    }))
                                  }
                                />
                              </div>
                            ) : null}

                            <div className="flex h-36 items-center justify-center overflow-hidden rounded border bg-muted/20 p-2">
                              {labelSvgs[material.id] ? (
                                <div
                                  className="overflow-hidden border bg-white shadow-sm [&>svg]:block [&>svg]:size-full"
                                  style={{
                                    width: `${previewWidth * previewScale}px`,
                                    height: `${previewHeight * previewScale}px`,
                                  }}
                                  dangerouslySetInnerHTML={{
                                    __html: labelSvgs[material.id] ?? '',
                                  }}
                                />
                              ) : (
                                <Skeleton
                                  aria-hidden="true"
                                  className="rounded-sm"
                                  style={{
                                    width: `${previewWidth * previewScale}px`,
                                    height: `${previewHeight * previewScale}px`,
                                  }}
                                />
                              )}
                            </div>

                            {itemStatus?.error ? (
                              <p className="text-xs text-destructive">
                                {itemStatus.error}
                              </p>
                            ) : null}
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex h-full min-h-40 items-center justify-center text-sm text-muted-foreground">
                    {intl.formatMessage({
                      id: materialSearch.trim()
                        ? 'project.materialLabels.empty.searchMaterials'
                        : 'project.materialLabels.empty.noMaterials',
                    })}
                  </div>
                )}
              </CardContent>
              <CardFooter className="shrink-0 justify-between gap-3 border-t">
                <span className="text-sm text-muted-foreground">
                  {intl.formatMessage(
                    { id: 'project.materialLabels.print.paginationInfo' },
                    {
                      from:
                        filteredMaterials.length > 0
                          ? currentMaterialPage * materialPageSize + 1
                          : 0,
                      to: Math.min(
                        (currentMaterialPage + 1) * materialPageSize,
                        filteredMaterials.length,
                      ),
                      count: filteredMaterials.length,
                    },
                  )}
                </span>
                {materialPageCount > 1 ? (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="sm"
                      mode="icon"
                      variant="ghost"
                      aria-label={intl.formatMessage({
                        id: 'project.materialLabels.actions.previousPage',
                      })}
                      disabled={currentMaterialPage === 0}
                      onClick={() =>
                        setMaterialPageIndex(currentMaterialPage - 1)
                      }
                    >
                      <ChevronLeft />
                    </Button>
                    <span className="min-w-12 text-center text-sm tabular-nums">
                      {currentMaterialPage + 1} / {materialPageCount}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      mode="icon"
                      variant="ghost"
                      aria-label={intl.formatMessage({
                        id: 'project.materialLabels.actions.nextPage',
                      })}
                      disabled={currentMaterialPage >= materialPageCount - 1}
                      onClick={() =>
                        setMaterialPageIndex(currentMaterialPage + 1)
                      }
                    >
                      <ChevronRight />
                    </Button>
                  </div>
                ) : null}
              </CardFooter>
            </Card>
          </div>
        )}
      </div>

      <MaterialSelectionDialog
        open={isMaterialSelectionOpen}
        onOpenChange={setIsMaterialSelectionOpen}
        title={intl.formatMessage({
          id: 'project.materialLabels.actions.chooseMaterials',
        })}
        selectedMaterialIds={materialIds}
        selectionMode="multiple"
        onConfirm={updateMaterialSelection}
      />
    </div>
  );
}
