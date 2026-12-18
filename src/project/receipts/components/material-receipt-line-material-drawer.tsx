import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { useCustodiansQuery } from '@/project/custodians/hooks/use-custodians';
import { MATERIAL_MODEL_IMAGES_BUCKET } from '@/project/material-models/api/material-models.api';
import { MaterialModelGalleryCard } from '@/project/material-models/forms/material-model-gallery-card';
import type {
  MaterialModel,
  MaterialPublicDisplaySettings,
} from '@/project/material-models/model/material-model';
import {
  DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS,
  mapPublicSpecificationSettings,
} from '@/project/material-models/model/material-model';
import { MaterialSpecificationsTable } from '@/project/material-models/table/material-specifications-table';
import { SafetyInspectionTypeConfigs } from '@/project/material-safety-inspections/components/safety-inspection-type-configs';
import { safetyInspectionChecklistSchema } from '@/project/material-safety-inspections/model/safety-inspection-checklist';
import type { SaveSafetyInspectionTypeConfigInput } from '@/project/material-safety-inspections/model/safety-inspection-type-config';
import { MATERIAL_IMAGES_BUCKET } from '@/project/materials/api/materials.api';
import { MaterialOwnerCard } from '@/project/materials/components/material-owner-card';
import {
  MaterialForm,
  useMaterialForm,
} from '@/project/materials/forms/material-form.generated';
import { materialFormSchema } from '@/project/materials/forms/material-form.schema';
import type { MaterialFormSchemaValues } from '@/project/materials/forms/material-form.schema';
import { useMaterialCapitalSourcesQuery } from '@/project/materials/hooks/use-material-capital-sources';
import type {
  Material,
  MaterialCondition,
  MaterialFormValues,
  MaterialImageDraft,
  MaterialOwnerSnapshotDraft,
  SaveMaterialInput,
} from '@/project/materials/model/material';
import { getMaterialInspectionSettings } from '@/project/materials/model/material';
import { ClipboardCheck, Eye, Info, SlidersHorizontal } from 'lucide-react';
import type { FieldPath } from 'react-hook-form';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';
import { getApiErrorMessage } from '@/lib/errors';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageLoading } from '@/components/ui/loading';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import type {
  MaterialReceiptRepresentative,
  MaterialReceiptRepresentativeInput,
} from '../model/material-receipt';

interface MaterialReceiptLineMaterialDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  model: MaterialModel | null | undefined;
  modelLoading?: boolean;
  modelError?: unknown;
  onRetryModel?: () => void;
  quantity: number;
  warehouseId: string;
  materialId?: string | null;
  material?: Material | null;
  representative?: MaterialReceiptRepresentative | null;
  mode: 'view' | 'edit';
  requiresReason?: boolean;
  onSave?: (
    representative: MaterialReceiptRepresentativeInput,
    reason: string,
  ) => void | boolean | Promise<void | boolean>;
  onSaveMaterial?: (
    input: SaveMaterialInput,
  ) => void | boolean | Promise<void | boolean>;
  isSaving?: boolean;
}

function hasIncompleteInspectionConfig(
  configs: SaveSafetyInspectionTypeConfigInput[],
): boolean {
  return configs.some((config) => {
    if (config.removed) return false;

    const isEnabledOverride =
      !config.isNew &&
      Boolean(config.catalogTypeId) &&
      config.enabled !== null &&
      !config.typeName.trim() &&
      config.checklist === null &&
      config.intervalValue === null &&
      config.intervalUnit === null;
    if (isEnabledOverride) return false;

    return (
      !config.catalogTypeId ||
      !config.typeName.trim() ||
      config.enabled === null ||
      !Number.isInteger(config.intervalValue) ||
      (config.intervalValue ?? 0) < 1 ||
      !config.intervalUnit ||
      !config.checklist?.length ||
      !safetyInspectionChecklistSchema.safeParse(config.checklist).success
    );
  });
}

function mapMaterialToDrawerFormValues(
  material: Material,
): MaterialFormSchemaValues {
  const inspectionSettings = getMaterialInspectionSettings(material);
  return {
    code: material.code,
    codeMode: 'manual',
    assetType: material.assetType ?? null,
    modelId: material.modelId,
    useModelImages: material.useModelImages,
    serialNumber: material.serialNumber ?? '',
    linkedCodes: material.linkedCodes.map((code) => ({ ...code })),
    placedIntoServiceDate: material.placedIntoServiceDate ?? '',
    manufacturedDate: material.manufacturedDate ?? '',
    expiryDate: material.expiryDate ?? '',
    capitalSourceId: material.capitalSourceId ?? '',
    unitPriceOverride: material.unitPriceOverride,
    isActive: material.isActive,
    nameOverride: material.nameOverride ?? '',
    descriptionOverride: material.descriptionOverride ?? '',
    unit: material.modelSnapshot.unit,
    ownerPartyId: material.ownerPartyId ?? '',
    ownerSnapshot: {
      kind: material.ownerSnapshot.kind,
      code: material.ownerSnapshot.code,
      name: material.ownerSnapshot.name,
      representativeName: material.ownerSnapshot.representativeName,
      phone: material.ownerSnapshot.phone,
      email: material.ownerSnapshot.email,
      departmentId: material.ownerSnapshot.departmentId,
      departmentCode: material.ownerSnapshot.departmentCode,
      departmentName: material.ownerSnapshot.departmentName,
      teamId: material.ownerSnapshot.teamId,
      teamCode: material.ownerSnapshot.teamCode,
      teamName: material.ownerSnapshot.teamName,
      employeeId: material.ownerSnapshot.employeeId,
      scopePartyId: material.ownerSnapshot.scopePartyId,
    },
    condition: material.condition,
    note: material.note ?? '',
    specificationOverrides: { ...material.specificationOverrides },
    specificationOverrideLabels: {
      ...material.specificationOverrideLabels,
    },
    inspectionSettingsOverrideEnabled:
      material.inspectionSettingsOverrideEnabled,
    requiresInspectionOverride: inspectionSettings.requiresInspection,
    inspectionIntervalValueOverride: inspectionSettings.inspectionIntervalValue,
    inspectionIntervalUnitOverride: inspectionSettings.inspectionIntervalUnit,
    safetyInspectionChecklistOverrideEnabled:
      material.safetyInspectionChecklistOverrideEnabled,
    safetyInspectionChecklistOverride:
      material.safetyInspectionChecklistOverride ?? [],
  };
}

export function MaterialReceiptLineMaterialDrawer({
  open,
  onOpenChange,
  model,
  modelLoading = false,
  modelError,
  onRetryModel,
  quantity,
  warehouseId,
  materialId = null,
  material = null,
  representative,
  mode,
  requiresReason = false,
  onSave,
  onSaveMaterial,
  isSaving = false,
}: MaterialReceiptLineMaterialDrawerProps) {
  const intl = useIntl();
  const readOnly = mode === 'view';
  const form = useMaterialForm();
  const [images, setImages] = useState<MaterialImageDraft[]>([]);
  const [publicDisplaySettings, setPublicDisplaySettings] =
    useState<MaterialPublicDisplaySettings>(
      DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS,
    );
  const [publicSpecificationSettings, setPublicSpecificationSettings] =
    useState<Record<string, boolean>>({});
  const [inspectionConfigs, setInspectionConfigs] = useState<
    SaveSafetyInspectionTypeConfigInput[]
  >([]);
  const [hiddenSpecificationIds, setHiddenSpecificationIds] = useState<
    string[]
  >([]);
  const [inspectionTypeCount, setInspectionTypeCount] = useState(0);
  const [activeTab, setActiveTab] = useState('general');
  const [reason, setReason] = useState('');
  const useModelImages = form.watch('useModelImages');
  const displayedImages = useMemo(() => {
    if (!material || !useModelImages) return images;
    const modelImages = material.modelImages.map((image) => ({
      ...image,
      url: image.url ?? '',
      storageBucket: MATERIAL_MODEL_IMAGES_BUCKET,
    }));
    return [...modelImages, ...images];
  }, [images, material, useModelImages]);
  const inheritedImageIds = useMemo(
    () =>
      material && useModelImages
        ? material.modelImages.map((image) => image.id)
        : [],
    [material, useModelImages],
  );
  const custodiansQuery = useCustodiansQuery(open, open);
  const capitalSourcesQuery = useMaterialCapitalSourcesQuery(
    open && mode === 'edit',
  );
  const warehouse = custodiansQuery.data?.find(
    (party) => party.id === warehouseId,
  );
  const currentModel = model ?? undefined;
  const sourceSpecifications = material
    ? material.modelSnapshot.specifications
    : (currentModel?.effectiveSpecifications ?? currentModel?.specifications);
  const snapshotSpecifications =
    sourceSpecifications?.filter(
      (specification) => !hiddenSpecificationIds.includes(specification.id),
    ) ?? null;
  const showInspectionTab = true;
  const inspectionScopeId =
    materialId ?? (representative?.id || model?.id || '');
  const isLoading =
    custodiansQuery.isPending ||
    (mode === 'edit' && capitalSourcesQuery.isPending);
  const loadError =
    custodiansQuery.error ??
    (mode === 'edit' ? capitalSourcesQuery.error : undefined);

  useEffect(() => {
    if (!open || !model) return;
    if (material) {
      form.reset(mapMaterialToDrawerFormValues(material));
      setImages(material.images);
      setPublicDisplaySettings(
        material.publicDisplaySettings ??
          material.modelSnapshot.publicDisplaySettings ??
          DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS,
      );
      setPublicSpecificationSettings(
        mapPublicSpecificationSettings(
          material.modelSnapshot.specifications,
          material.publicSpecificationSettings,
        ),
      );
      setHiddenSpecificationIds(
        material.modelSnapshot.hiddenSpecificationIds ?? [],
      );
      setInspectionConfigs([]);
      setActiveTab('general');
      setReason('');
      return;
    }
    const baseSnapshot: MaterialOwnerSnapshotDraft = {
      kind: 'warehouse',
      code: warehouse?.code ?? '',
      name: warehouse?.name ?? '',
      representativeName: warehouse?.representativeName ?? '',
      phone: warehouse?.phone ?? '',
      email: warehouse?.email ?? '',
    };
    const baseValues: MaterialFormSchemaValues = {
      code: 'REPRESENTATIVE',
      codeMode: 'auto',
      assetType: model.assetType ?? null,
      modelId: model.id,
      nameOverride: '',
      descriptionOverride: '',
      unit: model.unit,
      serialNumber: '',
      linkedCodes: [],
      placedIntoServiceDate: '',
      manufacturedDate: '',
      expiryDate: '',
      capitalSourceId: '',
      unitPriceOverride: null,
      isActive: true,
      ownerPartyId: warehouseId,
      ownerSnapshot: baseSnapshot,
      condition: 'good',
      note: '',
      specificationOverrides: {},
      specificationOverrideLabels: {},
      inspectionSettingsOverrideEnabled: false,
      requiresInspectionOverride: model.requiresInspection,
      inspectionIntervalValueOverride: model.inspectionIntervalValue,
      inspectionIntervalUnitOverride: model.inspectionIntervalUnit,
      safetyInspectionChecklistOverrideEnabled: false,
      safetyInspectionChecklistOverride: [],
    };
    const savedValues = representative?.materialValues;
    const savedInspectionConfigs = savedValues?.inspectionConfigs ?? [];
    const savedFormValues = { ...(savedValues ?? {}) };
    delete (
      savedFormValues as Partial<
        MaterialReceiptRepresentative['materialValues']
      >
    ).inspectionConfigs;
    form.reset({
      ...baseValues,
      ...savedFormValues,
      code: savedValues?.code || 'REPRESENTATIVE',
      modelId: model.id,
      serialNumber: '',
      ownerPartyId: warehouseId,
      ownerSnapshot: savedValues?.ownerSnapshot ?? baseSnapshot,
      condition: 'good',
    });
    const savedImages = representative?.images;
    setImages(
      savedImages?.length
        ? savedImages
        : (model.images ?? []).map((image) => ({
            ...image,
            storageBucket: MATERIAL_MODEL_IMAGES_BUCKET,
          })),
    );
    const defaults =
      representative?.publicDisplaySettings ?? model.publicDisplaySettings;
    setPublicDisplaySettings(
      defaults ?? DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS,
    );
    setPublicSpecificationSettings(
      mapPublicSpecificationSettings(
        model.effectiveSpecifications ?? model.specifications,
        representative?.publicSpecificationSettings,
      ),
    );
    setHiddenSpecificationIds(savedValues?.hiddenSpecificationIds ?? []);
    setInspectionConfigs(
      materialId
        ? []
        : savedInspectionConfigs.map((config) => {
            const hasMaterialConfigValues = Boolean(
              !config.removed &&
              (config.typeName.trim() ||
                config.checklist !== null ||
                config.intervalValue !== null ||
                config.intervalUnit !== null),
            );
            return {
              ...config,
              scopeKind: 'material',
              scopeId: inspectionScopeId,
              isNew: config.isNew || hasMaterialConfigValues,
            };
          }),
    );
    setActiveTab('general');
    setReason('');
  }, [
    form,
    inspectionScopeId,
    material,
    materialId,
    model,
    open,
    representative,
    warehouse,
    warehouseId,
  ]);

  const submitValues = async (values: MaterialFormSchemaValues) => {
    if (readOnly || (requiresReason && !reason.trim())) return;
    if (
      displayedImages.length > 0 &&
      !displayedImages.some((image) => image.isCover)
    ) {
      return;
    }
    if (hasIncompleteInspectionConfig(inspectionConfigs)) {
      toast.error(
        intl.formatMessage({
          id: 'project.materials.safetyInspection.typeConfig.tabError',
        }),
      );
      setActiveTab('inspection');
      return;
    }
    if (material) {
      if (!onSaveMaterial) return;
      const selectedModel = model!;
      const { codeMode: _codeMode, ...formValues } = values;
      const materialValues: MaterialFormValues = {
        ...formValues,
        code: material.code,
        hiddenSpecificationIds,
        nameOverride:
          values.nameOverride.trim() === selectedModel.name.trim()
            ? ''
            : values.nameOverride,
        descriptionOverride:
          values.descriptionOverride.trim() === selectedModel.description.trim()
            ? ''
            : values.descriptionOverride,
        condition: values.condition as MaterialCondition,
      };
      const saveResult = await onSaveMaterial({
        id: material.id,
        expectedVersion: material.version,
        values: materialValues,
        images,
        previousImages: material.images,
        publicDisplaySettings,
        publicSpecificationSettings,
        inspectionConfigs,
      });
      if (saveResult !== false) onOpenChange(false);
      return;
    }
    if (!onSave) return;
    const saveResult = await onSave(
      {
        materialValues: {
          ...values,
          inspectionConfigs,
          code: 'REPRESENTATIVE',
          modelId: model!.id,
          ownerPartyId: warehouseId,
          ownerSnapshot: warehouse
            ? {
                kind: 'warehouse',
                code: warehouse.code,
                name: warehouse.name,
                representativeName: warehouse.representativeName ?? '',
                phone: warehouse.phone ?? '',
                email: warehouse.email ?? '',
              }
            : values.ownerSnapshot,
          hiddenSpecificationIds,
        },
        images,
        publicDisplaySettings,
        publicSpecificationSettings,
      },
      reason.trim(),
    );
    if (saveResult !== false) onOpenChange(false);
  };

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const currentValues = form.getValues();
    const validation = materialFormSchema.safeParse({
      ...currentValues,
      codeMode: currentValues.codeMode ?? 'auto',
      linkedCodes: currentValues.linkedCodes ?? [],
      ...(warehouseId
        ? {}
        : {
            ownerPartyId: '',
            ownerSnapshot: {
              ...currentValues.ownerSnapshot,
              kind: 'other' as const,
              name: currentValues.ownerSnapshot?.name || 'Kho chưa chọn',
            },
          }),
    });
    form.clearErrors();
    if (!validation.success) {
      const firstError = validation.error.issues[0]?.message;
      if (firstError) toast.error(firstError);
      for (const issue of validation.error.issues) {
        if (issue.path.length === 0) continue;
        form.setError(
          issue.path.join('.') as FieldPath<MaterialFormSchemaValues>,
          {
            type: 'manual',
            message: issue.message,
          },
        );
      }
      return;
    }

    void submitValues({
      ...validation.data,
      ownerPartyId: currentValues.ownerPartyId,
      ownerSnapshot: currentValues.ownerSnapshot,
    });
  };

  return (
    <Drawer open={open} onOpenChange={onOpenChange} direction="bottom">
      <DrawerContent className="top-auto bottom-0 h-[min(92dvh,68rem)] max-h-[calc(100dvh-1rem)] rounded-t-xl [&>div:first-child]:hidden">
        <DrawerHeader className="shrink-0 border-b border-border px-6 py-4 text-left">
          <DrawerTitle>
            {intl.formatMessage({
              id:
                mode === 'view'
                  ? 'project.materials.page.detailTitle'
                  : 'project.materials.page.editTitle',
            })}
          </DrawerTitle>
          <DrawerDescription>
            {material?.code ?? model?.name ?? ''}
            {material
              ? ` · ${material.nameOverride?.trim() || model?.name}`
              : null}
            {!material ? (
              <>
                {' · '}
                {intl.formatMessage({ id: 'receipts.fields.quantity' })}:{' '}
                {quantity}
              </>
            ) : null}
          </DrawerDescription>
        </DrawerHeader>
        {modelLoading ? (
          <PageLoading
            label={intl.formatMessage({ id: 'common.state.loading' })}
          />
        ) : !model ? (
          <div className="flex min-h-0 flex-1 items-center justify-center p-6">
            <ErrorState
              title={intl.formatMessage({
                id: 'project.materials.errors.loadDetailTitle',
              })}
              description={getApiErrorMessage(modelError)}
              onRetry={onRetryModel}
            />
          </div>
        ) : isLoading ? (
          <PageLoading
            label={intl.formatMessage({ id: 'common.state.loading' })}
          />
        ) : loadError ? (
          <div className="p-6">
            <ErrorState
              title={intl.formatMessage({
                id: 'project.materials.errors.loadDetailTitle',
              })}
              description={getApiErrorMessage(loadError)}
              onRetry={() => {
                void custodiansQuery.refetch();
                if (mode === 'edit') void capitalSourcesQuery.refetch();
              }}
            />
          </div>
        ) : (
          <form
            id="receipt-representative-form"
            onSubmit={handleSave}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto px-4 py-4 lg:px-6 xl:grid-cols-[minmax(0,0.35fr)_minmax(0,0.65fr)] xl:grid-rows-[minmax(0,1fr)_auto] xl:overflow-hidden">
              <div className="min-h-0 xl:row-span-2">
                <MaterialModelGalleryCard
                  images={displayedImages}
                  messagePrefix="project.materials.gallery"
                  readOnly={readOnly}
                  readOnlyImageIds={inheritedImageIds}
                  onImagesChange={(nextImages) =>
                    setImages(
                      nextImages
                        .filter(
                          (image) => !inheritedImageIds.includes(image.id),
                        )
                        .map((image) =>
                          image.file
                            ? {
                                ...image,
                                storageBucket: MATERIAL_IMAGES_BUCKET,
                              }
                            : image,
                        ),
                    )
                  }
                />
              </div>
              <Tabs
                value={activeTab}
                onValueChange={setActiveTab}
                className="flex min-h-[32rem] min-w-0 flex-col"
              >
                <TabsList variant="line" size="md" className="w-full">
                  <TabsTrigger value="general">
                    <Info className="size-4" />
                    {intl.formatMessage({
                      id: 'project.materials.tabs.general',
                    })}
                  </TabsTrigger>
                  <TabsTrigger
                    value="technical"
                    count={snapshotSpecifications?.length ?? 0}
                  >
                    <SlidersHorizontal className="size-4" />
                    {intl.formatMessage({
                      id: 'project.materials.tabs.specifications',
                    })}
                  </TabsTrigger>
                  {showInspectionTab ? (
                    <TabsTrigger value="inspection" count={inspectionTypeCount}>
                      <ClipboardCheck className="size-4" />
                      {intl.formatMessage({
                        id: 'project.materials.tabs.safetyChecklist',
                      })}
                    </TabsTrigger>
                  ) : null}
                </TabsList>
                <TabsContent
                  value="general"
                  className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto"
                >
                  <Card className="shrink-0">
                    <CardHeader className="px-5 py-4">
                      <CardTitle className="text-base">
                        {intl.formatMessage({
                          id: 'project.materials.tabs.general',
                        })}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-5 pt-1">
                      <MaterialForm
                        id="receipt-representative-form"
                        mode="edit"
                        hideCode
                        form={form}
                        onSubmit={() => undefined}
                        readOnly={readOnly}
                        models={[model]}
                        capitalSourceIdOptions={(capitalSourcesQuery.data ?? [])
                          .map((source) => ({
                            value: source.id,
                            label: source.name,
                          }))
                          .concat(
                            material?.capitalSourceId
                              ? [
                                  {
                                    value: material.capitalSourceId,
                                    label:
                                      material.capitalSourceName ??
                                      material.capitalSourceId,
                                  },
                                ]
                              : [],
                          )}
                        renderFormElement={false}
                      />
                    </CardContent>
                  </Card>
                  <MaterialOwnerCard
                    form={form}
                    parties={custodiansQuery.data ?? []}
                    readOnly
                  />
                  <Card className="shrink-0">
                    <CardHeader className="px-5 py-4">
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Eye className="size-4 text-primary" />
                        {intl.formatMessage({
                          id: 'project.materials.form.publicDisplay.title',
                        })}
                      </CardTitle>
                    </CardHeader>
                    <CardContent
                      className={
                        readOnly
                          ? 'space-y-4 p-5 pt-1'
                          : 'grid grid-cols-2 items-center gap-4 p-5 pt-1'
                      }
                    >
                      {readOnly ? (
                        (
                          [
                            [
                              'basicInfo',
                              'project.materials.form.publicDisplay.basicInfo',
                            ],
                            [
                              'specifications',
                              'project.materials.form.publicDisplay.specifications',
                            ],
                            [
                              'safetyInspection',
                              'project.materials.form.publicDisplay.safetyInspection',
                            ],
                          ] as const
                        ).map(([key, labelId]) => (
                          <div
                            key={key}
                            className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)]"
                          >
                            <Label>{intl.formatMessage({ id: labelId })}</Label>
                            <Input
                              value={intl.formatMessage({
                                id: publicDisplaySettings[key]
                                  ? 'project.materials.form.publicDisplay.enabled'
                                  : 'project.materials.form.publicDisplay.disabled',
                              })}
                              readOnly
                            />
                          </div>
                        ))
                      ) : (
                        <>
                          <div className="col-span-2 flex items-center gap-3">
                            <Checkbox
                              id="receipt-rep-public-basic"
                              checked={publicDisplaySettings.basicInfo}
                              onCheckedChange={(value) =>
                                setPublicDisplaySettings((current) => ({
                                  ...current,
                                  basicInfo: value === true,
                                }))
                              }
                            />
                            <Label htmlFor="receipt-rep-public-basic">
                              {intl.formatMessage({
                                id: 'project.materials.form.publicDisplay.basicInfo',
                              })}
                            </Label>
                          </div>
                          <div className="flex items-center gap-3">
                            <Checkbox
                              id="receipt-rep-public-specs"
                              checked={publicDisplaySettings.specifications}
                              disabled={!publicDisplaySettings.basicInfo}
                              onCheckedChange={(value) =>
                                setPublicDisplaySettings((current) => ({
                                  ...current,
                                  specifications: value === true,
                                }))
                              }
                            />
                            <Label htmlFor="receipt-rep-public-specs">
                              {intl.formatMessage({
                                id: 'project.materials.form.publicDisplay.specifications',
                              })}
                            </Label>
                          </div>
                          <div className="flex items-center gap-3">
                            <Checkbox
                              id="receipt-rep-public-inspection"
                              checked={publicDisplaySettings.safetyInspection}
                              disabled={!publicDisplaySettings.basicInfo}
                              onCheckedChange={(value) =>
                                setPublicDisplaySettings((current) => ({
                                  ...current,
                                  safetyInspection: value === true,
                                }))
                              }
                            />
                            <Label htmlFor="receipt-rep-public-inspection">
                              {intl.formatMessage({
                                id: 'project.materials.form.publicDisplay.safetyInspection',
                              })}
                            </Label>
                          </div>
                        </>
                      )}
                    </CardContent>
                  </Card>
                </TabsContent>
                <TabsContent
                  value="technical"
                  className="min-h-[32rem] overflow-hidden"
                >
                  <Card className="min-h-[32rem] overflow-hidden">
                    <MaterialSpecificationsTable
                      mode="material"
                      readOnly={readOnly}
                      specifications={snapshotSpecifications}
                      customSpecifications={
                        material?.modelSnapshot.customSpecifications ?? []
                      }
                      publicVisibilityDisabled={
                        !publicDisplaySettings.basicInfo
                      }
                      values={form.watch('specificationOverrides') ?? {}}
                      valueLabels={
                        form.watch('specificationOverrideLabels') ?? {}
                      }
                      publicSettings={publicSpecificationSettings}
                      onPublicSettingsChange={setPublicSpecificationSettings}
                      onChange={(next) =>
                        form.setValue('specificationOverrides', next, {
                          shouldDirty: true,
                          shouldValidate: true,
                        })
                      }
                      onValueLabelsChange={(next) =>
                        form.setValue('specificationOverrideLabels', next, {
                          shouldDirty: true,
                          shouldValidate: true,
                        })
                      }
                      onRemoveSpecifications={(ids) =>
                        setHiddenSpecificationIds((current) =>
                          Array.from(new Set([...current, ...ids])),
                        )
                      }
                    />
                  </Card>
                </TabsContent>
                {showInspectionTab ? (
                  <TabsContent
                    value="inspection"
                    className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto"
                  >
                    <SafetyInspectionTypeConfigs
                      scopeKind="material"
                      scopeId={inspectionScopeId || model.id}
                      scopeExists={Boolean(materialId)}
                      inheritedScopeKind="model"
                      inheritedScopeId={model.id}
                      deferSave
                      canManage={!readOnly}
                      readOnly={readOnly}
                      initialDrafts={materialId ? [] : inspectionConfigs}
                      onDraftsChange={
                        readOnly ? undefined : setInspectionConfigs
                      }
                      showMaterialSchedules={false}
                      onAppliedCountChange={setInspectionTypeCount}
                    />
                  </TabsContent>
                ) : null}
              </Tabs>
              {requiresReason ? (
                <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)] xl:col-start-2">
                  <Label htmlFor="receipt-representative-reason">
                    {intl.formatMessage({ id: 'receipts.fields.reason' })}
                    <span className="ml-1 text-destructive">*</span>
                  </Label>
                  <Textarea
                    id="receipt-representative-reason"
                    rows={2}
                    value={reason}
                    readOnly={readOnly}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </div>
              ) : null}
            </div>
            <DrawerFooter className="shrink-0 flex-row justify-end border-t border-border px-6 py-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                {intl.formatMessage({
                  id: readOnly
                    ? 'common.actions.close'
                    : 'common.actions.cancel',
                })}
              </Button>
              {!readOnly ? (
                <Button
                  type="submit"
                  variant="primary"
                  loading={isSaving}
                  loadingText={intl.formatMessage({
                    id: 'common.state.saving',
                  })}
                  disabled={
                    (requiresReason && !reason.trim()) ||
                    (displayedImages.length > 0 &&
                      !displayedImages.some((image) => image.isCover)) ||
                    (material ? !onSaveMaterial : !onSave)
                  }
                >
                  {intl.formatMessage({ id: 'common.actions.save' })}
                </Button>
              ) : null}
            </DrawerFooter>
          </form>
        )}
      </DrawerContent>
    </Drawer>
  );
}
