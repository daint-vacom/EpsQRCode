import {
  Profiler,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { buildPath, ROUTES } from '@/constants/routes';
import { useCustodiansQuery } from '@/project/custodians/hooks/use-custodians';
import type { EpsEmployeeCatalogEntry } from '@/project/custodians/model/custodian';
import {
  MaterialGroupFilterLayout,
  MaterialGroupFilterLayoutProvider,
  MaterialGroupFilterSidebar,
  MaterialGroupFilterToggle,
} from '@/project/material-groups/components/material-group-filter-tree';
import { useMaterialGroupsQuery } from '@/project/material-groups/hooks/use-material-groups';
import type { MaterialGroup } from '@/project/material-groups/model/material-group';
import { getMaterialGroupDescendantIds } from '@/project/material-groups/model/material-group-tree';
import {
  debugMaterialGroupTree,
  isMaterialGroupTreeDebugEnabled,
} from '@/project/material-groups/utils/material-group-tree-debug';
import {
  MATERIAL_LABEL_SELECTION_STATE_KEY,
  storeMaterialLabelSelection,
} from '@/project/material-labels/utils/material-label-print-selection';
import { NotionFilterBuilder } from '@/project/reports/components/notion-filter-builder';
import { useReportCatalogQuery } from '@/project/reports/hooks/use-pivot-report';
import {
  countFilterLeafRules,
  createEmptyFilterGroup,
  mergeFilterGroups,
  sanitizeFilterGroupForQuery,
  type ReportFilterGroup,
} from '@/project/shared/filters/filter-ast';
import { useColumnFilterAst } from '@/project/shared/filters/use-column-filter-ast';
import {
  getCoreRowModel,
  getPaginationRowModel,
  useReactTable,
  type PaginationState,
  type RowSelectionState,
} from '@tanstack/react-table';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  Download,
  Funnel,
  Handshake,
  Plus,
  QrCode,
  Trash2,
  Upload,
} from 'lucide-react';
import { useIntl } from 'react-intl';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { getApiErrorMessage } from '@/lib/errors';
import { toAbsoluteUrl } from '@/lib/helpers';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTable,
  CardTitle,
} from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DataGrid } from '@/components/ui/data-grid';
import { DataGridActionBar } from '@/components/ui/data-grid-action-bar';
import { DataGridHeader } from '@/components/ui/data-grid-header';
import { DataGridHeaderMenu } from '@/components/ui/data-grid-header-menu';
import { DataGridPagination } from '@/components/ui/data-grid-pagination';
import { DataGridTable } from '@/components/ui/data-grid-table';
import { ErrorState } from '@/components/ui/error-state';
import { SearchInput } from '@/components/ui/inputs/search-input';
import { OptionSelect } from '@/components/ui/option-select';
import { PageHeader } from '@/components/ui/page-header';
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import {
  MATERIAL_FILTER_MODES,
  MaterialFilterRow,
  type MaterialFilterMode,
} from '../components/material-filter-row';
import { MaterialGroupedTable } from '../components/material-grouped-table';
import { MaterialGroupingControls } from '../components/material-grouping-controls';
import { MaterialHandoverPreflightDialogShell } from '../components/material-handover-preflight-dialog-shell.generated';
import { MaterialQrCodeDialog } from '../components/material-qr-code-dialog';
import {
  MaterialSpreadsheetExportDialog,
  MaterialSpreadsheetImportDialog,
} from '../components/material-spreadsheet-dialog';
import {
  useDeleteMaterialMutation,
  useGroupedMaterialsQuery,
  useMaterialFilterSummaryQuery,
  useMaterialsQuery,
  useUpdateMaterialAvailabilityMutation,
} from '../hooks/use-materials';
import type {
  Material,
  MaterialCondition,
  MaterialGroupingConfig,
  MaterialListFilters,
  MaterialOwnerFilterType,
} from '../model/material';
import { DEFAULT_MATERIAL_GROUPING_CONFIG } from '../model/material';
import { MATERIAL_PERMISSION_CODES } from '../model/material-permissions';
import {
  MATERIAL_COLUMN_FILTER_BINDINGS,
  toMaterialCustodyFilterOptions,
  toMaterialGroupFilterOptions,
  type MaterialTableColumnFiltersParams,
} from '../table/material-column-filters';
import {
  MATERIAL_COLUMN_PINNING,
  useMaterialColumns,
} from '../table/material.columns.generated';

const DEFAULT_PAGE_SIZE = 25;
const EMPTY_MATERIAL_GROUPS: MaterialGroup[] = [];
const MATERIAL_TABLE_LAYOUT = {
  dense: true,
  fillColumn: { id: 'identity', minWidth: 260 },
};
type MaterialBulkAction =
  'exportExcel' | 'printQr' | 'handover' | 'delete' | '';

function getMaterialOwnerIdentity(material: Material): string | null {
  const snapshot = material.ownerSnapshot;
  if (snapshot.kind === 'other') {
    const scopePartyId = snapshot.scopePartyId?.trim();
    const name = snapshot.name.trim().toLocaleLowerCase();
    return scopePartyId && name ? `other:${scopePartyId}:${name}` : null;
  }

  const partyId =
    material.ownerPartyId ?? snapshot.partyId ?? snapshot.catalogPartyId;
  return partyId ? `${snapshot.kind}:${partyId}` : null;
}

function HandoverCheckRow({
  label,
  passed,
  passedLabel,
  failedLabel,
}: {
  label: string;
  passed: boolean;
  passedLabel: string;
  failedLabel: string;
}) {
  const Icon = passed ? CheckCircle2 : CircleAlert;
  return (
    <div className="flex items-center gap-2 text-sm">
      <Icon
        className={
          passed
            ? 'size-4 text-[var(--color-success-accent,var(--color-green-600))]'
            : 'size-4 text-destructive'
        }
        aria-hidden="true"
      />
      <span className="flex-1">{label}</span>
      <span
        className={
          passed
            ? 'text-[var(--color-success-accent,var(--color-green-600))]'
            : 'text-destructive'
        }
        role="status"
      >
        {passed ? passedLabel : failedLabel}
      </span>
    </div>
  );
}

export function MaterialListPage() {
  const intl = useIntl();
  const exportExcelLabel = intl.formatMessage({
    id: 'project.materials.actions.exportExcel',
  });
  const importExcelLabel = intl.formatMessage({
    id: 'project.materials.actions.importExcel',
  });
  const navigate = useNavigate();
  const navigateToLabelPrint = useCallback(
    (materialIds: readonly string[]) => {
      const selectionKey = storeMaterialLabelSelection(materialIds);
      navigate(ROUTES.PROJECT.MATERIAL_LABEL_PRINT, {
        state: { [MATERIAL_LABEL_SELECTION_STATE_KEY]: selectionKey },
      });
    },
    [navigate],
  );
  const { hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const canView = hasPermission(MATERIAL_PERMISSION_CODES.view);
  const canManage = hasPermission(MATERIAL_PERMISSION_CODES.manage);
  const [search, setSearch] = useState('');
  const [groupId, setGroupId] = useState('');
  const [reportFilter, setReportFilter] = useState<ReportFilterGroup>(() =>
    createEmptyFilterGroup('and'),
  );
  const [isAdvancedFiltersOpen, setIsAdvancedFiltersOpen] = useState(false);
  const [searchParams] = useSearchParams();
  const initialCondition = searchParams.get('condition');
  const initialOwnerType = searchParams.get('ownerType');
  const initialOwnerDepartmentId = searchParams.get('ownerDepartmentId') ?? '';
  const initialFilterMode =
    initialCondition === 'good' || initialCondition === 'damaged'
      ? 'condition'
      : initialOwnerType === 'department' ||
          initialOwnerType === 'team' ||
          initialOwnerType === 'person' ||
          initialOwnerType === 'external' ||
          initialOwnerType === 'other'
        ? 'owner'
        : undefined;
  const [selectedFilterMode, setFilterMode] = useState<
    MaterialFilterMode | undefined
  >(initialFilterMode);
  const filterMode = selectedFilterMode ?? MATERIAL_FILTER_MODES[0];
  const [isActive, setIsActive] = useState<boolean | undefined>(() => {
    const raw = searchParams.get('isActive');
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    return undefined;
  });
  const [condition, setCondition] = useState<MaterialCondition | undefined>(
    () =>
      initialCondition === 'good' || initialCondition === 'damaged'
        ? initialCondition
        : undefined,
  );
  const [groupingEnabled, setGroupingEnabled] = useState(false);
  const [groupingConfig, setGroupingConfig] = useState<MaterialGroupingConfig>(
    DEFAULT_MATERIAL_GROUPING_CONFIG,
  );
  const [groupPagination, setGroupPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: DEFAULT_PAGE_SIZE,
  });
  const [drillDownGroupKey, setDrillDownGroupKey] = useState<string | null>(
    null,
  );
  const [ownerType, setOwnerType] = useState<MaterialOwnerFilterType | ''>(
    () =>
      initialOwnerType === 'department' ||
      initialOwnerType === 'team' ||
      initialOwnerType === 'person' ||
      initialOwnerType === 'external' ||
      initialOwnerType === 'other'
        ? initialOwnerType
        : '',
  );
  const [ownerDepartmentId, setOwnerDepartmentId] = useState(
    initialOwnerDepartmentId,
  );
  const [ownerTeamId, setOwnerTeamId] = useState('');
  const [ownerPartyId, setOwnerPartyId] = useState(initialOwnerDepartmentId);
  const [selectedOwnerEmployee, setSelectedOwnerEmployee] =
    useState<EpsEmployeeCatalogEntry | null>(null);
  const [deletingMaterials, setDeletingMaterials] = useState<Material[]>([]);
  const [selectedMaterials, setSelectedMaterials] = useState<Material[]>([]);
  const [qrDialogMaterial, setQrDialogMaterial] = useState<Material | null>(
    null,
  );
  const [bulkAction, setBulkAction] = useState<MaterialBulkAction>('');
  const [isHandoverPreflightOpen, setIsHandoverPreflightOpen] = useState(false);
  const handoverNavigationStarted = useRef(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [exportDefaultScope, setExportDefaultScope] = useState<
    'selected' | 'filtered'
  >('filtered');
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [pendingAvailabilityIds, setPendingAvailabilityIds] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: DEFAULT_PAGE_SIZE,
  });
  const handleResetPageIndex = useCallback(() => {
    setPagination((current) =>
      current.pageIndex === 0 ? current : { ...current, pageIndex: 0 },
    );
  }, []);
  const columnFilters = useColumnFilterAst(MATERIAL_COLUMN_FILTER_BINDINGS, {
    onFilterChange: handleResetPageIndex,
  });
  const mergedReportFilter = useMemo(
    () => mergeFilterGroups(columnFilters.ast, reportFilter),
    [columnFilters.ast, reportFilter],
  );
  const groupedFilterSignature = JSON.stringify({
    search: search.trim(),
    groupId,
    reportFilter: mergedReportFilter,
    isActive,
    condition,
    ownerType,
    ownerDepartmentId,
    ownerTeamId,
    ownerPartyId,
    employeeId: selectedOwnerEmployee?.id ?? '',
  });
  const previousGroupedFilterSignature = useRef(groupedFilterSignature);
  useEffect(() => {
    if (previousGroupedFilterSignature.current === groupedFilterSignature)
      return;
    previousGroupedFilterSignature.current = groupedFilterSignature;
    setGroupPagination((current) => ({ ...current, pageIndex: 0 }));
    setDrillDownGroupKey(null);
  }, [groupedFilterSignature]);
  const handleSelectGroup = useCallback((nextGroupId: string | null) => {
    setGroupId(nextGroupId ?? '');
    setPagination((current) =>
      current.pageIndex === 0 ? current : { ...current, pageIndex: 0 },
    );
  }, []);
  const queryEnabled = isPermissionsPending || canView;
  const catalogQuery = useReportCatalogQuery(
    'materials',
    queryEnabled && !isPermissionsPending && isAdvancedFiltersOpen,
  );
  const materialsDataset = catalogQuery.data?.datasets[0] ?? null;
  const groupsQuery = useMaterialGroupsQuery(
    queryEnabled && !isPermissionsPending,
  );
  const groups = groupsQuery.data ?? EMPTY_MATERIAL_GROUPS;

  useEffect(() => {
    if (
      !isMaterialGroupTreeDebugEnabled() ||
      typeof PerformanceObserver === 'undefined'
    ) {
      return;
    }

    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        debugMaterialGroupTree('long-task', {
          durationMs: Number(entry.duration.toFixed(1)),
          startAtMs: Number(entry.startTime.toFixed(1)),
        });
      }
    });

    try {
      observer.observe({ type: 'longtask', buffered: true });
    } catch {
      observer.disconnect();
      return;
    }

    return () => observer.disconnect();
  }, []);
  const groupIds = useMemo(
    () =>
      groupId ? [...getMaterialGroupDescendantIds(groups, groupId)] : undefined,
    [groupId, groups],
  );
  const sanitizedReportFilter = useMemo(
    () => sanitizeFilterGroupForQuery(mergedReportFilter),
    [mergedReportFilter],
  );
  const activeReportFilterCount = useMemo(
    () => countFilterLeafRules(reportFilter),
    [reportFilter],
  );
  const hasReportFilter = sanitizedReportFilter.rules.length > 0;
  const filters = useMemo<MaterialListFilters>(
    () => ({
      search: search.trim() || undefined,
      groupIds: groupIds,
      ...(hasReportFilter ? { reportFilter: sanitizedReportFilter } : {}),
      isActive,
      condition,
      ownerPartyId: ownerPartyId || undefined,
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      ...(drillDownGroupKey
        ? { groupKey: drillDownGroupKey, groupBy: groupingConfig }
        : {}),
    }),
    [
      condition,
      drillDownGroupKey,
      groupIds,
      hasReportFilter,
      isActive,
      ownerPartyId,
      pagination.pageIndex,
      pagination.pageSize,
      sanitizedReportFilter,
      search,
      groupingConfig,
    ],
  );
  const spreadsheetFilters = useMemo(
    () => ({
      search: search.trim() || undefined,
      groupIds: groupIds,
      ...(hasReportFilter ? { reportFilter: sanitizedReportFilter } : {}),
      isActive,
      condition,
      ownerPartyId: ownerPartyId || undefined,
    }),
    [
      condition,
      groupIds,
      hasReportFilter,
      isActive,
      ownerPartyId,
      sanitizedReportFilter,
      search,
    ],
  );
  const filterSummaryFilters = useMemo(
    () => ({
      search: search.trim() || undefined,
      groupIds: groupIds,
      ...(hasReportFilter ? { reportFilter: sanitizedReportFilter } : {}),
    }),
    [groupIds, hasReportFilter, sanitizedReportFilter, search],
  );
  const hasActiveFilters = Boolean(
    search.trim() ||
    groupId ||
    hasReportFilter ||
    isActive !== undefined ||
    condition ||
    ownerPartyId,
  );
  const filterSummary = useMaterialFilterSummaryQuery(
    filterSummaryFilters,
    queryEnabled && !isPermissionsPending,
  );
  const query = useMaterialsQuery(
    filters,
    queryEnabled &&
      !isPermissionsPending &&
      (!groupingEnabled || Boolean(drillDownGroupKey)),
  );
  const groupedQuery = useGroupedMaterialsQuery(
    {
      search: search.trim() || undefined,
      groupIds: groupIds,
      ...(hasReportFilter ? { reportFilter: sanitizedReportFilter } : {}),
      isActive,
      condition,
      ownerPartyId: ownerPartyId || undefined,
    },
    groupingConfig,
    groupPagination.pageIndex + 1,
    groupPagination.pageSize,
    groupingEnabled &&
      !drillDownGroupKey &&
      queryEnabled &&
      !isPermissionsPending,
  );
  const partiesQuery = useCustodiansQuery(
    false,
    queryEnabled && !isPermissionsPending,
  );
  const items = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const { mutateAsync: updateAvailability } =
    useUpdateMaterialAvailabilityMutation();
  const deleteMutation = useDeleteMaterialMutation();
  const partyNameById = useMemo(
    () =>
      new Map((partiesQuery.data ?? []).map((party) => [party.id, party.name])),
    [partiesQuery.data],
  );
  const groupNameById = useMemo(
    () =>
      new Map((groupsQuery.data ?? []).map((group) => [group.id, group.name])),
    [groupsQuery.data],
  );
  const handleAvailabilityChange = useCallback(
    async (material: Material, isActive: boolean) => {
      if (!canManage || pendingAvailabilityIds.has(material.id)) return;
      setPendingAvailabilityIds((current) => new Set(current).add(material.id));
      try {
        await updateAvailability({ id: material.id, isActive });
        toast.success(
          intl.formatMessage({
            id: isActive
              ? 'project.materials.toasts.activated'
              : 'project.materials.toasts.deactivated',
          }),
        );
      } catch (error) {
        toast.error(getApiErrorMessage(error));
      } finally {
        setPendingAvailabilityIds((current) => {
          const next = new Set(current);
          next.delete(material.id);
          return next;
        });
      }
    },
    [canManage, intl, pendingAvailabilityIds, updateAvailability],
  );
  const handleView = useCallback((material: Material) => {
    window.open(
      toAbsoluteUrl(
        buildPath(ROUTES.PROJECT.MATERIAL_DETAIL, { id: material.id }),
      ),
      '_blank',
      'noopener,noreferrer',
    );
  }, []);
  const handleEdit = useCallback(
    (material: Material) =>
      navigate(buildPath(ROUTES.PROJECT.MATERIAL_EDIT, { id: material.id })),
    [navigate],
  );
  const handleHandover = useCallback(
    (material: Material) =>
      navigate(
        `${ROUTES.PROJECT.HANDOVER_CREATE}?materialId=${encodeURIComponent(material.id)}`,
      ),
    [navigate],
  );
  const handleRequestDelete = useCallback(
    (material: Material) => setDeletingMaterials([material]),
    [],
  );
  const handlePrint = useCallback(
    (material: Material) => navigateToLabelPrint([material.id]),
    [navigateToLabelPrint],
  );
  const groupFilterOptions = useMemo(
    () => toMaterialGroupFilterOptions(groups),
    [groups],
  );
  const custodyFilterOptions = useMemo(
    () => toMaterialCustodyFilterOptions(partiesQuery.data ?? []),
    [partiesQuery.data],
  );
  const tableColumnFilters = useMemo<MaterialTableColumnFiltersParams>(
    () => ({
      disabled: isPermissionsPending || !canView,
      availability:
        typeof columnFilters.values.availability === 'string'
          ? columnFilters.values.availability
          : '',
      onAvailabilityChange: (value) =>
        columnFilters.setValue('availability', value),
      qrCode:
        typeof columnFilters.values.qrCode === 'string'
          ? columnFilters.values.qrCode
          : '',
      onQrCodeChange: (value) => columnFilters.setValue('qrCode', value),
      identity:
        typeof columnFilters.values.identity === 'string'
          ? columnFilters.values.identity
          : '',
      onIdentityChange: (value) => columnFilters.setValue('identity', value),
      assetTypes: Array.isArray(columnFilters.values.assetType)
        ? (columnFilters.values.assetType as string[])
        : [],
      onAssetTypesChange: (value) => columnFilters.setValue('assetType', value),
      groupIds: Array.isArray(columnFilters.values.group)
        ? (columnFilters.values.group as string[])
        : [],
      groupOptions: groupFilterOptions,
      groupsLoading: groupsQuery.isPending,
      onGroupIdsChange: (value) => columnFilters.setValue('group', value),
      custodyPartyIds: Array.isArray(columnFilters.values.custody)
        ? (columnFilters.values.custody as string[])
        : [],
      custodyOptions: custodyFilterOptions,
      custodyLoading: partiesQuery.isPending,
      onCustodyPartyIdsChange: (value) =>
        columnFilters.setValue('custody', value),
      conditions: Array.isArray(columnFilters.values.condition)
        ? (columnFilters.values.condition as string[])
        : [],
      onConditionsChange: (value) => columnFilters.setValue('condition', value),
    }),
    [
      canView,
      columnFilters,
      custodyFilterOptions,
      groupFilterOptions,
      groupsQuery.isPending,
      isPermissionsPending,
      partiesQuery.isPending,
    ],
  );
  const columns = useMaterialColumns({
    partyNameById,
    groupNameById,
    canManage,
    pendingAvailabilityIds,
    columnFilters: tableColumnFilters,
    onOpenQr: setQrDialogMaterial,
    onAvailabilityChange: handleAvailabilityChange,
    onView: handleView,
    onEdit: handleEdit,
    onHandover: handleHandover,
    onDelete: handleRequestDelete,
    onPrint: handlePrint,
  });
  const table = useReactTable({
    data: items,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    manualPagination: true,
    rowCount: total,
    enableRowSelection: canView,
    state: {
      pagination,
      columnPinning: MATERIAL_COLUMN_PINNING,
      columnVisibility: { select: canView },
      rowSelection,
    },
    onPaginationChange: setPagination,
    onRowSelectionChange: setRowSelection,
  });
  const handleBulkHandover = () => {
    if (!canManage || selectedMaterials.length === 0) return;
    handoverNavigationStarted.current = false;
    setIsHandoverPreflightOpen(true);
  };
  const ownerIdentities = selectedMaterials.map(getMaterialOwnerIdentity);
  const missingOwnerMaterials = selectedMaterials.filter(
    (material) => getMaterialOwnerIdentity(material) === null,
  );
  const hasSameOwner =
    selectedMaterials.length > 0 &&
    missingOwnerMaterials.length === 0 &&
    new Set(ownerIdentities).size === 1;
  const unavailableMaterials = selectedMaterials.filter(
    (material) => material.status !== 'available',
  );
  const reservedMaterials = selectedMaterials.filter(
    (material) => material.reservedHandoverId,
  );
  const handoverErrors = [
    ...missingOwnerMaterials.map((material) =>
      intl.formatMessage(
        { id: 'project.materials.bulk.handover.errors.missingOwner' },
        { code: material.code },
      ),
    ),
    ...(new Set(ownerIdentities.filter(Boolean)).size > 1
      ? [
          intl.formatMessage({
            id: 'project.materials.bulk.handover.errors.mixedOwners',
          }),
        ]
      : []),
    ...unavailableMaterials.map((material) =>
      intl.formatMessage(
        { id: 'project.materials.bulk.handover.errors.notAvailable' },
        { code: material.code },
      ),
    ),
    ...reservedMaterials.map((material) => {
      const statusId =
        material.reservationStatus === 'pending'
          ? 'project.handover.status.pending'
          : 'project.handover.status.draft';
      return intl.formatMessage(
        { id: 'project.materials.bulk.handover.errors.reserved' },
        {
          code: material.code,
          status: intl.formatMessage({ id: statusId }),
        },
      );
    }),
  ];
  useEffect(() => {
    if (
      !isHandoverPreflightOpen ||
      handoverErrors.length > 0 ||
      !canManage ||
      selectedMaterials.length === 0 ||
      handoverNavigationStarted.current
    ) {
      return;
    }

    handoverNavigationStarted.current = true;
    const query = new URLSearchParams({
      materialIds: selectedMaterials.map((material) => material.id).join(','),
    });
    navigate(`${ROUTES.PROJECT.HANDOVER_CREATE}?${query.toString()}`);
  }, [
    canManage,
    handoverErrors.length,
    isHandoverPreflightOpen,
    navigate,
    selectedMaterials,
  ]);
  const handleApplyBulkAction = () => {
    switch (bulkAction) {
      case 'exportExcel':
        if (!canView || selectedMaterials.length === 0) return;
        setExportDefaultScope('selected');
        setIsExportDialogOpen(true);
        break;
      case 'printQr':
        if (!canView || selectedMaterials.length === 0) return;
        navigateToLabelPrint(selectedMaterials.map((material) => material.id));
        break;
      case 'handover':
        handleBulkHandover();
        break;
      case 'delete':
        if (!canManage || selectedMaterials.length === 0) return;
        setDeletingMaterials(selectedMaterials);
        break;
    }
    setBulkAction('');
  };
  const handleFilterModeChange = (nextMode: MaterialFilterMode) => {
    if (nextMode === filterMode) return;

    if (nextMode === 'status') {
      setCondition(undefined);
      setOwnerType('');
      setOwnerDepartmentId('');
      setOwnerTeamId('');
      setOwnerPartyId('');
      setSelectedOwnerEmployee(null);
    } else if (nextMode === 'condition') {
      setIsActive(undefined);
      setOwnerType('');
      setOwnerDepartmentId('');
      setOwnerTeamId('');
      setOwnerPartyId('');
      setSelectedOwnerEmployee(null);
    } else {
      setIsActive(undefined);
      setCondition(undefined);
    }

    setFilterMode(nextMode);
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  };
  const handleOwnerTypeChange = (nextType: MaterialOwnerFilterType | '') => {
    setOwnerType(nextType);
    setOwnerDepartmentId('');
    setOwnerTeamId('');
    setOwnerPartyId('');
    setSelectedOwnerEmployee(null);
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  };
  const handleOwnerDepartmentChange = (departmentId: string) => {
    setOwnerDepartmentId(departmentId);
    setOwnerTeamId('');
    setOwnerPartyId(departmentId);
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  };
  const handleOwnerTeamChange = (teamId: string) => {
    setOwnerTeamId(teamId);
    setOwnerPartyId(
      teamId || (ownerType === 'department' ? ownerDepartmentId : ''),
    );
    setPagination((current) => ({ ...current, pageIndex: 0 }));
  };
  const handleDelete = () => {
    if (!canManage || deletingMaterials.length === 0) return;
    deleteMutation.mutate(deletingMaterials, {
      onSuccess: () => {
        toast.success(
          deletingMaterials.length === 1
            ? intl.formatMessage(
                { id: 'project.materials.toasts.deleted' },
                {
                  name:
                    deletingMaterials[0].nameOverride?.trim() ||
                    deletingMaterials[0].modelSnapshot.name,
                },
              )
            : intl.formatMessage(
                { id: 'project.materials.toasts.deletedMultiple' },
                { count: deletingMaterials.length },
              ),
        );
        setDeletingMaterials([]);
        table.resetRowSelection();
      },
      onError: (error) => toast.error(getApiErrorMessage(error)),
    });
  };

  return (
    <Profiler
      id="material-list-page"
      onRender={(
        id,
        phase,
        actualDuration,
        baseDuration,
        startTime,
        commitTime,
      ) =>
        debugMaterialGroupTree('react:profile', {
          id,
          phase,
          actualDurationMs: Number(actualDuration.toFixed(1)),
          baseDurationMs: Number(baseDuration.toFixed(1)),
          startAtMs: Number(startTime.toFixed(1)),
          commitAtMs: Number(commitTime.toFixed(1)),
        })
      }
    >
      <div className="flex h-full min-h-0 flex-col gap-admin-page-section p-4 lg:p-5">
        <PageHeader
          title={intl.formatMessage({ id: 'project.materials.page.title' })}
          icon={PROJECT_FEATURE_ICONS.materials}
          actions={
            <div className="flex flex-wrap items-center justify-end gap-2">
              {canView ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      mode="icon"
                      size="md"
                      aria-label={exportExcelLabel}
                      onClick={() => {
                        setExportDefaultScope('filtered');
                        setIsExportDialogOpen(true);
                      }}
                    >
                      <Download aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{exportExcelLabel}</TooltipContent>
                </Tooltip>
              ) : null}
              {canManage ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      mode="icon"
                      size="md"
                      aria-label={importExcelLabel}
                      onClick={() => setIsImportDialogOpen(true)}
                    >
                      <Upload aria-hidden="true" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{importExcelLabel}</TooltipContent>
                </Tooltip>
              ) : null}
              {canManage ? (
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  onClick={() => navigate(ROUTES.PROJECT.MATERIAL_CREATE)}
                >
                  <Plus />
                  {intl.formatMessage({
                    id: 'project.materials.actions.create',
                  })}
                </Button>
              ) : null}
            </div>
          }
        />
        <MaterialGroupFilterLayoutProvider>
          <MaterialFilterRow
            leadingAction={
              <MaterialGroupFilterToggle
                controlsId="material-group-filter-tree"
                disabled={
                  !canView || isPermissionsPending || groupsQuery.isPending
                }
              />
            }
            trailingAction={
              <Button
                type="button"
                variant="ghost"
                size="md"
                aria-label={intl.formatMessage({
                  id: isAdvancedFiltersOpen
                    ? 'reports.safetyInspection.filters.collapse'
                    : 'reports.safetyInspection.filters.expand',
                })}
                aria-expanded={isAdvancedFiltersOpen}
                aria-controls="material-advanced-filters"
                onClick={() =>
                  setIsAdvancedFiltersOpen((expanded) => !expanded)
                }
              >
                <Funnel aria-hidden="true" />
                {intl.formatMessage({
                  id: 'project.materials.filters.advanced',
                })}
                {activeReportFilterCount > 0 ? (
                  <Badge variant="primary" appearance="light" size="sm">
                    {activeReportFilterCount}
                  </Badge>
                ) : null}
                {isAdvancedFiltersOpen ? (
                  <ChevronUp aria-hidden="true" />
                ) : (
                  <ChevronDown aria-hidden="true" />
                )}
              </Button>
            }
            mode={filterMode}
            onModeChange={handleFilterModeChange}
            counts={filterSummary.data}
            isCountsLoading={filterSummary.isPending}
            ownerFilter={filterSummary.data?.ownerFilter}
            isActive={isActive}
            onIsActiveChange={(value) => {
              setIsActive(value);
              setPagination((current) => ({ ...current, pageIndex: 0 }));
            }}
            condition={condition}
            onConditionChange={(value) => {
              setCondition(value);
              setPagination((current) => ({ ...current, pageIndex: 0 }));
            }}
            ownerType={ownerType}
            onOwnerTypeChange={handleOwnerTypeChange}
            ownerDepartmentId={ownerDepartmentId}
            onOwnerDepartmentChange={handleOwnerDepartmentChange}
            ownerTeamId={ownerTeamId}
            onOwnerTeamChange={handleOwnerTeamChange}
            ownerPartyId={ownerPartyId}
            onOwnerPartyIdChange={(value) => {
              setOwnerPartyId(value);
              setPagination((current) => ({ ...current, pageIndex: 0 }));
            }}
            selectedEmployee={selectedOwnerEmployee}
            onSelectedEmployeeChange={setSelectedOwnerEmployee}
            parties={partiesQuery.data ?? []}
            disabled={
              isPermissionsPending || !canView || partiesQuery.isPending
            }
          />
          <div
            id="material-advanced-filters"
            aria-hidden={!isAdvancedFiltersOpen}
            inert={!isAdvancedFiltersOpen}
            className={`grid motion-safe:transition-[grid-template-rows,opacity] motion-safe:duration-200 motion-safe:ease-out motion-reduce:transition-none ${
              isAdvancedFiltersOpen
                ? 'grid-rows-[1fr] opacity-100'
                : 'grid-rows-[0fr] opacity-0'
            }`}
          >
            <div className="min-h-0 overflow-hidden">
              <Card className="min-w-0">
                <CardHeader>
                  <CardTitle>
                    {intl.formatMessage({
                      id: 'project.materials.advancedFilters.title',
                    })}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {catalogQuery.isPending ? (
                    <Skeleton className="h-10 w-full rounded-md" />
                  ) : catalogQuery.isError ? (
                    <ErrorState
                      title={intl.formatMessage({
                        id: 'reports.pivot.errors.catalogTitle',
                      })}
                      description={getApiErrorMessage(catalogQuery.error)}
                      onRetry={() => void catalogQuery.refetch()}
                    />
                  ) : materialsDataset ? (
                    <NotionFilterBuilder
                      dataset={materialsDataset}
                      value={reportFilter}
                      disabled={isPermissionsPending || !canView}
                      onChange={(nextFilter) => {
                        setReportFilter(nextFilter);
                        setPagination((current) => ({
                          ...current,
                          pageIndex: 0,
                        }));
                      }}
                    />
                  ) : null}
                </CardContent>
              </Card>
            </div>
          </div>
          <Profiler
            id="material-grid"
            onRender={(id, phase, actualDuration, baseDuration) =>
              debugMaterialGroupTree('react:profile', {
                id,
                phase,
                actualDurationMs: Number(actualDuration.toFixed(1)),
                baseDurationMs: Number(baseDuration.toFixed(1)),
              })
            }
          >
            <DataGrid
              table={table}
              recordCount={
                groupingEnabled && !drillDownGroupKey
                  ? (groupedQuery.data?.total ?? 0)
                  : total
              }
              isLoading={
                isPermissionsPending ||
                (canView &&
                  ((groupingEnabled && !drillDownGroupKey
                    ? groupedQuery.isPending
                    : query.isPending) ||
                    partiesQuery.isPending ||
                    groupsQuery.isPending))
              }
              isFetching={
                (groupingEnabled && !drillDownGroupKey
                  ? groupedQuery.isFetching
                  : query.isFetching) ||
                partiesQuery.isFetching ||
                groupsQuery.isFetching
              }
              emptyMessage={intl.formatMessage({
                id: hasActiveFilters
                  ? 'project.materials.empty.search'
                  : 'project.materials.empty.list',
              })}
              tableLayout={MATERIAL_TABLE_LAYOUT}
            >
              <MaterialGroupFilterLayout>
                <Profiler
                  id="material-group-filter-sidebar"
                  onRender={(id, phase, actualDuration, baseDuration) =>
                    debugMaterialGroupTree('react:profile', {
                      id,
                      phase,
                      actualDurationMs: Number(actualDuration.toFixed(1)),
                      baseDurationMs: Number(baseDuration.toFixed(1)),
                    })
                  }
                >
                  <MaterialGroupFilterSidebar
                    id="material-group-filter-tree"
                    animateSize
                    groups={groups}
                    selectedGroupId={groupId || null}
                    onSelectGroup={handleSelectGroup}
                  />
                </Profiler>
                <Card className="min-h-[32rem] min-w-0 flex-1 overflow-hidden">
                  <DataGridHeader
                    variant="stats"
                    recordCountLabel={intl.formatMessage({
                      id:
                        +groupingEnabled && !drillDownGroupKey
                          ? 'project.materials.grouping.groups'
                          : 'project.materials.list.recordCountLabel',
                    })}
                    stats={
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <SearchInput
                          aria-label={intl.formatMessage({
                            id: 'project.materials.filters.search',
                          })}
                          placeholder={intl.formatMessage({
                            id: 'project.materials.filters.search',
                          })}
                          value={search}
                          className="w-64 shrink-0"
                          onSearch={(value) => {
                            setSearch(value);
                            setPagination((current) => ({
                              ...current,
                              pageIndex: 0,
                            }));
                          }}
                        />
                        {drillDownGroupKey ? (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => setDrillDownGroupKey(null)}
                          >
                            {intl.formatMessage({
                              id: 'project.materials.grouping.backToGroups',
                            })}
                          </Button>
                        ) : (
                          <MaterialGroupingControls
                            enabled={groupingEnabled}
                            onEnabledChange={(enabled) => {
                              setGroupingEnabled(enabled);
                              setDrillDownGroupKey(null);
                              setRowSelection({});
                              setSelectedMaterials([]);
                              setGroupPagination((current) => ({
                                ...current,
                                pageIndex: 0,
                              }));
                            }}
                            config={groupingConfig}
                            onApply={(config) => {
                              setGroupingConfig(config);
                              setGroupPagination((current) => ({
                                ...current,
                                pageIndex: 0,
                              }));
                            }}
                            disabled={!canView || isPermissionsPending}
                          />
                        )}
                      </div>
                    }
                    toolbar={
                      groupingEnabled && !drillDownGroupKey ? null : (
                        <DataGridHeaderMenu table={table} />
                      )
                    }
                  />
                  {groupingEnabled && !drillDownGroupKey ? (
                    partiesQuery.isError || groupsQuery.isError ? (
                      <ErrorState
                        title={intl.formatMessage({
                          id: 'project.materials.errors.loadFiltersTitle',
                        })}
                        description={getApiErrorMessage(
                          partiesQuery.error ?? groupsQuery.error,
                        )}
                        onRetry={() => {
                          void partiesQuery.refetch();
                          void groupsQuery.refetch();
                        }}
                      />
                    ) : (
                      <MaterialGroupedTable
                        groups={groupedQuery.data?.items ?? []}
                        total={groupedQuery.data?.total ?? 0}
                        pagination={groupPagination}
                        setPagination={setGroupPagination}
                        groupNameById={groupNameById}
                        onOpenGroup={(groupKey) => {
                          setDrillDownGroupKey(groupKey);
                          setPagination((current) => ({
                            ...current,
                            pageIndex: 0,
                          }));
                        }}
                        isLoading={groupedQuery.isPending}
                        error={groupedQuery.isError}
                        onRetry={() => void groupedQuery.refetch()}
                      />
                    )
                  ) : (
                    <>
                      <CardTable className="min-h-0 flex-1">
                        {!isPermissionsPending && !canView ? (
                          <ErrorState
                            title={intl.formatMessage({
                              id: 'project.materials.errors.loadTitle',
                            })}
                            description={intl.formatMessage({
                              id: 'project.materials.errors.authorization',
                            })}
                          />
                        ) : partiesQuery.isError || groupsQuery.isError ? (
                          <ErrorState
                            title={intl.formatMessage({
                              id: 'project.materials.errors.loadFiltersTitle',
                            })}
                            description={getApiErrorMessage(
                              partiesQuery.error ?? groupsQuery.error,
                            )}
                            onRetry={() => {
                              void partiesQuery.refetch();
                              void groupsQuery.refetch();
                            }}
                          />
                        ) : query.isError ? (
                          <ErrorState
                            title={intl.formatMessage({
                              id: 'project.materials.errors.loadTitle',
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
                        {canView &&
                        !isPermissionsPending &&
                        !query.isError &&
                        !partiesQuery.isError &&
                        !groupsQuery.isError ? (
                          <DataGridPagination />
                        ) : null}
                      </CardFooter>
                    </>
                  )}
                </Card>
              </MaterialGroupFilterLayout>
              {!groupingEnabled || drillDownGroupKey ? (
                <DataGridActionBar
                  onSelectionChange={setSelectedMaterials}
                  selectionLabel={(count) =>
                    intl.formatMessage(
                      { id: 'project.materials.bulk.selectedCount' },
                      { count },
                    )
                  }
                >
                  <OptionSelect
                    value={bulkAction}
                    onChange={(value) =>
                      setBulkAction(value as MaterialBulkAction)
                    }
                    options={[
                      ...(canView
                        ? [
                            {
                              value: 'exportExcel',
                              label: exportExcelLabel,
                            },
                            {
                              value: 'printQr',
                              label: intl.formatMessage({
                                id: 'project.materials.bulk.printQr',
                              }),
                            },
                          ]
                        : []),
                      ...(canManage
                        ? [
                            {
                              value: 'handover',
                              label: intl.formatMessage({
                                id: 'project.materials.bulk.handover',
                              }),
                            },
                            {
                              value: 'delete',
                              label: intl.formatMessage({
                                id: 'project.materials.bulk.delete',
                              }),
                            },
                          ]
                        : []),
                    ]}
                    placeholder={intl.formatMessage({
                      id: 'project.materials.bulk.chooseAction',
                    })}
                    ariaLabel={intl.formatMessage({
                      id: 'project.materials.bulk.chooseAction',
                    })}
                    searchable={false}
                    size="md"
                    className="w-56"
                    renderOption={(option) => {
                      const Icon =
                        option.value === 'exportExcel'
                          ? Download
                          : option.value === 'printQr'
                            ? QrCode
                            : option.value === 'handover'
                              ? Handshake
                              : Trash2;
                      const isDestructive = option.value === 'delete';

                      return (
                        <span className="flex items-center gap-2">
                          <Icon
                            className={`size-4 shrink-0 ${isDestructive ? 'text-destructive' : ''}`}
                          />
                          <span
                            className={isDestructive ? 'text-destructive' : ''}
                          >
                            {option.label}
                          </span>
                        </span>
                      );
                    }}
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    disabled={
                      !bulkAction ||
                      (bulkAction === 'delete' && deleteMutation.isPending)
                    }
                    onClick={handleApplyBulkAction}
                  >
                    {intl.formatMessage({ id: 'project.materials.bulk.apply' })}
                  </Button>
                </DataGridActionBar>
              ) : null}
            </DataGrid>
          </Profiler>
        </MaterialGroupFilterLayoutProvider>
        <ConfirmDialog
          open={deletingMaterials.length > 0}
          onOpenChange={(open) => !open && setDeletingMaterials([])}
          title={intl.formatMessage({
            id: 'project.materials.dialogs.deleteTitle',
          })}
          description={
            deletingMaterials.length > 1
              ? intl.formatMessage(
                  { id: 'project.materials.bulk.deleteDescription' },
                  { count: deletingMaterials.length },
                )
              : intl.formatMessage(
                  { id: 'project.materials.dialogs.deleteDescription' },
                  {
                    name:
                      deletingMaterials[0]?.nameOverride?.trim() ||
                      deletingMaterials[0]?.modelSnapshot.name ||
                      '',
                  },
                )
          }
          confirmLabel={
            deletingMaterials.length > 1
              ? intl.formatMessage(
                  { id: 'project.materials.bulk.deleteConfirm' },
                  { count: deletingMaterials.length },
                )
              : intl.formatMessage({
                  id: 'project.materials.dialogs.deleteConfirm',
                })
          }
          confirmVariant="destructive"
          isConfirming={deleteMutation.isPending}
          closeOnConfirm={false}
          onConfirm={handleDelete}
        />
        <MaterialQrCodeDialog
          material={qrDialogMaterial}
          onOpenChange={(open) => !open && setQrDialogMaterial(null)}
          onPrint={(material) => navigateToLabelPrint([material.id])}
        />
        <MaterialHandoverPreflightDialogShell
          open={isHandoverPreflightOpen}
          onOpenChange={setIsHandoverPreflightOpen}
          onCancel={() => setIsHandoverPreflightOpen(false)}
        >
          <div className="space-y-4">
            <div className="space-y-2">
              <HandoverCheckRow
                label={intl.formatMessage({
                  id: 'project.materials.bulk.handover.check.sameOwner',
                })}
                passed={hasSameOwner}
                passedLabel={intl.formatMessage({
                  id: 'project.materials.bulk.handover.check.passed',
                })}
                failedLabel={intl.formatMessage({
                  id: 'project.materials.bulk.handover.check.failed',
                })}
              />
              <HandoverCheckRow
                label={intl.formatMessage({
                  id: 'project.materials.bulk.handover.check.ready',
                })}
                passed={
                  unavailableMaterials.length === 0 &&
                  reservedMaterials.length === 0
                }
                passedLabel={intl.formatMessage({
                  id: 'project.materials.bulk.handover.check.passed',
                })}
                failedLabel={intl.formatMessage({
                  id: 'project.materials.bulk.handover.check.failed',
                })}
              />
            </div>
            {handoverErrors.length > 0 ? (
              <ul
                role="alert"
                className="list-inside list-disc space-y-1 rounded-md border border-destructive/20 bg-destructive/5 p-3 text-sm text-destructive"
              >
                {handoverErrors.map((error, index) => (
                  <li key={`${index}-${error}`}>{error}</li>
                ))}
              </ul>
            ) : null}
            <ul className="max-h-64 divide-y overflow-y-auto rounded-md border border-border">
              {selectedMaterials.map((material) => (
                <li
                  key={material.id}
                  className="flex items-center justify-between gap-3 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {material.code} ·{' '}
                      {material.nameOverride?.trim() ||
                        material.modelSnapshot.name}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {material.ownerSnapshot.name || '—'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge
                      size="sm"
                      variant={
                        material.status === 'available' ? 'success' : 'warning'
                      }
                      appearance="light"
                    >
                      {intl.formatMessage({
                        id: `project.materials.status.${material.status}`,
                      })}
                    </Badge>
                    {material.reservationStatus ? (
                      <Badge size="sm" variant="destructive" appearance="light">
                        {intl.formatMessage({
                          id: `project.handover.status.${material.reservationStatus}`,
                        })}
                      </Badge>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </MaterialHandoverPreflightDialogShell>
        <MaterialSpreadsheetImportDialog
          open={isImportDialogOpen}
          onOpenChange={setIsImportDialogOpen}
        />
        <MaterialSpreadsheetExportDialog
          open={isExportDialogOpen}
          onOpenChange={setIsExportDialogOpen}
          filters={spreadsheetFilters}
          selectedMaterials={selectedMaterials}
          defaultScope={exportDefaultScope}
        />
      </div>
    </Profiler>
  );
}
