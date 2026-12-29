import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  AlertTriangle,
  Boxes,
  ClipboardPenLine,
  History,
  Info,
  LockKeyhole,
  LogIn,
  Maximize2,
  MessageSquareWarning,
  PackageX,
  Pencil,
  Printer,
} from 'lucide-react';
import Lightbox from 'yet-another-react-lightbox';
import Fullscreen from 'yet-another-react-lightbox/plugins/fullscreen';
import Inline from 'yet-another-react-lightbox/plugins/inline';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import 'yet-another-react-lightbox/styles.css';
import { buildPath, ROUTES } from '@/constants/routes';
import { useMaterialGroupsQuery } from '@/project/material-groups/hooks/use-material-groups';
import { useMaterialLabelPrintSnapshotQuery } from '@/project/material-labels/hooks/use-material-label-templates';
import {
  MATERIAL_LABEL_SELECTION_STATE_KEY,
  storeMaterialLabelSelection,
} from '@/project/material-labels/utils/material-label-print-selection';
import { MATERIAL_MODEL_IMAGES_BUCKET } from '@/project/material-models/api/material-models.api';
import { MaterialSafetyInspectionSchedules } from '@/project/material-safety-inspections/components/material-safety-inspection-schedules';
import { MaterialSafetyInspectionsPanel } from '@/project/material-safety-inspections/components/material-safety-inspections-panel';
import { useIntl } from 'react-intl';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { formatDate } from '@/lib/date';
import { getApiErrorMessage } from '@/lib/errors';
import { navigateBackOrFallback } from '@/lib/navigation';
import { createSignedStorageUrl } from '@/lib/storage';
import { cn } from '@/lib/utils';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { PageBackButton } from '@/components/ui/page-back-button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MaterialHandoverHistoryPanel } from '../components/material-handover-history-panel';
import {
  MaterialPublicSafetyInspectionHistoryTab,
  MaterialPublicSafetyInspectionScheduleTab,
} from '../components/material-public-safety-inspection';
import { MaterialQrCodeDialog } from '../components/material-qr-code-dialog';
import { MaterialQrCodeHoverCard } from '../components/material-qr-code-hover-card';
import {
  MaterialAssetTypeBadge,
  MaterialConditionBadge,
  MaterialStatusBadge,
} from '../components/material-value-badges';
import { useRecordMaterialQrScanMutation } from '../hooks/use-material-qr-tracking';
import {
  useMaterialQuery,
  usePublicMaterialDetailQuery,
} from '../hooks/use-materials';
import type { Material, MaterialPublicDetail } from '../model/material';
import { MATERIAL_PERMISSION_CODES } from '../model/material-permissions';
import '@/project/material-labels/pages/material-label-print.css';

const MATERIAL_DETAIL_TABS = [
  { value: 'general', messageId: 'project.materials.tabs.general', icon: Info },
  {
    value: 'handovers',
    messageId: 'project.materials.tabs.handoverHistory',
    icon: History,
  },
  {
    value: 'safety',
    messageId: 'project.materials.tabs.safety',
    icon: ClipboardPenLine,
  },
  {
    value: 'safetyHistory',
    messageId: 'project.materials.tabs.safetyHistory',
    icon: History,
  },
  {
    value: 'feedback',
    messageId: 'project.materials.tabs.feedback',
    icon: MessageSquareWarning,
  },
] as const;

type MaterialDetailTabValue = (typeof MATERIAL_DETAIL_TABS)[number]['value'];
type GallerySlide = { src: string; alt: string; imageFit: 'contain' };

export function MaterialDetailPage({
  publicMode = false,
}: {
  publicMode?: boolean;
}) {
  const intl = useIntl();
  const navigate = useNavigate();
  const { pathname, search, hash } = useLocation();
  const { id = '' } = useParams();
  const { hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const canView = hasPermission(MATERIAL_PERMISSION_CODES.view);
  const canManage = hasPermission(MATERIAL_PERMISSION_CODES.manage);
  const queryEnabled = !publicMode && !isPermissionsPending && canView;
  const materialQuery = useMaterialQuery(id, queryEnabled);
  const publicDetailQuery = usePublicMaterialDetailQuery(id, publicMode);
  const material = publicMode ? undefined : materialQuery.data;
  const [qrDialogOpen, setQrDialogOpen] = useState(false);
  const publicDetail = publicMode ? publicDetailQuery.data : undefined;
  const hasPublicDetail = Boolean(
    publicDetail &&
    (publicDetail.basicInfo ||
      publicDetail.specifications != null ||
      publicDetail.safetyInspection),
  );
  const scanRequested = new URLSearchParams(search).get('open') === 'scan';
  const hasLoadedMaterial = publicMode ? hasPublicDetail : Boolean(material);
  const scanAttemptedForMaterial = useRef<string | null>(null);
  const { mutate: mutateQrScan } = useRecordMaterialQrScanMutation();

  useEffect(() => {
    if (!scanRequested) {
      scanAttemptedForMaterial.current = null;
      return;
    }
    if (!id || !hasLoadedMaterial || scanAttemptedForMaterial.current === id) {
      return;
    }

    scanAttemptedForMaterial.current = id;
    mutateQrScan(id, {
      onSuccess: (recorded) => {
        if (scanAttemptedForMaterial.current !== id) return;
        if (!recorded) {
          scanAttemptedForMaterial.current = null;
          return;
        }

        const nextSearchParams = new URLSearchParams(search);
        nextSearchParams.delete('open');
        const nextSearch = nextSearchParams.toString();
        navigate(
          {
            pathname,
            search: nextSearch ? `?${nextSearch}` : '',
            hash,
          },
          { replace: true },
        );
      },
      onError: () => {
        if (scanAttemptedForMaterial.current === id) {
          scanAttemptedForMaterial.current = null;
        }
      },
    });
  }, [
    hasLoadedMaterial,
    hash,
    id,
    mutateQrScan,
    navigate,
    pathname,
    scanRequested,
    search,
  ]);
  const groupsQuery = useMaterialGroupsQuery(queryEnabled && Boolean(material));
  const [activeTab, setActiveTab] = useState<MaterialDetailTabValue>('general');
  const visibleTabs = useMemo(() => {
    if (!publicMode) {
      return MATERIAL_DETAIL_TABS.filter(
        (tab) => tab.value !== 'safetyHistory',
      );
    }
    if (!publicDetail) return [MATERIAL_DETAIL_TABS[0]];

    const visibleValues: MaterialDetailTabValue[] = [];
    if (publicDetail.basicInfo || publicDetail.specifications != null) {
      visibleValues.push('general');
    }
    if (publicDetail.safetyInspection) {
      visibleValues.push('safety', 'safetyHistory');
    }

    return MATERIAL_DETAIL_TABS.filter((tab) =>
      visibleValues.includes(tab.value),
    );
  }, [publicDetail, publicMode]);

  useEffect(() => {
    if (!visibleTabs.some((tab) => tab.value === activeTab)) {
      setActiveTab(visibleTabs[0]?.value ?? 'general');
    }
  }, [activeTab, visibleTabs]);
  const modelName = publicMode
    ? publicDetail?.basicInfo?.name ||
      intl.formatMessage({ id: 'project.materials.page.detailTitle' })
    : material?.nameOverride?.trim() ||
      material?.modelSnapshot.name ||
      intl.formatMessage({ id: 'project.materials.page.detailTitle' });
  const isLoading = publicMode
    ? publicDetailQuery.isPending
    : isPermissionsPending || (canView && materialQuery.isPending);
  const group = groupsQuery.data?.find(
    (item) => item.id === material?.modelSnapshot.groupId,
  );

  if (
    publicMode &&
    !isLoading &&
    !publicDetailQuery.isError &&
    !hasPublicDetail
  ) {
    return (
      <div className="fixed inset-0 flex h-dvh w-full items-center justify-center bg-muted">
        <EmptyState
          icon={PackageX}
          iconSize="lg"
          title={intl.formatMessage({
            id: 'project.materials.publicDetail.unavailable',
          })}
          description={intl.formatMessage({
            id: 'project.materials.publicDetail.unavailableDescription',
          })}
          className="flex-1"
        />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 flex h-dvh min-h-0 w-full min-w-0 flex-col overflow-hidden bg-muted">
      <Tabs
        value={activeTab}
        onValueChange={(value) => setActiveTab(value as MaterialDetailTabValue)}
        className="flex min-h-0 min-w-0 flex-1 flex-col bg-card"
      >
        <header className="z-10 w-full shrink-0 border-b border-border bg-card">
          <DetailShell>
            <div className="flex items-center justify-between gap-4 pt-4 pb-1">
              <div className="flex min-w-0 items-center gap-2.5">
                <PageBackButton
                  onClick={() =>
                    navigateBackOrFallback(navigate, ROUTES.PROJECT.MATERIALS)
                  }
                  label={intl.formatMessage({
                    id: 'project.materials.actions.back',
                  })}
                />
                <h1 className="truncate text-sm font-semibold text-foreground md:text-base">
                  {modelName}
                </h1>
                {(
                  publicMode ? publicDetail?.basicInfo?.code : material?.code
                ) ? (
                  <span className="hidden shrink-0 rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-xs font-medium text-muted-foreground sm:inline-flex">
                    {publicMode
                      ? publicDetail?.basicInfo?.code
                      : material?.code}
                  </span>
                ) : null}
              </div>
              {publicMode ? (
                <Button
                  type="button"
                  size="md"
                  variant="primary"
                  className="shrink-0"
                  onClick={() =>
                    navigate(
                      `/login?redirect=${encodeURIComponent(`${pathname}${search}${hash}`)}`,
                    )
                  }
                >
                  <LogIn />
                  {intl.formatMessage({
                    id: 'project.materials.publicDetail.actions.login',
                  })}
                </Button>
              ) : material && canManage ? (
                <Button
                  type="button"
                  size="md"
                  className="shrink-0"
                  onClick={() =>
                    navigate(
                      buildPath(ROUTES.PROJECT.MATERIAL_EDIT, {
                        id: material.id,
                      }),
                    )
                  }
                >
                  <Pencil />
                  {intl.formatMessage({ id: 'project.materials.actions.edit' })}
                </Button>
              ) : null}
            </div>
            <TabsList
              variant="line"
              className="w-full min-w-0 overflow-x-auto border-b-0"
            >
              {visibleTabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <TabsTrigger key={tab.value} value={tab.value}>
                    <Icon />
                    {intl.formatMessage({ id: tab.messageId })}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </DetailShell>
        </header>

        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain bg-card py-5">
          <DetailShell>
            {!publicMode && !isPermissionsPending && !canView ? (
              <ErrorState
                title={intl.formatMessage({
                  id: 'project.materials.errors.authorizationTitle',
                })}
                description={intl.formatMessage({
                  id: 'project.materials.errors.authorization',
                })}
              />
            ) : isLoading ? (
              <div
                className="mx-auto flex max-w-5xl flex-col gap-6"
                role="status"
                aria-label={intl.formatMessage({
                  id: 'project.materials.states.loading',
                })}
              >
                <Skeleton className="h-20 w-full rounded-lg" />
                <Skeleton className="h-64 w-full rounded-xl" />
                <Skeleton className="h-48 w-full rounded-lg" />
              </div>
            ) : (
                publicMode ? publicDetailQuery.isError : materialQuery.isError
              ) ? (
              <ErrorState
                title={intl.formatMessage({
                  id: 'project.materials.errors.loadDetailTitle',
                })}
                description={getApiErrorMessage(
                  publicMode ? publicDetailQuery.error : materialQuery.error,
                )}
                onRetry={() =>
                  void (publicMode
                    ? publicDetailQuery.refetch()
                    : materialQuery.refetch())
                }
              />
            ) : (publicMode ? !publicDetail : !material) ? (
              <ErrorState
                title={intl.formatMessage({
                  id: 'project.materials.errors.notFoundTitle',
                })}
                description={intl.formatMessage({
                  id: 'project.materials.errors.notFound',
                })}
              />
            ) : (
              <>
                <TabsContent
                  value="general"
                  className="mt-0 data-[state=inactive]:hidden"
                  forceMount
                >
                  <MaterialDatasheetView
                    material={material}
                    materialId={id}
                    title={modelName}
                    publicMode={publicMode}
                    publicBasicInfo={publicDetail?.basicInfo}
                    publicSpecifications={publicDetail?.specifications}
                    publicSafetyInspection={publicDetail?.safetyInspection}
                    groupName={group?.name}
                    groupLoading={groupsQuery.isPending}
                    groupError={groupsQuery.isError}
                    onRetryGroup={() => void groupsQuery.refetch()}
                    ownerName={material?.ownerSnapshot.name}
                    representativeName={
                      material?.ownerSnapshot.representativeName
                    }
                    ownerLoading={false}
                    ownerError={false}
                    onOpenQrDialog={
                      !publicMode && material
                        ? () => setQrDialogOpen(true)
                        : undefined
                    }
                  />
                </TabsContent>

                {visibleTabs
                  .filter((tab) => tab.value !== 'general')
                  .map((tab) => (
                    <TabsContent
                      key={tab.value}
                      value={tab.value}
                      className="mt-0"
                    >
                      {tab.value === 'safety' &&
                      publicMode &&
                      publicDetail?.safetyInspection ? (
                        <MaterialPublicSafetyInspectionScheduleTab
                          schedules={publicDetail.safetyInspection.schedules}
                        />
                      ) : tab.value === 'safetyHistory' &&
                        publicMode &&
                        publicDetail?.safetyInspection ? (
                        <MaterialPublicSafetyInspectionHistoryTab
                          history={publicDetail.safetyInspection.history}
                        />
                      ) : tab.value === 'handovers' &&
                        !publicMode &&
                        material ? (
                        <MaterialHandoverHistoryPanel
                          materialId={material.id}
                          canCreateHandover={
                            canManage &&
                            material.status === 'available' &&
                            !material.reservedHandoverId
                          }
                        />
                      ) : tab.value === 'safety' && !publicMode && material ? (
                        <div className="space-y-4">
                          <MaterialSafetyInspectionSchedules
                            materialId={material.id}
                            canManage={canManage}
                          />
                          <MaterialSafetyInspectionsPanel
                            key={material.id}
                            materialId={material.id}
                            canManage={canManage}
                          />
                        </div>
                      ) : null}
                    </TabsContent>
                  ))}
              </>
            )}
          </DetailShell>
        </main>
      </Tabs>
      {!publicMode ? (
        <MaterialQrCodeDialog
          material={qrDialogOpen ? (material ?? null) : null}
          onOpenChange={(open) => setQrDialogOpen(open)}
          onPrint={(target) => {
            setQrDialogOpen(false);
            const selectionKey = storeMaterialLabelSelection([target.id]);
            navigate(ROUTES.PROJECT.MATERIAL_LABEL_PRINT, {
              state: { [MATERIAL_LABEL_SELECTION_STATE_KEY]: selectionKey },
            });
          }}
        />
      ) : null}
    </div>
  );
}

function DetailShell({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 px-4 sm:px-6 lg:px-8 xl:px-10 2xl:px-12">
      {children}
    </div>
  );
}

function PublicHiddenContent() {
  const intl = useIntl();
  return (
    <div className="flex min-h-24 flex-col items-center justify-center gap-2 py-5 text-center text-sm text-muted-foreground">
      <LockKeyhole className="size-5" aria-hidden="true" />
      <span>
        {intl.formatMessage({ id: 'project.materials.publicDetail.notShared' })}
      </span>
    </div>
  );
}

function MaterialGalleryCard({
  material,
  publicImages,
  title,
  compact = false,
}: {
  material?: Material;
  publicImages?: Material['images'];
  title: string;
  compact?: boolean;
}) {
  const intl = useIntl();
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [slides, setSlides] = useState<GallerySlide[]>([]);
  const sourceImages = useMemo(() => {
    if (!material) return publicImages ?? [];
    const modelImages = material.useModelImages
      ? material.modelImages.map((image) => ({
          ...image,
          storageBucket: MATERIAL_MODEL_IMAGES_BUCKET,
          url: image.url ?? image.externalUrl ?? '',
          isCover: material.images.some((ownImage) => ownImage.isCover)
            ? false
            : image.isCover,
        }))
      : [];
    return [...modelImages, ...material.images];
  }, [material, publicImages]);

  useEffect(() => {
    let cancelled = false;
    setActiveIndex(0);

    if (sourceImages.length === 0) {
      setSlides([]);
      return () => {
        cancelled = true;
      };
    }

    void Promise.all(
      [...sourceImages]
        .sort(
          (first, second) =>
            Number(second.isCover) - Number(first.isCover) ||
            first.sortOrder - second.sortOrder,
        )
        .map(async (image) => {
          const src =
            image.externalUrl ||
            image.url ||
            (image.storagePath && image.storageBucket
              ? await createSignedStorageUrl(
                  image.storageBucket,
                  image.storagePath,
                  3600,
                ).catch(() => '')
              : '');
          return src ? { src, alt: title, imageFit: 'contain' as const } : null;
        }),
    ).then((resolved) => {
      if (!cancelled) setSlides(resolved.filter((slide) => slide !== null));
    });

    return () => {
      cancelled = true;
    };
  }, [material?.id, sourceImages, title]);

  const activeImage = slides[activeIndex];

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div
        className={cn(
          'relative overflow-hidden rounded-lg border border-border bg-muted/50',
          compact ? 'aspect-[4/3]' : 'h-64 sm:h-80',
        )}
      >
        {slides.length > 0 ? (
          <Lightbox
            plugins={[Inline]}
            inline={{
              className: 'material-gallery-inline size-full bg-transparent',
            }}
            slides={slides}
            index={activeIndex}
            carousel={{
              finite: true,
              imageFit: 'contain',
              padding: 0,
              spacing: 0,
            }}
            toolbar={{ buttons: [] }}
            render={{ buttonPrev: () => null, buttonNext: () => null }}
            on={{
              view: ({ index }) => setActiveIndex(index),
              click: ({ index }) => {
                setActiveIndex(index);
                setLightboxOpen(true);
              },
            }}
            labels={{
              Carousel: 'Thư viện ảnh thiết bị',
              Slide: 'Ảnh thiết bị',
              '{index} of {total}': '{index} / {total}',
            }}
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-1.5 px-3 text-center text-xs text-muted-foreground">
            <Boxes className="size-8 opacity-35" aria-hidden="true" />
            <span className="line-clamp-2">{title}</span>
          </div>
        )}
        {slides.length > 0 ? (
          <button
            type="button"
            aria-label={intl.formatMessage({
              id: 'project.materials.actions.expandImage',
            })}
            onClick={() => setLightboxOpen(true)}
            className="absolute right-2 top-2 z-10 flex size-8 items-center justify-center rounded-full bg-background/85 text-foreground shadow-sm transition-colors hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Maximize2 className="size-3.5" />
          </button>
        ) : null}
        {!compact ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-2 bg-gradient-to-t from-black/65 to-transparent px-4 py-3">
            <span className="truncate text-sm font-medium text-white">
              {activeImage?.alt ?? title}
            </span>
            {slides.length > 0 ? (
              <span className="shrink-0 rounded-full bg-black/40 px-2 py-0.5 text-[11px] font-semibold text-white">
                {activeIndex + 1}/{slides.length}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {slides.length > 1 ? (
        <div className="flex items-center justify-center gap-1.5">
          {slides.map((slide, index) => (
            <button
              key={`${slide.src}-${index}`}
              type="button"
              aria-label={`${intl.formatMessage({ id: 'project.materials.actions.viewImage' })} ${slide.alt}`}
              aria-current={index === activeIndex}
              onClick={() => setActiveIndex(index)}
              className={cn(
                'size-2 rounded-full transition-colors',
                index === activeIndex
                  ? 'bg-primary'
                  : 'bg-muted-foreground/30 hover:bg-muted-foreground/60',
              )}
            />
          ))}
        </div>
      ) : null}

      {!compact && slides.length > 1 ? (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {slides.map((slide, index) => (
            <button
              key={`${slide.src}-${index}-thumbnail`}
              type="button"
              onClick={() => setActiveIndex(index)}
              aria-label={`${intl.formatMessage({ id: 'project.materials.actions.viewImage' })} ${slide.alt}`}
              aria-current={index === activeIndex}
              className={cn(
                'relative size-16 shrink-0 overflow-hidden rounded-xl border-2 bg-muted/50 transition-colors',
                index === activeIndex
                  ? 'border-primary'
                  : 'border-border hover:border-muted-foreground/50',
              )}
            >
              <img
                src={slide.src}
                alt={slide.alt}
                className={cn(
                  'size-full object-contain transition-opacity',
                  index === activeIndex ? 'opacity-100' : 'opacity-70',
                )}
                loading="lazy"
              />
            </button>
          ))}
        </div>
      ) : null}

      <Lightbox
        open={lightboxOpen}
        close={() => setLightboxOpen(false)}
        slides={slides}
        index={activeIndex}
        plugins={[Zoom, Fullscreen]}
        carousel={{ finite: true, imageFit: 'contain' }}
        on={{ view: ({ index }) => setActiveIndex(index) }}
        labels={{
          Previous: 'Ảnh trước',
          Next: 'Ảnh sau',
          Close: 'Đóng',
          Slide: 'Ảnh thiết bị',
          Carousel: 'Thư viện ảnh thiết bị',
          Lightbox: 'Xem ảnh thiết bị',
          '{index} of {total}': '{index} / {total}',
        }}
      />
    </div>
  );
}

function MaterialDatasheetView({
  material,
  materialId,
  title,
  publicMode = false,
  publicBasicInfo,
  publicSpecifications,
  publicSafetyInspection,
  groupName,
  groupLoading,
  groupError,
  onRetryGroup,
  ownerName,
  representativeName,
  ownerLoading,
  ownerError,
  onRetryOwner,
  onOpenQrDialog,
}: {
  material?: Material;
  materialId: string;
  title: string;
  publicMode?: boolean;
  publicBasicInfo?: MaterialPublicDetail['basicInfo'];
  publicSpecifications?: MaterialPublicDetail['specifications'];
  publicSafetyInspection?: MaterialPublicDetail['safetyInspection'];
  groupName?: string;
  groupLoading: boolean;
  groupError: boolean;
  onRetryGroup: () => void;
  ownerName?: string;
  representativeName?: string | null;
  ownerLoading: boolean;
  ownerError: boolean;
  onRetryOwner?: () => void;
  onOpenQrDialog?: () => void;
}) {
  const intl = useIntl();
  const code = publicMode ? publicBasicInfo?.code : material?.code;
  const assetType = publicMode
    ? publicBasicInfo?.assetType
    : material?.assetType;
  const status = publicMode ? publicBasicInfo?.status : material?.status;
  const condition = publicMode
    ? publicBasicInfo?.condition
    : material?.condition;
  const description = publicMode
    ? publicBasicInfo?.description
    : material?.descriptionOverride || material?.modelSnapshot.description;
  const note = publicMode ? publicBasicInfo?.note : material?.note;

  const nextDueSchedule = useMemo(() => {
    const schedules = (publicSafetyInspection?.schedules ?? []).filter(
      (item) => item.enabled && item.nextDueDate,
    );
    if (schedules.length === 0) return null;
    return [...schedules].sort((a, b) =>
      (a.nextDueDate ?? '').localeCompare(b.nextDueDate ?? ''),
    )[0];
  }, [publicSafetyInspection?.schedules]);

  return (
    <article className="mx-auto flex w-full max-w-5xl flex-col gap-5 pb-4">
      {/* 1. Identity Header */}
      {(!publicMode || publicBasicInfo) && (
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {assetType ? (
              <MaterialAssetTypeBadge value={assetType} size="sm" />
            ) : null}
            {code ? (
              <span className="inline-flex items-center rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-xs font-medium text-foreground">
                {code}
              </span>
            ) : null}
            {status ? <MaterialStatusBadge value={status} /> : null}
            {condition ? <MaterialConditionBadge value={condition} /> : null}
          </div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {title}
          </h2>
        </div>
      )}

      {/* 2. Clean Compact Gallery Strip */}
      {(!publicMode || publicBasicInfo) && (
        <MaterialGalleryCard
          material={publicMode ? undefined : material}
          publicImages={publicMode ? publicBasicInfo?.images : undefined}
          title={title}
        />
      )}

      {/* 3. Management Metadata (4-column flat grid + QR item) */}
      {(!publicMode || publicBasicInfo) && (
        <section className="border-t border-border pt-4">
          <h3 className="mb-3 text-sm font-semibold text-foreground">
            {intl.formatMessage({
              id: 'project.materials.sections.materialInfo',
            })}
          </h3>
          <div className="grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-4">
            {code ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs text-muted-foreground">
                  {intl.formatMessage({
                    id: 'project.materials.sections.qr',
                  })}
                </span>
                <div className="flex size-16 shrink-0 items-center justify-center rounded-md border border-border bg-white p-1">
                  <MaterialQrCodeHoverCard
                    materialId={materialId}
                    materialCode={code}
                    size={56}
                    previewSize={240}
                    onClick={onOpenQrDialog}
                  />
                </div>
              </div>
            ) : null}
            <RailFact
              label={intl.formatMessage({
                id: 'project.materials.fields.group',
              })}
              value={publicMode ? publicBasicInfo?.groupName : groupName}
              pending={!publicMode && groupLoading}
              error={!publicMode && groupError}
              onRetry={!publicMode ? onRetryGroup : undefined}
            />
            <RailFact
              label={intl.formatMessage({
                id: 'project.materials.fields.managedBy',
              })}
              value={publicMode ? publicBasicInfo?.ownerName : ownerName}
              pending={!publicMode && ownerLoading}
              error={!publicMode && ownerError}
              onRetry={!publicMode ? onRetryOwner : undefined}
            />
            <RailFact
              label={intl.formatMessage({
                id: 'project.materials.fields.representative',
              })}
              value={
                publicMode
                  ? publicBasicInfo?.representativeName
                  : representativeName
              }
            />
            {nextDueSchedule?.nextDueDate ? (
              <RailFact
                label={intl.formatMessage({
                  id: 'project.materials.fields.nextInspectionDue',
                })}
                value={
                  <span className="tabular-nums">
                    {formatDate(nextDueSchedule.nextDueDate)}
                  </span>
                }
              />
            ) : null}
            {!publicMode && material ? (
              <>
                {material.modelSnapshot.manufacturer ? (
                  <RailFact
                    label={intl.formatMessage({
                      id: 'materialModels.fields.manufacturer',
                    })}
                    value={material.modelSnapshot.manufacturer}
                  />
                ) : null}
                {material.modelSnapshot.unit ? (
                  <RailFact
                    label={intl.formatMessage({
                      id: 'materialModels.fields.unit',
                    })}
                    value={material.modelSnapshot.unit}
                  />
                ) : null}
                {material.manufacturedDate ? (
                  <RailFact
                    label={intl.formatMessage({
                      id: 'project.materials.fields.manufacturedDate',
                    })}
                    value={
                      <span className="tabular-nums">
                        {formatDate(material.manufacturedDate)}
                      </span>
                    }
                  />
                ) : null}
                {material.placedIntoServiceDate ? (
                  <RailFact
                    label={intl.formatMessage({
                      id: 'project.materials.fields.placedIntoServiceDate',
                    })}
                    value={
                      <span className="tabular-nums">
                        {formatDate(material.placedIntoServiceDate)}
                      </span>
                    }
                  />
                ) : null}
                {material.expiryDate ? (
                  <RailFact
                    label={intl.formatMessage({
                      id: 'project.materials.fields.expiryDate',
                    })}
                    value={
                      <span className="tabular-nums">
                        {formatDate(material.expiryDate)}
                      </span>
                    }
                  />
                ) : null}
                {material.capitalSourceName ? (
                  <RailFact
                    label={intl.formatMessage({
                      id: 'project.materials.fields.capitalSource',
                    })}
                    value={material.capitalSourceName}
                  />
                ) : null}
                {material.unitPriceOverride !== null ||
                material.modelSnapshot.unitPriceDefault !== null ? (
                  <RailFact
                    label={intl.formatMessage({
                      id:
                        material.unitPriceOverride !== null
                          ? 'project.materials.fields.unitPriceOverride'
                          : 'materialModels.fields.unitPriceDefault',
                    })}
                    value={new Intl.NumberFormat(intl.locale, {
                      style: 'currency',
                      currency: 'VND',
                      maximumFractionDigits: 0,
                    }).format(
                      material.unitPriceOverride ??
                        material.modelSnapshot.unitPriceDefault!,
                    )}
                  />
                ) : null}
              </>
            ) : null}
          </div>
        </section>
      )}

      {/* 4. Description & Operational Note */}
      {(description?.trim() || note?.trim()) && (
        <section className="flex flex-col gap-2.5 border-t border-border pt-4">
          <h3 className="text-sm font-semibold text-foreground">
            {intl.formatMessage({
              id: 'project.materials.sections.description',
            })}
          </h3>
          {description?.trim() ? (
            <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
              {description}
            </p>
          ) : null}
          {note?.trim() ? (
            <div className="flex items-start gap-2.5 rounded-r-md border-l-2 border-primary bg-muted/40 px-3.5 py-2">
              <AlertTriangle
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
                {note}
              </p>
            </div>
          ) : null}
        </section>
      )}

      {/* 5. Printed QR Label (right after description) */}
      {(!publicMode || publicBasicInfo) && (
        <section className="border-t border-border pt-4">
          <MaterialQrLabelInlineRow
            materialId={materialId}
            publicMode={publicMode}
            publicPreview={publicBasicInfo?.lastPrintedLabel}
          />
        </section>
      )}

      {/* 6. Technical Specifications (clean hairline table, no card box) */}
      {(!publicMode || publicSpecifications != null) && (
        <section className="border-t border-border pt-4">
          <MaterialSpecificationsSection
            material={material}
            publicMode={publicMode}
            publicSpecifications={publicSpecifications}
          />
        </section>
      )}
    </article>
  );
}

function MaterialSpecificationsSection({
  material,
  publicMode = false,
  publicSpecifications,
}: {
  material?: Material;
  publicMode?: boolean;
  publicSpecifications?: MaterialPublicDetail['specifications'];
}) {
  const intl = useIntl();
  const specifications = useMemo(() => {
    if (publicMode) return publicSpecifications ?? [];
    if (!material) return [];
    const hiddenSpecificationIds = new Set(
      material.modelSnapshot.hiddenSpecificationIds ?? [],
    );
    const customSpecificationIds = new Set(
      (material.modelSnapshot.customSpecifications ?? []).map(
        (specification) => specification.id,
      ),
    );
    return [
      ...material.modelSnapshot.specifications,
      ...(material.modelSnapshot.customSpecifications ?? []),
    ]
      .filter((specification) => !hiddenSpecificationIds.has(specification.id))
      .map((specification) => {
        const hasOverride = Object.prototype.hasOwnProperty.call(
          material.specificationOverrides,
          specification.id,
        );
        const isCustom = customSpecificationIds.has(specification.id);
        const values = hasOverride
          ? material.specificationOverrides[specification.id]
          : isCustom
            ? specification.values
            : specification.values.length === 1
              ? [specification.values[0]]
              : [];
        const labelsByValue = new Map(
          specification.values.map((value, index) => [
            value,
            specification.valueLabels[index],
          ]),
        );
        const labelOverrides =
          material.specificationOverrideLabels[specification.id] ?? [];

        return {
          ...specification,
          values,
          valueLabels:
            specification.dataType === 'color'
              ? values.map((value, index) =>
                  Object.prototype.hasOwnProperty.call(labelOverrides, index)
                    ? labelOverrides[index]
                    : (labelsByValue.get(value) ?? ''),
                )
              : specification.valueLabels,
        };
      });
  }, [material, publicMode, publicSpecifications]);

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-foreground">
        {intl.formatMessage({
          id: 'project.materials.sections.specifications',
        })}
      </h3>
      {publicMode && publicSpecifications == null ? (
        <PublicHiddenContent />
      ) : specifications.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {intl.formatMessage({
            id: 'project.materials.empty.specifications',
          })}
        </p>
      ) : (
        <table className="w-full table-fixed text-left text-sm">
          <colgroup>
            <col className="w-[38%]" />
            <col className="w-[62%]" />
          </colgroup>
          <tbody>
            {specifications.map((specification) => (
              <tr
                key={specification.id}
                className="border-b border-border/80 last:border-b-0"
              >
                <td className="py-2.5 pr-4 align-top text-muted-foreground">
                  {specification.name}
                </td>
                <td className="py-2.5 align-top font-medium text-foreground">
                  {specification.values.length > 0
                    ? specification.values
                        .map((value, index) => {
                          if (specification.dataType === 'color') {
                            return (
                              specification.valueLabels[index]?.trim() || value
                            );
                          }
                          if (specification.dataType === 'boolean') {
                            return value === 'true'
                              ? intl.formatMessage({
                                  id: 'project.materials.boolean.true',
                                })
                              : intl.formatMessage({
                                  id: 'project.materials.boolean.false',
                                });
                          }
                          if (specification.dataType === 'date') {
                            const parsed = new Date(value);
                            if (!Number.isNaN(parsed.getTime())) {
                              return formatDate(parsed);
                            }
                          }
                          return value;
                        })
                        .join(', ')
                    : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function MaterialQrLabelInlineRow({
  materialId,
  publicMode = false,
  publicPreview,
}: {
  materialId: string;
  publicMode?: boolean;
  publicPreview?: NonNullable<
    MaterialPublicDetail['basicInfo']
  >['lastPrintedLabel'];
}) {
  const intl = useIntl();
  const navigate = useNavigate();
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const printSnapshotQuery = useMaterialLabelPrintSnapshotQuery(
    materialId,
    !publicMode,
  );
  const printSnapshot = printSnapshotQuery.data;
  const previewSvg = publicMode
    ? publicPreview?.previewSvg
    : printSnapshot?.previewSvg;
  const widthMm = publicMode
    ? publicPreview?.widthMm
    : printSnapshot?.templateSnapshot?.widthMm;
  const heightMm = publicMode
    ? publicPreview?.heightMm
    : printSnapshot?.templateSnapshot?.heightMm;
  const previewSrc = previewSvg
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(previewSvg)}`
    : null;
  const lastPrintedLabelAlt = intl.formatMessage({
    id: 'project.materials.states.lastPrintedLabel',
  });
  const lightboxSlide = useMemo(() => {
    if (!previewSvg) return null;
    const targetWidth = 1600;
    let ratio = 1 / 2.5;
    if (widthMm && heightMm && widthMm > 0 && heightMm > 0) {
      ratio = heightMm / widthMm;
    } else {
      const viewBoxMatch =
        /viewBox\s*=\s*["']\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)/i.exec(
          previewSvg,
        );
      if (viewBoxMatch) {
        const vw = Number(viewBoxMatch[1]);
        const vh = Number(viewBoxMatch[2]);
        if (vw > 0 && vh > 0) ratio = vh / vw;
      }
    }
    const targetHeight = Math.max(120, Math.round(targetWidth * ratio));
    const upscaledSvg = previewSvg.replace(/<svg\b[^>]*>/i, (openTag) => {
      const cleaned = openTag
        .replace(/\swidth\s*=\s*["'][^"']*["']/gi, '')
        .replace(/\sheight\s*=\s*["'][^"']*["']/gi, '');
      return cleaned.replace(
        />$/,
        ` width="${targetWidth}" height="${targetHeight}">`,
      );
    });
    return {
      src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(upscaledSvg)}`,
      alt: lastPrintedLabelAlt,
      width: targetWidth,
      height: targetHeight,
    };
  }, [heightMm, lastPrintedLabelAlt, previewSvg, widthMm]);

  const handleOpenPrintPage = () => {
    const selectionKey = storeMaterialLabelSelection([materialId]);
    navigate(ROUTES.PROJECT.MATERIAL_LABEL_PRINT, {
      state: {
        [MATERIAL_LABEL_SELECTION_STATE_KEY]: selectionKey,
        ...(printSnapshot?.templateId
          ? { templateId: printSnapshot.templateId }
          : {}),
      },
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-sm font-semibold text-foreground">
        {intl.formatMessage({
          id: 'project.materials.sections.printedQrLabel',
        })}
      </h3>
      {!publicMode && printSnapshotQuery.isPending ? (
        <Skeleton className="h-16 w-48 rounded-md" />
      ) : previewSrc ? (
        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            aria-label={lastPrintedLabelAlt}
            className="flex cursor-zoom-in items-center justify-center rounded-lg border border-border bg-white p-2 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <img
              src={previewSrc}
              alt={lastPrintedLabelAlt}
              className="max-h-16 max-w-[200px] object-contain"
            />
          </button>
          <div className="flex flex-col gap-1.5">
            {widthMm && heightMm ? (
              <span className="text-xs text-muted-foreground tabular-nums">
                {widthMm} × {heightMm} mm
              </span>
            ) : null}
            {!publicMode ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleOpenPrintPage}
              >
                <Printer className="size-3.5" />
                {intl.formatMessage({
                  id: 'project.materials.actions.printLabel',
                })}
              </Button>
            ) : null}
          </div>
          {lightboxSlide ? (
            <Lightbox
              open={lightboxOpen}
              close={() => setLightboxOpen(false)}
              slides={[lightboxSlide]}
              plugins={[Zoom, Fullscreen]}
              carousel={{ finite: true, imageFit: 'contain' }}
              zoom={{
                maxZoomPixelRatio: 5,
                scrollToZoom: true,
                doubleTapDelay: 250,
              }}
              render={{ buttonPrev: () => null, buttonNext: () => null }}
            />
          ) : null}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted-foreground">
            {intl.formatMessage({
              id: 'project.materials.states.notPrintedLabel',
            })}
          </p>
          {!publicMode ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOpenPrintPage}
            >
              <Printer className="size-3.5" />
              {intl.formatMessage({
                id: 'project.materials.actions.printLabel',
              })}
            </Button>
          ) : null}
        </div>
      )}
    </div>
  );
}

function RailFact({
  label,
  value,
  pending = false,
  error = false,
  onRetry,
}: {
  label: string;
  value?: ReactNode;
  pending?: boolean;
  error?: boolean;
  onRetry?: () => void;
}) {
  const intl = useIntl();
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      {pending ? (
        <Skeleton className="h-4 w-32 rounded" />
      ) : error ? (
        <span className="flex items-center gap-2 text-xs text-destructive">
          <span>
            {intl.formatMessage({ id: 'project.materials.states.loadFailed' })}
          </span>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="font-medium underline underline-offset-2"
            >
              {intl.formatMessage({ id: 'project.materials.actions.retry' })}
            </button>
          ) : null}
        </span>
      ) : (
        <span className="break-words text-sm font-medium text-foreground">
          {value || '—'}
        </span>
      )}
    </div>
  );
}
