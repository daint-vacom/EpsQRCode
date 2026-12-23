import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildPath, ROUTES } from '@/constants/routes';
import { useMaterialGroupsQuery } from '@/project/material-groups/hooks/use-material-groups';
import { getMaterialGroupPath } from '@/project/material-groups/model/material-group-tree';
import { MaterialSelectionDialog } from '@/project/materials/components/material-selection-dialog';
import type { Material } from '@/project/materials/model/material';
import {
  getMaterialAssetTypeMessageId,
  MATERIAL_ASSET_TYPES,
  type MaterialAssetType,
} from '@/project/materials/model/material-asset-type';
import { Download, FileCode2, FileUp, Printer, Save } from 'lucide-react';
import { useIntl } from 'react-intl';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { getApiErrorMessage } from '@/lib/errors';
import { navigateBackOrFallback } from '@/lib/navigation';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageLoading } from '@/components/ui/loading';
import {
  MultiSelect,
  type MultiSelectOption,
} from '@/components/ui/multi-select';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useDetailEntryLayoutHeader } from '@/components/layouts/detail-entry-layout';
import {
  createMaterialLabelLbxSignedUrl,
  uploadMaterialLabelLbxFile,
} from '../api/material-label-templates.api';
import {
  fetchPrintAgentExactPreview,
  fetchPrintAgentHealth,
} from '../api/print-agent.api';
import {
  useMaterialLabelTemplatesQuery,
  useSaveMaterialLabelTemplateMutation,
} from '../hooks/use-material-label-templates';
import {
  MATERIAL_LABEL_TEMPLATE_MANAGE_PERMISSIONS,
  type LbxFieldMapping,
  type MaterialLabelBindingTarget,
  type MaterialLabelLbxSchema,
} from '../model/material-label-template';
import { parseLbxArchive } from '../utils/lbx-parser';
import { renderLbxSchemaToSvg } from '../utils/lbx-preview-svg';
import {
  createSamplePreviewMaterial,
  MATERIAL_LABEL_BINDING_OPTIONS,
  MATERIAL_LABEL_NOTE_BINDING,
  resolvePrintPayloadFields,
} from '../utils/material-label-bindings';

const EMPTY_LBX_SCHEMA: MaterialLabelLbxSchema = {
  version: 1,
  paperWidthMm: 79,
  paperHeightMm: 24,
  orientation: 'landscape',
  objects: [],
  mappings: [],
};

interface TemplateFormState {
  name: string;
  description: string;
  widthMm: number;
  heightMm: number;
  tapeWidthMm: number | null;
  lbxStoragePath: string | null;
  lbxFileName: string | null;
  lbxFileHash: string | null;
  lbxFileSize: number | null;
  lbxSchema: MaterialLabelLbxSchema;
  isDefault: boolean;
  isActive: boolean;
  recommendedAssetTypes: MaterialAssetType[];
  defaultAssetTypes: MaterialAssetType[];
  recommendedGroupIds: string[];
  defaultGroupIds: string[];
}

function createInitialFormState(): TemplateFormState {
  return {
    name: '',
    description: '',
    widthMm: 79,
    heightMm: 24,
    tapeWidthMm: 24,
    lbxStoragePath: null,
    lbxFileName: null,
    lbxFileHash: null,
    lbxFileSize: null,
    lbxSchema: EMPTY_LBX_SCHEMA,
    isDefault: false,
    isActive: true,
    recommendedAssetTypes: [],
    defaultAssetTypes: [],
    recommendedGroupIds: [],
    defaultGroupIds: [],
  };
}

function formatBytes(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function MaterialLabelTemplateEditorPage() {
  const intl = useIntl();
  const navigate = useNavigate();
  const { id: templateId } = useParams();
  const isEditing = Boolean(templateId);
  const { hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const canManage =
    MATERIAL_LABEL_TEMPLATE_MANAGE_PERMISSIONS.some(hasPermission);

  const templatesQuery = useMaterialLabelTemplatesQuery(
    !isPermissionsPending && canManage && isEditing,
  );
  const groupsQuery = useMaterialGroupsQuery(
    !isPermissionsPending && canManage,
  );
  const saveMutation = useSaveMaterialLabelTemplateMutation();

  const existingTemplate = useMemo(
    () =>
      isEditing
        ? ((templatesQuery.data ?? []).find((item) => item.id === templateId) ??
          null)
        : null,
    [isEditing, templateId, templatesQuery.data],
  );

  const [form, setForm] = useState<TemplateFormState>(createInitialFormState);
  const [hydratedId, setHydratedId] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [previewMaterial, setPreviewMaterial] = useState<Material | null>(null);
  const [previewNote, setPreviewNote] = useState('');
  const [previewSvg, setPreviewSvg] = useState<string>('');
  const [previewMode, setPreviewMode] = useState<'svg' | 'bpac'>('svg');
  const [bpacPreviewDataUrl, setBpacPreviewDataUrl] = useState<string | null>(
    null,
  );
  const [isLoadingBpacPreview, setIsLoadingBpacPreview] = useState(false);
  const [isPreviewDialogOpen, setIsPreviewDialogOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const sampleMaterial = useMemo(() => createSamplePreviewMaterial(), []);
  const activePreviewMaterial = previewMaterial ?? sampleMaterial;

  useEffect(() => {
    if (!isEditing) {
      setHydratedId(null);
      return;
    }
    if (!existingTemplate || hydratedId === existingTemplate.id) return;
    setForm({
      name: existingTemplate.name,
      description: existingTemplate.description ?? '',
      widthMm: existingTemplate.widthMm,
      heightMm: existingTemplate.heightMm,
      tapeWidthMm: existingTemplate.tapeWidthMm ?? existingTemplate.heightMm,
      lbxStoragePath: existingTemplate.lbxStoragePath,
      lbxFileName: existingTemplate.lbxFileName,
      lbxFileHash: existingTemplate.lbxFileHash,
      lbxFileSize: existingTemplate.lbxFileSize,
      lbxSchema: existingTemplate.lbxSchema ?? EMPTY_LBX_SCHEMA,
      isDefault: existingTemplate.isDefault,
      isActive: existingTemplate.isActive,
      recommendedAssetTypes: existingTemplate.recommendedAssetTypes ?? [],
      defaultAssetTypes: existingTemplate.defaultAssetTypes ?? [],
      recommendedGroupIds: existingTemplate.recommendedGroupIds ?? [],
      defaultGroupIds: existingTemplate.defaultGroupIds ?? [],
    });
    setPendingFile(null);
    setHydratedId(existingTemplate.id);
  }, [existingTemplate, hydratedId, isEditing]);

  const groupOptions = useMemo<MultiSelectOption[]>(
    () =>
      (groupsQuery.data ?? [])
        .filter((group) => group.isActive)
        .map((group) => {
          const path = getMaterialGroupPath(groupsQuery.data ?? [], group.id);
          return {
            value: group.id,
            label: path || group.name,
            searchableText: `${path} ${group.name} ${group.code}`,
          };
        }),
    [groupsQuery.data],
  );

  const defaultGroupOptions = useMemo(
    () =>
      groupOptions.filter((option) =>
        form.recommendedGroupIds.includes(option.value),
      ),
    [form.recommendedGroupIds, groupOptions],
  );

  const handleParseLbxFile = useCallback(
    async (file: File) => {
      if (!file.name.toLowerCase().endsWith('.lbx')) {
        toast.error(
          intl.formatMessage({ id: 'project.materialLabels.errors.lbxParse' }),
        );
        return;
      }
      setIsParsingFile(true);
      try {
        const buffer = await file.arrayBuffer();
        const parsed = await parseLbxArchive(buffer);
        setPendingFile(file);
        setPreviewMode('svg');
        setBpacPreviewDataUrl(null);
        setForm((current) => {
          const previousMappings = new Map(
            current.lbxSchema.mappings.map((item) => [
              item.objectName,
              item.binding,
            ]),
          );
          const mergedMappings: LbxFieldMapping[] = parsed.schema.mappings.map(
            (mapping) => ({
              ...mapping,
              binding:
                previousMappings.get(mapping.objectName) ?? mapping.binding,
            }),
          );
          const derivedName =
            current.name.trim() || file.name.replace(/\.lbx$/i, '');

          return {
            ...current,
            name: derivedName,
            widthMm: parsed.widthMm,
            heightMm: parsed.heightMm,
            tapeWidthMm: parsed.tapeWidthMm,
            lbxFileName: file.name,
            lbxFileHash: parsed.fileHash,
            lbxFileSize: file.size,
            lbxSchema: {
              ...parsed.schema,
              mappings: mergedMappings,
            },
          };
        });
        toast.success(
          intl.formatMessage(
            { id: 'project.materialLabels.toasts.lbxParsed' },
            { fileName: file.name, count: parsed.schema.mappings.length },
          ),
        );
      } catch (error) {
        toast.error(getApiErrorMessage(error));
      } finally {
        setIsParsingFile(false);
      }
    },
    [intl],
  );

  const handleDownloadLbx = useCallback(async () => {
    try {
      if (pendingFile) {
        const url = URL.createObjectURL(pendingFile);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = pendingFile.name;
        anchor.click();
        URL.revokeObjectURL(url);
        return;
      }
      if (!form.lbxStoragePath) return;
      const signedUrl = await createMaterialLabelLbxSignedUrl(
        form.lbxStoragePath,
      );
      const anchor = document.createElement('a');
      anchor.href = signedUrl;
      anchor.download = form.lbxFileName ?? 'template.lbx';
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.click();
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  }, [form.lbxFileName, form.lbxStoragePath, pendingFile]);

  const handleUpdateMapping = useCallback(
    (objectName: string, binding: MaterialLabelBindingTarget) => {
      setForm((current) => ({
        ...current,
        lbxSchema: {
          ...current.lbxSchema,
          mappings: current.lbxSchema.mappings.map((mapping) =>
            mapping.objectName === objectName
              ? { ...mapping, binding }
              : mapping,
          ),
        },
      }));
    },
    [],
  );

  useEffect(() => {
    if (form.lbxSchema.objects.length === 0) {
      setPreviewSvg('');
      return;
    }
    let cancelled = false;
    void renderLbxSchemaToSvg(
      form.lbxSchema,
      activePreviewMaterial,
      previewNote,
      { widthMm: form.widthMm, heightMm: form.heightMm },
    ).then((svg) => {
      if (!cancelled) setPreviewSvg(svg);
    });
    return () => {
      cancelled = true;
    };
  }, [
    activePreviewMaterial,
    form.heightMm,
    form.lbxSchema,
    form.widthMm,
    previewNote,
  ]);

  const requestBpacPreview = useCallback(async () => {
    if (!form.lbxStoragePath || !form.lbxFileHash || !form.lbxFileName) {
      toast.error(
        intl.formatMessage({
          id: 'project.materialLabels.editor.bpacPreviewUnavailable',
        }),
      );
      return;
    }
    setIsLoadingBpacPreview(true);
    try {
      await fetchPrintAgentHealth();
      const signedUrl = await createMaterialLabelLbxSignedUrl(
        form.lbxStoragePath,
      );
      const { textFields, barcodeFields } = resolvePrintPayloadFields(
        form.lbxSchema.mappings,
        activePreviewMaterial,
        previewNote,
      );
      const result = await fetchPrintAgentExactPreview({
        template: {
          id: templateId ?? 'draft',
          fileName: form.lbxFileName,
          fileHash: form.lbxFileHash,
          downloadUrl: signedUrl,
        },
        textFields,
        barcodeFields,
      });
      setBpacPreviewDataUrl(result.imageDataUrl);
      setPreviewMode('bpac');
    } catch (error) {
      toast.error(
        getApiErrorMessage(error) ||
          intl.formatMessage({
            id: 'project.materialLabels.editor.bpacPreviewUnavailable',
          }),
      );
    } finally {
      setIsLoadingBpacPreview(false);
    }
  }, [
    activePreviewMaterial,
    form.lbxFileHash,
    form.lbxFileName,
    form.lbxSchema.mappings,
    form.lbxStoragePath,
    intl,
    previewNote,
    templateId,
  ]);

  const hasLabelNoteBinding = useMemo(
    () =>
      form.lbxSchema.mappings.some(
        (mapping) => mapping.binding === MATERIAL_LABEL_NOTE_BINDING,
      ),
    [form.lbxSchema.mappings],
  );

  const handleSave = useCallback(async () => {
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      toast.error(
        intl.formatMessage({
          id: 'project.materialLabels.errors.nameRequired',
        }),
      );
      return;
    }
    if (!pendingFile && !form.lbxStoragePath) {
      toast.error(
        intl.formatMessage({ id: 'project.materialLabels.editor.lbxRequired' }),
      );
      return;
    }
    if (
      form.widthMm < 10 ||
      form.widthMm > 500 ||
      form.heightMm < 3.5 ||
      form.heightMm > 120
    ) {
      toast.error(
        intl.formatMessage({ id: 'project.materialLabels.errors.sizeRange' }),
      );
      return;
    }

    setIsUploading(true);
    try {
      let lbxStoragePath = form.lbxStoragePath;
      let lbxFileName = form.lbxFileName;
      let lbxFileHash = form.lbxFileHash;
      let lbxFileSize = form.lbxFileSize;

      if (pendingFile && form.lbxFileHash) {
        const uploaded = await uploadMaterialLabelLbxFile(
          pendingFile,
          form.lbxFileHash,
        );
        lbxStoragePath = uploaded.storagePath;
        lbxFileName = uploaded.fileName;
        lbxFileHash = uploaded.fileHash;
        lbxFileSize = uploaded.fileSize;
      }

      const savedTemplate = await saveMutation.mutateAsync({
        id: isEditing ? (templateId ?? null) : null,
        name: trimmedName,
        description: form.description.trim(),
        widthMm: form.widthMm,
        heightMm: form.heightMm,
        tapeWidthMm: form.tapeWidthMm ?? form.heightMm,
        lbxStoragePath,
        lbxFileName,
        lbxFileHash,
        lbxFileSize,
        lbxSchema: form.lbxSchema,
        isDefault: form.isDefault,
        isActive: form.isActive,
        recommendedAssetTypes: form.recommendedAssetTypes,
        defaultAssetTypes: form.defaultAssetTypes,
        recommendedGroupIds: form.recommendedGroupIds,
        defaultGroupIds: form.defaultGroupIds,
      });

      setPendingFile(null);
      toast.success(
        intl.formatMessage({ id: 'project.materialLabels.toasts.saved' }),
      );
      if (!isEditing && savedTemplate?.id) {
        navigate(
          buildPath(ROUTES.PROJECT.MATERIAL_LABEL_TEMPLATE_EDIT, {
            id: savedTemplate.id,
          }),
          { replace: true },
        );
      }
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      setIsUploading(false);
    }
  }, [form, intl, isEditing, navigate, pendingFile, saveMutation, templateId]);

  const isLoading =
    isPermissionsPending ||
    (canManage && isEditing && templatesQuery.isPending);
  const notFound =
    isEditing &&
    !templatesQuery.isPending &&
    !templatesQuery.isError &&
    !existingTemplate;
  const isReady =
    !isPermissionsPending &&
    canManage &&
    !isLoading &&
    !templatesQuery.isError &&
    !notFound;
  const isSaving = isUploading || saveMutation.isPending;

  const header = useMemo(
    () => ({
      title:
        isEditing && existingTemplate
          ? existingTemplate.name
          : intl.formatMessage({
              id: isEditing
                ? 'project.materialLabels.page.editTitle'
                : 'project.materialLabels.page.createTitle',
            }),
      icon: PROJECT_FEATURE_ICONS.materialLabelTemplates,
      showBackButton: true,
      backLabel: intl.formatMessage({
        id: 'project.materials.actions.back',
      }),
      onBack: () =>
        navigateBackOrFallback(
          navigate,
          ROUTES.PROJECT.MATERIAL_LABEL_TEMPLATES,
        ),
      actions: isReady ? (
        <Button
          type="button"
          variant="primary"
          size="md"
          loading={isSaving}
          loadingText={intl.formatMessage({
            id: 'project.materialLabels.actions.saving',
          })}
          onClick={() => void handleSave()}
        >
          <Save />
          {intl.formatMessage({ id: 'project.materialLabels.actions.save' })}
        </Button>
      ) : null,
    }),
    [
      existingTemplate,
      handleSave,
      intl,
      isEditing,
      isReady,
      isSaving,
      navigate,
    ],
  );
  useDetailEntryLayoutHeader(header);

  const sampleByObjectName = useMemo(
    () =>
      new Map(
        form.lbxSchema.objects.map((object) => [
          object.objectName,
          object.sampleText ?? '',
        ]),
      ),
    [form.lbxSchema.objects],
  );

  const previewScale = Math.min(
    440 / Math.max(10, form.widthMm),
    180 / Math.max(3.5, form.heightMm),
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-admin-page-section overflow-auto p-4 lg:p-5">
      {!isPermissionsPending && !canManage ? (
        <ErrorState
          title={intl.formatMessage({
            id: 'project.materialLabels.errors.permission',
          })}
          description={intl.formatMessage({
            id: 'project.materialLabels.errors.permission',
          })}
        />
      ) : isEditing && templatesQuery.isError ? (
        <ErrorState
          title={intl.formatMessage({
            id: 'project.materialLabels.errors.loadTitle',
          })}
          description={getApiErrorMessage(templatesQuery.error)}
          onRetry={() => void templatesQuery.refetch()}
        />
      ) : isLoading ? (
        <PageLoading
          label={intl.formatMessage({ id: 'common.state.loading' })}
        />
      ) : notFound ? (
        <ErrorState
          title={intl.formatMessage({
            id: 'project.materialLabels.errors.notFound',
          })}
          description={intl.formatMessage({
            id: 'project.materialLabels.errors.notFound',
          })}
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[minmax(22rem,30rem)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-semibold">
                  {intl.formatMessage({
                    id: 'project.materialLabels.editor.templateSettings',
                  })}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".lbx"
                  className="hidden"
                  onChange={(event) => {
                    const selected = event.target.files?.[0];
                    if (selected) void handleParseLbxFile(selected);
                    event.target.value = '';
                  }}
                />

                <div className="grid grid-cols-[8.75rem_minmax(0,1fr)] items-center gap-3">
                  <Label htmlFor="label-template-name">
                    {intl.formatMessage({
                      id: 'project.materialLabels.fields.name',
                    })}{' '}
                    <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="label-template-name"
                    value={form.name}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        name: event.target.value,
                      }))
                    }
                  />
                </div>

                <div className="grid grid-cols-[8.75rem_minmax(0,1fr)] items-start gap-3">
                  <Label htmlFor="label-template-description" className="pt-2">
                    {intl.formatMessage({
                      id: 'project.materialLabels.fields.description',
                    })}
                  </Label>
                  <Textarea
                    id="label-template-description"
                    rows={2}
                    value={form.description}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        description: event.target.value,
                      }))
                    }
                  />
                </div>

                <div className="grid grid-cols-[8.75rem_minmax(0,1fr)] items-start gap-3">
                  <Label className="pt-2">
                    {intl.formatMessage({
                      id: 'project.materialLabels.fields.lbxFile',
                    })}{' '}
                    <span className="text-destructive">*</span>
                  </Label>
                  <div className="flex min-w-0 flex-col items-start gap-2">
                    {form.lbxFileName ? (
                      <>
                        <Badge
                          variant="secondary"
                          size="xl"
                          className="max-w-full"
                        >
                          <FileCode2 className="shrink-0 text-admin-primary" />
                          <span className="truncate">{form.lbxFileName}</span>
                          {form.lbxFileSize ? (
                            <span className="shrink-0 text-muted-foreground">
                              ({formatBytes(form.lbxFileSize)})
                            </span>
                          ) : null}
                        </Badge>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isParsingFile}
                            onClick={() => fileInputRef.current?.click()}
                          >
                            <FileUp className="size-3.5" />
                            {intl.formatMessage({
                              id: 'project.materialLabels.editor.lbxReplace',
                            })}
                          </Button>
                          {pendingFile || form.lbxStoragePath ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => void handleDownloadLbx()}
                            >
                              <Download className="size-3.5" />
                              {intl.formatMessage({
                                id: 'project.materialLabels.editor.lbxDownload',
                              })}
                            </Button>
                          ) : null}
                        </div>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isParsingFile}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <FileUp className="size-3.5" />
                        {intl.formatMessage({
                          id: 'project.materialLabels.editor.lbxChoose',
                        })}
                      </Button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-[8.75rem_minmax(0,1fr)] items-center gap-3">
                  <Label>
                    {intl.formatMessage({
                      id: 'project.materialLabels.fields.size',
                    })}
                  </Label>
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <Badge variant="secondary" size="md">
                      {form.widthMm} × {form.heightMm} mm
                    </Badge>
                    <Badge variant="primary" appearance="light" size="md">
                      {intl.formatMessage({
                        id: 'project.materialLabels.editor.tapeWidth',
                      })}
                      : {form.tapeWidthMm ?? form.heightMm} mm
                    </Badge>
                  </div>
                </div>

                <div className="grid grid-cols-[8.75rem_minmax(0,1fr)] items-center gap-3">
                  <Label htmlFor="label-template-default">
                    {intl.formatMessage({
                      id: 'project.materialLabels.fields.default',
                    })}
                  </Label>
                  <div>
                    <Switch
                      id="label-template-default"
                      checked={form.isDefault}
                      onCheckedChange={(isDefault) =>
                        setForm((current) => ({ ...current, isDefault }))
                      }
                    />
                  </div>
                </div>

                {isEditing ? (
                  <div className="grid grid-cols-[8.75rem_minmax(0,1fr)] items-center gap-3">
                    <Label htmlFor="label-template-active">
                      {intl.formatMessage({
                        id: form.isActive
                          ? 'project.materialLabels.states.active'
                          : 'project.materialLabels.states.inactive',
                      })}
                    </Label>
                    <div>
                      <Switch
                        id="label-template-active"
                        checked={form.isActive}
                        onCheckedChange={(isActive) =>
                          setForm((current) => ({ ...current, isActive }))
                        }
                      />
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-semibold">
                  {intl.formatMessage({
                    id: 'project.materialLabels.editor.recommendationSettings',
                  })}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-[8.75rem_minmax(0,1fr)] items-start gap-3">
                  <Label className="pt-1.5">
                    {intl.formatMessage({
                      id: 'project.materialLabels.fields.recommendedAssetTypes',
                    })}
                  </Label>
                  <div className="space-y-2">
                    {MATERIAL_ASSET_TYPES.map((assetType) => {
                      const isRecommended =
                        form.recommendedAssetTypes.includes(assetType);
                      const isDefaultForType =
                        form.defaultAssetTypes.includes(assetType);
                      return (
                        <div
                          key={assetType}
                          className="rounded-md border border-border px-3 py-2"
                        >
                          <label className="flex cursor-pointer items-center gap-2 text-sm">
                            <Checkbox
                              checked={isRecommended}
                              onCheckedChange={(checked) => {
                                const nextRecommended =
                                  checked === true
                                    ? [...form.recommendedAssetTypes, assetType]
                                    : form.recommendedAssetTypes.filter(
                                        (item) => item !== assetType,
                                      );
                                const nextDefault =
                                  checked === true
                                    ? form.defaultAssetTypes
                                    : form.defaultAssetTypes.filter(
                                        (item) => item !== assetType,
                                      );
                                setForm((current) => ({
                                  ...current,
                                  recommendedAssetTypes: nextRecommended,
                                  defaultAssetTypes: nextDefault,
                                }));
                              }}
                            />
                            <span>
                              {intl.formatMessage({
                                id: getMaterialAssetTypeMessageId(assetType),
                              })}
                            </span>
                          </label>
                          {isRecommended && form.isActive ? (
                            <label className="mt-1.5 ml-6 flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                              <Checkbox
                                checked={isDefaultForType}
                                onCheckedChange={(checked) => {
                                  const nextDefault =
                                    checked === true
                                      ? [...form.defaultAssetTypes, assetType]
                                      : form.defaultAssetTypes.filter(
                                          (item) => item !== assetType,
                                        );
                                  setForm((current) => ({
                                    ...current,
                                    defaultAssetTypes: nextDefault,
                                  }));
                                }}
                              />
                              <span>
                                {intl.formatMessage({
                                  id: 'project.materialLabels.fields.defaultForAssetType',
                                })}
                              </span>
                            </label>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-[8.75rem_minmax(0,1fr)] items-start gap-3">
                  <Label className="pt-2">
                    {intl.formatMessage({
                      id: 'project.materialLabels.fields.recommendedGroups',
                    })}
                  </Label>
                  <MultiSelect
                    ariaLabel={intl.formatMessage({
                      id: 'project.materialLabels.fields.recommendedGroups',
                    })}
                    value={form.recommendedGroupIds}
                    options={groupOptions}
                    placeholder={intl.formatMessage({
                      id: 'project.materialLabels.fields.recommendedGroupsPlaceholder',
                    })}
                    emptyMessage={intl.formatMessage({
                      id: 'project.materialLabels.fields.recommendedGroupsEmpty',
                    })}
                    showSelectedOptionWrapper
                    selectedOptionsLayout="fit"
                    size="md"
                    onChange={(recommendedGroupIds) =>
                      setForm((current) => ({
                        ...current,
                        recommendedGroupIds,
                        defaultGroupIds: current.defaultGroupIds.filter((id) =>
                          recommendedGroupIds.includes(id),
                        ),
                      }))
                    }
                  />
                </div>

                {form.recommendedGroupIds.length > 0 ? (
                  <div className="grid grid-cols-[8.75rem_minmax(0,1fr)] items-start gap-3">
                    <Label className="pt-2">
                      {intl.formatMessage({
                        id: 'project.materialLabels.fields.defaultGroups',
                      })}
                    </Label>
                    <MultiSelect
                      ariaLabel={intl.formatMessage({
                        id: 'project.materialLabels.fields.defaultGroups',
                      })}
                      value={form.defaultGroupIds}
                      options={defaultGroupOptions}
                      placeholder={intl.formatMessage({
                        id: 'project.materialLabels.fields.defaultGroupsPlaceholder',
                      })}
                      emptyMessage={intl.formatMessage({
                        id: 'project.materialLabels.fields.recommendedGroupsEmpty',
                      })}
                      showSelectedOptionWrapper
                      selectedOptionsLayout="fit"
                      size="md"
                      onChange={(defaultGroupIds) =>
                        setForm((current) => ({ ...current, defaultGroupIds }))
                      }
                    />
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <Card>
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0">
                <CardTitle className="text-sm font-semibold">
                  {intl.formatMessage({
                    id: 'project.materialLabels.editor.previewTitle',
                  })}
                </CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant={previewMode === 'svg' ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => setPreviewMode('svg')}
                  >
                    {intl.formatMessage({
                      id: 'project.materialLabels.editor.previewModeSvg',
                    })}
                  </Button>
                  <Button
                    type="button"
                    variant={previewMode === 'bpac' ? 'secondary' : 'ghost'}
                    size="sm"
                    loading={isLoadingBpacPreview}
                    loadingText={intl.formatMessage({
                      id: 'project.materialLabels.states.rendering',
                    })}
                    disabled={!form.lbxStoragePath || Boolean(pendingFile)}
                    onClick={() => void requestBpacPreview()}
                  >
                    <Printer className="size-3.5" />
                    {intl.formatMessage({
                      id: 'project.materialLabels.editor.previewModeBpac',
                    })}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsPreviewDialogOpen(true)}
                  >
                    {intl.formatMessage({
                      id: previewMaterial
                        ? 'project.materialLabels.actions.changePreviewMaterial'
                        : 'project.materialLabels.actions.choosePreviewMaterial',
                    })}
                  </Button>
                  {previewMaterial ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setPreviewMaterial(null)}
                    >
                      {intl.formatMessage({
                        id: 'project.materialLabels.actions.clearPreviewMaterial',
                      })}
                    </Button>
                  ) : null}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex min-h-52 items-center justify-center rounded-lg border bg-muted/30 p-6">
                  {form.lbxSchema.objects.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {intl.formatMessage({
                        id: 'project.materialLabels.editor.mappingEmpty',
                      })}
                    </p>
                  ) : previewMode === 'bpac' && bpacPreviewDataUrl ? (
                    <img
                      src={bpacPreviewDataUrl}
                      alt={form.name || 'Label preview'}
                      className="max-h-48 max-w-full border bg-white shadow-sm"
                    />
                  ) : previewSvg ? (
                    <div
                      className="overflow-hidden border bg-white shadow-sm [&>svg]:block [&>svg]:size-full"
                      style={{
                        width: `${Math.round(form.widthMm * previewScale)}px`,
                        height: `${Math.round(form.heightMm * previewScale)}px`,
                      }}
                      dangerouslySetInnerHTML={{ __html: previewSvg }}
                    />
                  ) : (
                    <Skeleton
                      className="rounded-sm"
                      style={{
                        width: `${Math.round(form.widthMm * previewScale)}px`,
                        height: `${Math.round(form.heightMm * previewScale)}px`,
                      }}
                    />
                  )}
                </div>

                {hasLabelNoteBinding ? (
                  <div className="grid grid-cols-[8.75rem_minmax(0,1fr)] items-center gap-3">
                    <Label htmlFor="label-template-preview-note">
                      {intl.formatMessage({
                        id: 'project.materialLabels.print.labelNote',
                      })}
                    </Label>
                    <Input
                      id="label-template-preview-note"
                      value={previewNote}
                      onChange={(event) => setPreviewNote(event.target.value)}
                    />
                  </div>
                ) : null}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-semibold">
                  {intl.formatMessage({
                    id: 'project.materialLabels.editor.mappingSectionTitle',
                  })}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {form.lbxSchema.mappings.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    {intl.formatMessage({
                      id: form.lbxFileName
                        ? 'project.materialLabels.editor.mappingNoObjects'
                        : 'project.materialLabels.editor.mappingEmpty',
                    })}
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-md border">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 font-medium">
                            {intl.formatMessage({
                              id: 'project.materialLabels.editor.objectNameColumn',
                            })}
                          </th>
                          <th className="px-3 py-2 font-medium">
                            {intl.formatMessage({
                              id: 'project.materialLabels.editor.objectKindColumn',
                            })}
                          </th>
                          <th className="px-3 py-2 font-medium">
                            {intl.formatMessage({
                              id: 'project.materialLabels.editor.sampleValueColumn',
                            })}
                          </th>
                          <th className="w-60 px-3 py-2 font-medium">
                            {intl.formatMessage({
                              id: 'project.materialLabels.editor.bindingColumn',
                            })}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {form.lbxSchema.mappings.map((mapping) => {
                          const compatibleOptions =
                            MATERIAL_LABEL_BINDING_OPTIONS.filter((option) =>
                              option.compatibleKinds.includes(
                                mapping.objectKind as
                                  'text' | 'qrcode' | 'barcode',
                              ),
                            );
                          return (
                            <tr key={mapping.objectName}>
                              <td className="px-3 py-2 font-mono text-xs font-medium">
                                {mapping.objectName}
                              </td>
                              <td className="px-3 py-2">
                                <Badge variant="secondary" size="sm">
                                  {intl.formatMessage({
                                    id: `project.materialLabels.objectKinds.${mapping.objectKind}`,
                                  })}
                                </Badge>
                              </td>
                              <td className="max-w-52 truncate px-3 py-2 text-xs text-muted-foreground">
                                {sampleByObjectName.get(mapping.objectName) ||
                                  '—'}
                              </td>
                              <td className="px-3 py-2">
                                <Select
                                  value={mapping.binding}
                                  onValueChange={(value) =>
                                    handleUpdateMapping(
                                      mapping.objectName,
                                      value as MaterialLabelBindingTarget,
                                    )
                                  }
                                >
                                  <SelectTrigger className="h-8">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {compatibleOptions.map((option) => (
                                      <SelectItem
                                        key={option.key}
                                        value={option.key}
                                      >
                                        {intl.formatMessage({
                                          id: option.messageId,
                                        })}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <MaterialSelectionDialog
        open={isPreviewDialogOpen}
        onOpenChange={setIsPreviewDialogOpen}
        selectionMode="single"
        excludeReserved={false}
        allowReservedSelection
        selectedMaterialIds={previewMaterial ? [previewMaterial.id] : []}
        onConfirm={(ids, addedMaterials) => {
          const selectedId = ids[0];
          const found = addedMaterials.find((item) => item.id === selectedId);
          setPreviewMaterial(found ?? null);
        }}
      />
    </div>
  );
}
