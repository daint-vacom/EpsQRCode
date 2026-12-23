import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildPath, ROUTES } from '@/constants/routes';
import { useCustodiansQuery } from '@/project/custodians/hooks/use-custodians';
import { MATERIAL_MODEL_IMAGES_BUCKET } from '@/project/material-models/api/material-models.api';
import { MaterialModelGalleryCard } from '@/project/material-models/forms/material-model-gallery-card';
import { useMaterialModelsQuery } from '@/project/material-models/hooks/use-material-models';
import {
  DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS,
  mapPublicSpecificationSettings,
} from '@/project/material-models/model/material-model';
import type { MaterialPublicDisplaySettings } from '@/project/material-models/model/material-model';
import { MaterialSpecificationsTable } from '@/project/material-models/table/material-specifications-table';
import { SafetyInspectionTypeConfigs } from '@/project/material-safety-inspections/components/safety-inspection-type-configs';
import type { SaveSafetyInspectionTypeConfigInput } from '@/project/material-safety-inspections/model/safety-inspection-type-config';
import {
  Boxes,
  ClipboardCheck,
  Eye,
  Info,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import type { SubmitErrorHandler } from 'react-hook-form';
import { useIntl } from 'react-intl';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { getApiErrorMessage } from '@/lib/errors';
import { navigateBackOrFallback } from '@/lib/navigation';
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes-guard';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { ErrorState } from '@/components/ui/error-state';
import { Label } from '@/components/ui/label';
import { PageLoading } from '@/components/ui/loading';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { UnsavedChangesDialog } from '@/components/ui/unsaved-changes-dialog';
import { useDetailEntryLayoutHeader } from '@/components/layouts/detail-entry-layout';
import { MATERIAL_IMAGES_BUCKET } from '../api/materials.api';
import { MaterialOwnerCard } from '../components/material-owner-card';
import {
  materialDefaultValues,
  MaterialForm,
  useMaterialForm,
} from '../forms/material-form.generated';
import type { MaterialFormSchemaValues } from '../forms/material-form.schema';
import { useMaterialCapitalSourcesQuery } from '../hooks/use-material-capital-sources';
import {
  useMaterialQuery,
  useSaveMaterialMutation,
} from '../hooks/use-materials';
import {
  getMaterialInspectionSettings,
  type Material,
  type MaterialCondition,
  type MaterialFormValues,
  type MaterialImageDraft,
} from '../model/material';
import { normalizeMaterialAssetType } from '../model/material-asset-type';
import { MATERIAL_PERMISSION_CODES } from '../model/material-permissions';

const FORM_ID = 'material-editor-form';

export function MaterialEditorPage() {
  const intl = useIntl();
  const navigate = useNavigate();
  const { id = '' } = useParams();
  const isEdit = Boolean(id);
  const { hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const canView = hasPermission(MATERIAL_PERMISSION_CODES.view);
  const canManage = hasPermission(MATERIAL_PERMISSION_CODES.manage);
  const form = useMaterialForm();
  const [galleryImages, setGalleryImages] = useState<MaterialImageDraft[]>([]);
  const [publicDisplaySettings, setPublicDisplaySettings] =
    useState<MaterialPublicDisplaySettings>(
      DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS,
    );
  const [publicSpecificationSettings, setPublicSpecificationSettings] =
    useState<Record<string, boolean>>({});
  const [hiddenSpecificationIds, setHiddenSpecificationIds] = useState<
    string[]
  >([]);
  const [activeTab, setActiveTab] = useState('general');
  const [inspectionScopeId] = useState(() => crypto.randomUUID());
  const [inspectionConfigVersion, setInspectionConfigVersion] = useState(0);
  const [inspectionConfigs, setInspectionConfigs] = useState<
    SaveSafetyInspectionTypeConfigInput[]
  >([]);
  const [inspectionTypeCount, setInspectionTypeCount] = useState(0);
  const materialQuery = useMaterialQuery(
    id,
    !isPermissionsPending && isEdit && canView,
  );
  const modelsQuery = useMaterialModelsQuery(
    !isPermissionsPending && (canManage || canView),
  );
  const custodiansQuery = useCustodiansQuery(
    true,
    !isPermissionsPending && (canManage || (isEdit && canView)),
  );
  const capitalSourcesQuery = useMaterialCapitalSourcesQuery(
    !isPermissionsPending && (canManage || (isEdit && canView)),
  );
  const saveMutation = useSaveMaterialMutation();
  const editingMaterial = materialQuery.data;
  const selectedModelId = form.watch('modelId');
  const useModelImages = form.watch('useModelImages');
  const previousModelId = useRef('');
  const hydratedModelId = useRef('');
  const hydratedMaterialRef = useRef<{ id: string; version: number } | null>(
    null,
  );
  const initialLocalStateRef = useRef<string>('');
  const currentModel = modelsQuery.data?.find(
    (model) =>
      model.id === (isEdit ? editingMaterial?.modelId : selectedModelId),
  );
  const modelGalleryImages = useMemo(() => {
    if (!useModelImages) return [];
    const modelImages = isEdit
      ? (editingMaterial?.modelImages ?? [])
      : (currentModel?.images ?? []);
    const ownCoverExists = galleryImages.some((image) => image.isCover);
    return modelImages.map((image, index) => ({
      ...image,
      id: image.id,
      url: image.url ?? image.externalUrl ?? '',
      storageBucket: MATERIAL_MODEL_IMAGES_BUCKET,
      sortOrder: index,
      isCover: ownCoverExists ? false : image.isCover,
    }));
  }, [
    currentModel?.images,
    editingMaterial?.modelImages,
    galleryImages,
    isEdit,
    useModelImages,
  ]);
  const galleryImagesForDisplay = useMemo(
    () => [...modelGalleryImages, ...galleryImages],
    [galleryImages, modelGalleryImages],
  );
  const baseSpecifications = isEdit
    ? (editingMaterial?.modelSnapshot.specifications ?? null)
    : currentModel
      ? (currentModel.effectiveSpecifications ?? currentModel.specifications)
      : null;
  const snapshotSpecifications =
    baseSpecifications?.filter(
      (specification) => !hiddenSpecificationIds.includes(specification.id),
    ) ?? null;
  const customSpecifications = form.watch('customSpecifications') ?? [];
  const existingCustomSpecificationIds = useMemo(
    () =>
      new Set(
        (editingMaterial?.modelSnapshot.customSpecifications ?? []).map(
          (specification) => specification.id,
        ),
      ),
    [editingMaterial],
  );

  useEffect(() => {
    if (isEdit && editingMaterial) {
      if (
        hydratedMaterialRef.current?.id === editingMaterial.id &&
        hydratedMaterialRef.current.version === editingMaterial.version
      ) {
        return;
      }
      hydratedMaterialRef.current = {
        id: editingMaterial.id,
        version: editingMaterial.version,
      };
      const nextPublicDisplaySettings =
        editingMaterial.publicDisplaySettings ??
        DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS;
      const nextPublicSpecificationSettings = mapPublicSpecificationSettings(
        [
          ...editingMaterial.modelSnapshot.specifications,
          ...(editingMaterial.modelSnapshot.customSpecifications ?? []),
        ],
        editingMaterial.publicSpecificationSettings,
      );
      const nextHiddenSpecificationIds =
        editingMaterial.modelSnapshot.hiddenSpecificationIds ?? [];
      form.reset(mapMaterialToForm(editingMaterial));
      setGalleryImages(editingMaterial.images);
      setPublicDisplaySettings(nextPublicDisplaySettings);
      setPublicSpecificationSettings(nextPublicSpecificationSettings);
      setHiddenSpecificationIds(nextHiddenSpecificationIds);
      initialLocalStateRef.current = JSON.stringify({
        galleryImages: editingMaterial.images,
        publicDisplaySettings: nextPublicDisplaySettings,
        publicSpecificationSettings: nextPublicSpecificationSettings,
        hiddenSpecificationIds: nextHiddenSpecificationIds,
      });
      previousModelId.current = editingMaterial.modelId;
    } else if (!isEdit) {
      hydratedMaterialRef.current = null;
      form.reset(materialDefaultValues);
      setGalleryImages([]);
      setPublicDisplaySettings(DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS);
      setPublicSpecificationSettings({});
      setHiddenSpecificationIds([]);
      initialLocalStateRef.current = JSON.stringify({
        galleryImages: [],
        publicDisplaySettings: DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS,
        publicSpecificationSettings: {},
        hiddenSpecificationIds: [],
      });
      previousModelId.current = '';
      hydratedModelId.current = '';
    }
  }, [editingMaterial, form, isEdit]);

  useEffect(() => {
    if (isEdit || !selectedModelId || !currentModel) return;

    const selectionChanged = previousModelId.current !== selectedModelId;
    const shouldHydrateModelValues =
      hydratedModelId.current !== selectedModelId;
    if (!selectionChanged && !shouldHydrateModelValues) return;
    const previousModel = modelsQuery.data?.find(
      (model) => model.id === previousModelId.current,
    );

    if (selectionChanged) {
      form.setValue('specificationOverrides', {}, { shouldDirty: true });
      form.setValue('specificationOverrideLabels', {}, { shouldDirty: true });
      form.setValue('customSpecifications', [], { shouldDirty: true });
      setHiddenSpecificationIds([]);
      setPublicDisplaySettings(currentModel.publicDisplaySettings);
      setPublicSpecificationSettings(
        mapPublicSpecificationSettings(
          currentModel.effectiveSpecifications ?? currentModel.specifications,
        ),
      );

      const uploadedImages = galleryImages.filter(
        (image) => image.storageBucket !== MATERIAL_MODEL_IMAGES_BUCKET,
      );
      setGalleryImages(uploadedImages);
    }

    if (shouldHydrateModelValues) {
      const currentName = form.getValues('nameOverride');
      if (!currentName || currentName === previousModel?.name) {
        form.setValue('nameOverride', currentModel.name, {
          shouldDirty: true,
        });
      }
      const currentDescription = form.getValues('descriptionOverride');
      if (
        !currentDescription ||
        currentDescription === previousModel?.description
      ) {
        form.setValue('descriptionOverride', currentModel.description, {
          shouldDirty: true,
        });
      }
      const currentUnit = form.getValues('unit');
      if (!currentUnit || currentUnit === previousModel?.unit) {
        form.setValue('unit', currentModel.unit, { shouldDirty: true });
      }
      const currentAssetType = normalizeMaterialAssetType(
        form.getValues('assetType'),
      );
      if (
        currentModel.assetType &&
        (!currentAssetType || currentAssetType === previousModel?.assetType)
      ) {
        form.setValue('assetType', currentModel.assetType, {
          shouldDirty: true,
          shouldValidate: true,
        });
      }
      hydratedModelId.current = selectedModelId;
    }
    previousModelId.current = selectedModelId;
  }, [
    currentModel,
    form,
    galleryImages,
    isEdit,
    modelsQuery.data,
    selectedModelId,
  ]);

  const availableModels = useMemo(
    () =>
      (modelsQuery.data ?? []).filter(
        (model) => model.isActive || model.id === editingMaterial?.modelId,
      ),
    [editingMaterial?.modelId, modelsQuery.data],
  );
  const isLoading =
    isPermissionsPending ||
    (isEdit &&
      canView &&
      (materialQuery.isPending ||
        custodiansQuery.isPending ||
        capitalSourcesQuery.isPending)) ||
    (!isEdit &&
      canManage &&
      (modelsQuery.isPending ||
        custodiansQuery.isPending ||
        capitalSourcesQuery.isPending));
  const isSaving = saveMutation.isPending;
  const currentLocalStateSnapshot = useMemo(
    () =>
      JSON.stringify({
        galleryImages,
        publicDisplaySettings,
        publicSpecificationSettings,
        hiddenSpecificationIds,
      }),
    [
      galleryImages,
      hiddenSpecificationIds,
      publicDisplaySettings,
      publicSpecificationSettings,
    ],
  );
  const hasUnsavedChanges =
    canManage &&
    !isLoading &&
    (!isEdit || Boolean(editingMaterial)) &&
    (form.formState.isDirty ||
      inspectionConfigs.length > 0 ||
      (initialLocalStateRef.current !== '' &&
        currentLocalStateSnapshot !== initialLocalStateRef.current));
  const { requestNavigation, unsavedDialogProps } = useUnsavedChangesGuard({
    hasUnsavedChanges,
    isBusy: isSaving,
  });
  const title = intl.formatMessage({
    id: isEdit
      ? 'project.materials.page.editTitle'
      : 'project.materials.page.createTitle',
  });
  const back = useCallback(
    () =>
      requestNavigation(() =>
        navigateBackOrFallback(navigate, ROUTES.PROJECT.MATERIALS),
      ),
    [navigate, requestNavigation],
  );

  const showViewAction = Boolean(
    isEdit && !isLoading && editingMaterial && canView,
  );
  const showSaveAction = Boolean(
    canManage && !isLoading && (!isEdit || editingMaterial),
  );
  const viewDetail = useCallback(() => {
    if (!editingMaterial) return;
    requestNavigation(
      buildPath(ROUTES.PROJECT.MATERIAL_DETAIL, { id: editingMaterial.id }),
    );
  }, [editingMaterial, requestNavigation]);

  const header = useMemo(
    () => ({
      title,
      icon: PROJECT_FEATURE_ICONS.materials,
      showBackButton: true,
      backLabel: intl.formatMessage({ id: 'project.materials.actions.back' }),
      onBack: back,
      actions:
        showViewAction || showSaveAction ? (
          <div className="flex items-center gap-2">
            {showViewAction ? (
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={viewDetail}
              >
                <Eye />
                {intl.formatMessage({ id: 'project.materials.actions.view' })}
              </Button>
            ) : null}
            {showSaveAction ? (
              <Button
                type="submit"
                form={FORM_ID}
                variant="primary"
                size="md"
                loading={isSaving}
                disabled={Boolean(editingMaterial?.reservedHandoverId)}
                loadingText={intl.formatMessage({
                  id: 'project.materials.actions.saving',
                })}
              >
                <Save />
                {intl.formatMessage({ id: 'project.materials.actions.save' })}
              </Button>
            ) : null}
          </div>
        ) : null,
    }),
    [
      back,
      editingMaterial,
      intl,
      isSaving,
      showSaveAction,
      showViewAction,
      title,
      viewDetail,
    ],
  );
  useDetailEntryLayoutHeader(header);

  const handleSubmit = (values: MaterialFormSchemaValues) => {
    if (!canManage || (isEdit && !editingMaterial)) return;
    if (
      galleryImagesForDisplay.length > 0 &&
      !galleryImagesForDisplay.some((image) => image.isCover)
    ) {
      toast.error(
        intl.formatMessage({ id: 'project.materials.gallery.coverRequired' }),
      );
      return;
    }
    const selectedModel = modelsQuery.data?.find(
      (model) => model.id === values.modelId,
    );
    const inheritedSpecificationsForValidation = isEdit
      ? (editingMaterial?.modelSnapshot.specifications ?? [])
      : (selectedModel?.effectiveSpecifications ??
        selectedModel?.specifications ??
        []);
    const customSpecificationsForSave = values.customSpecifications ?? [];
    const seenSpecificationNames = new Set(
      inheritedSpecificationsForValidation.map((specification) =>
        specification.name.trim().toLowerCase(),
      ),
    );
    for (const customSpec of customSpecificationsForSave) {
      const normalizedName = customSpec.name.trim().toLowerCase();
      if (seenSpecificationNames.has(normalizedName)) {
        const message = intl.formatMessage(
          { id: 'materialModels.specifications.duplicateNameError' },
          { name: customSpec.name.trim() },
        );
        form.setError('customSpecifications', { type: 'manual', message });
        setActiveTab('technical');
        toast.error(message);
        return;
      }
      seenSpecificationNames.add(normalizedName);
    }

    const validSpecificationIds = new Set([
      ...inheritedSpecificationsForValidation.map((item) => item.id),
      ...customSpecificationsForSave.map((item) => item.id),
    ]);
    const cleanedHiddenSpecificationIds = hiddenSpecificationIds.filter(
      (idItem) => validSpecificationIds.has(idItem),
    );
    const cleanedPublicSpecificationSettings = Object.fromEntries(
      Object.entries(publicSpecificationSettings).filter(([specId]) =>
        validSpecificationIds.has(specId),
      ),
    );
    const cleanedOverrides = Object.fromEntries(
      Object.entries(values.specificationOverrides).filter(([specId]) =>
        validSpecificationIds.has(specId),
      ),
    );
    const cleanedOverrideLabels = Object.fromEntries(
      Object.entries(values.specificationOverrideLabels ?? {}).filter(
        ([specId]) => validSpecificationIds.has(specId),
      ),
    );

    const { codeMode, ...formValues } = values;
    const payload: MaterialFormValues = {
      ...formValues,
      assetType: values.assetType ?? null,
      code: isEdit || codeMode === 'manual' ? values.code.trim() : '',
      specificationOverrides: cleanedOverrides,
      specificationOverrideLabels: cleanedOverrideLabels,
      customSpecifications: customSpecificationsForSave,
      hiddenSpecificationIds: cleanedHiddenSpecificationIds,
      nameOverride:
        values.nameOverride.trim() === selectedModel?.name.trim()
          ? ''
          : values.nameOverride,
      descriptionOverride:
        values.descriptionOverride.trim() === selectedModel?.description.trim()
          ? ''
          : values.descriptionOverride,
      condition: values.condition as MaterialCondition,
    };
    saveMutation.mutate(
      {
        id: isEdit ? id : null,
        expectedVersion: isEdit ? editingMaterial!.version : null,
        values: payload,
        images: galleryImages,
        previousImages: editingMaterial?.images ?? [],
        publicDisplaySettings,
        publicSpecificationSettings: cleanedPublicSpecificationSettings,
        inspectionConfigs,
      },
      {
        onSuccess: (savedId) => {
          toast.success(
            intl.formatMessage({
              id: isEdit
                ? 'project.materials.toasts.updated'
                : 'project.materials.toasts.created',
            }),
          );
          setInspectionConfigs([]);
          setInspectionConfigVersion((current) => current + 1);
          form.reset(form.getValues());
          initialLocalStateRef.current = currentLocalStateSnapshot;
          if (!isEdit) {
            navigate(
              buildPath(ROUTES.PROJECT.MATERIAL_EDIT, {
                id: savedId,
              }),
              { replace: true },
            );
          }
        },
        onError: (error) => toast.error(getApiErrorMessage(error)),
      },
    );
  };

  const handleInvalidSubmit: SubmitErrorHandler<MaterialFormSchemaValues> = (
    errors,
  ) => {
    setActiveTab(
      errors.inspectionSettingsOverrideEnabled ||
        errors.requiresInspectionOverride ||
        errors.inspectionIntervalValueOverride ||
        errors.inspectionIntervalUnitOverride ||
        errors.safetyInspectionChecklistOverride
        ? 'inspection'
        : errors.specificationOverrides || errors.customSpecifications
          ? 'technical'
          : 'general',
    );
    if (errors.customSpecifications) {
      toast.error(
        intl.formatMessage({ id: 'materialModels.errors.validation' }),
      );
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-admin-page-section overflow-hidden p-4 lg:p-5">
      {!isPermissionsPending && (!canManage || (isEdit && !canView)) ? (
        <ErrorState
          title={intl.formatMessage({
            id: 'project.materials.errors.authorizationTitle',
          })}
          description={intl.formatMessage({
            id: 'project.materials.errors.authorization',
          })}
        />
      ) : isLoading ? (
        <PageLoading
          label={intl.formatMessage({ id: 'common.state.loading' })}
        />
      ) : materialQuery.isError ||
        capitalSourcesQuery.isError ||
        (!isEdit && (modelsQuery.isError || custodiansQuery.isError)) ? (
        <ErrorState
          title={intl.formatMessage({
            id: 'project.materials.errors.loadDetailTitle',
          })}
          description={getApiErrorMessage(
            materialQuery.error ??
              modelsQuery.error ??
              custodiansQuery.error ??
              capitalSourcesQuery.error,
          )}
          onRetry={() => {
            if (isEdit) void materialQuery.refetch();
            else {
              void modelsQuery.refetch();
              void custodiansQuery.refetch();
            }
            void capitalSourcesQuery.refetch();
          }}
        />
      ) : isEdit && !editingMaterial ? (
        <ErrorState
          title={intl.formatMessage({
            id: 'project.materials.errors.notFoundTitle',
          })}
          description={intl.formatMessage({
            id: 'project.materials.errors.notFound',
          })}
        />
      ) : (
        <form
          id={FORM_ID}
          onSubmit={form.handleSubmit(handleSubmit, handleInvalidSubmit)}
          className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto xl:grid-cols-[minmax(0,0.35fr)_minmax(0,0.65fr)] xl:overflow-hidden"
        >
          <MaterialModelGalleryCard
            key={id ?? 'create'}
            images={galleryImagesForDisplay}
            readOnlyImageIds={modelGalleryImages.map((image) => image.id)}
            messagePrefix="project.materials.gallery"
            onImagesChange={(images) =>
              setGalleryImages(
                images
                  .map((image) =>
                    image.file
                      ? { ...image, storageBucket: MATERIAL_IMAGES_BUCKET }
                      : image,
                  )
                  .filter(
                    (image) =>
                      image.storageBucket !== MATERIAL_MODEL_IMAGES_BUCKET,
                  ),
              )
            }
          />
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="flex min-h-[32rem] min-w-0 flex-1 flex-col xl:overflow-hidden"
          >
            <TabsList variant="line" size="md" className="w-full">
              <TabsTrigger value="general">
                <Info className="size-4" aria-hidden="true" />
                {intl.formatMessage({ id: 'project.materials.tabs.general' })}
              </TabsTrigger>
              <TabsTrigger
                value="technical"
                count={
                  (snapshotSpecifications?.length ?? 0) +
                  customSpecifications.length
                }
              >
                <SlidersHorizontal className="size-4" aria-hidden="true" />
                {intl.formatMessage({
                  id: 'project.materials.tabs.specifications',
                })}
              </TabsTrigger>
              <TabsTrigger value="inspection" count={inspectionTypeCount}>
                <ClipboardCheck className="size-4" aria-hidden="true" />
                {intl.formatMessage({
                  id: 'project.materials.tabs.safetyChecklist',
                })}
              </TabsTrigger>
            </TabsList>
            <TabsContent
              value="general"
              className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-y-contain"
            >
              <Card className="min-w-0 shrink-0">
                <CardHeader className="min-h-0 px-5 py-4">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Boxes className="size-4 text-primary" aria-hidden="true" />
                    {intl.formatMessage({
                      id: 'project.materials.tabs.general',
                    })}
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-5 pt-1">
                  <MaterialForm
                    id={FORM_ID}
                    mode={isEdit ? 'edit' : 'create'}
                    form={form}
                    onSubmit={handleSubmit}
                    models={availableModels}
                    capitalSourceIdOptions={(
                      capitalSourcesQuery.data ?? []
                    ).map((source) => ({
                      value: source.id,
                      label: source.name,
                    }))}
                    renderFormElement={false}
                  />
                </CardContent>
              </Card>
              <MaterialOwnerCard
                form={form}
                parties={custodiansQuery.data ?? []}
                readOnly={isEdit}
                partyLoadError={
                  isEdit && custodiansQuery.isError
                    ? getApiErrorMessage(custodiansQuery.error)
                    : undefined
                }
                onRetry={() => void custodiansQuery.refetch()}
              />
              <Card className="min-w-0 shrink-0">
                <CardHeader className="min-h-0 px-5 py-4">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Eye className="size-4 text-primary" aria-hidden="true" />
                    {intl.formatMessage({
                      id: 'project.materials.form.publicDisplay.title',
                    })}
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 items-center gap-x-6 gap-y-4 p-5 pt-1">
                  <div className="col-span-2 flex min-w-0 items-center gap-3">
                    <Checkbox
                      id="material-public-basic-info"
                      checked={publicDisplaySettings.basicInfo}
                      onCheckedChange={(basicInfo) =>
                        setPublicDisplaySettings((current) => ({
                          ...current,
                          basicInfo: basicInfo === true,
                        }))
                      }
                    />
                    <Label
                      className="cursor-pointer peer-disabled:cursor-not-allowed"
                      htmlFor="material-public-basic-info"
                    >
                      {intl.formatMessage({
                        id: 'project.materials.form.publicDisplay.basicInfo',
                      })}
                    </Label>
                  </div>
                  <div className="flex min-w-0 items-center gap-3">
                    <Checkbox
                      id="material-public-specifications"
                      checked={publicDisplaySettings.specifications}
                      onCheckedChange={(specifications) =>
                        setPublicDisplaySettings((current) => ({
                          ...current,
                          specifications: specifications === true,
                        }))
                      }
                    />
                    <Label
                      className="cursor-pointer peer-disabled:cursor-not-allowed"
                      htmlFor="material-public-specifications"
                    >
                      {intl.formatMessage({
                        id: 'project.materials.form.publicDisplay.specifications',
                      })}
                    </Label>
                  </div>
                  <div className="flex min-w-0 items-center gap-3">
                    <Checkbox
                      id="material-public-safety-inspection"
                      checked={publicDisplaySettings.safetyInspection}
                      onCheckedChange={(safetyInspection) =>
                        setPublicDisplaySettings((current) => ({
                          ...current,
                          safetyInspection: safetyInspection === true,
                        }))
                      }
                    />
                    <Label
                      className="cursor-pointer peer-disabled:cursor-not-allowed"
                      htmlFor="material-public-safety-inspection"
                    >
                      {intl.formatMessage({
                        id: 'project.materials.form.publicDisplay.safetyInspection',
                      })}
                    </Label>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent
              value="technical"
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              <Card className="min-h-[32rem] min-w-0 flex-1 flex-col overflow-hidden">
                <MaterialSpecificationsTable
                  mode="material"
                  specifications={snapshotSpecifications}
                  customSpecifications={customSpecifications}
                  existingCustomSpecificationIds={
                    existingCustomSpecificationIds
                  }
                  onCustomSpecificationsChange={(next) =>
                    form.setValue('customSpecifications', next, {
                      shouldDirty: true,
                      shouldValidate: true,
                    })
                  }
                  values={form.watch('specificationOverrides') ?? {}}
                  valueLabels={form.watch('specificationOverrideLabels') ?? {}}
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
            <TabsContent
              value="inspection"
              forceMount
              className="data-[state=inactive]:hidden flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-y-contain"
            >
              <Card className="flex min-h-[32rem] min-w-0 flex-1 flex-col overflow-hidden">
                <CardContent className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain p-5">
                  <SafetyInspectionTypeConfigs
                    key={`${editingMaterial?.id ?? inspectionScopeId}-${inspectionConfigVersion}`}
                    scopeKind="material"
                    scopeId={editingMaterial?.id ?? inspectionScopeId}
                    scopeExists={Boolean(editingMaterial)}
                    inheritedScopeKind="model"
                    inheritedScopeId={selectedModelId || null}
                    deferSave
                    onDraftsChange={setInspectionConfigs}
                    onAppliedCountChange={setInspectionTypeCount}
                  />
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </form>
      )}
      <UnsavedChangesDialog {...unsavedDialogProps} />
    </div>
  );
}

function mapMaterialToForm(material: Material): MaterialFormSchemaValues {
  const inspectionSettings = getMaterialInspectionSettings(material);
  return {
    code: material.code,
    codeMode: 'manual',
    assetType: material.assetType ?? null,
    modelId: material.modelId,
    useModelImages: material.useModelImages,
    nameOverride: material.nameOverride ?? '',
    descriptionOverride: material.descriptionOverride ?? '',
    unit: material.modelSnapshot.unit,
    serialNumber: material.serialNumber ?? '',
    linkedCodes: material.linkedCodes.map((code) => ({ ...code })),
    placedIntoServiceDate: material.placedIntoServiceDate ?? '',
    manufacturedDate: material.manufacturedDate ?? '',
    expiryDate: material.expiryDate ?? '',
    capitalSourceId: material.capitalSourceId ?? '',
    unitPriceOverride: material.unitPriceOverride,
    isActive: material.isActive,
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
    customSpecifications: (
      material.modelSnapshot.customSpecifications ?? []
    ).map((specification) => ({
      ...specification,
      values: [...specification.values],
      valueLabels: [...specification.valueLabels],
    })),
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
