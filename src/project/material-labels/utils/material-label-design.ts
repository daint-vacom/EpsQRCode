import type { MaterialGroup } from '@/project/material-groups/model/material-group';
import { MATERIAL_MODEL_IMAGES_BUCKET } from '@/project/material-models/api/material-models.api';
import type { Material } from '@/project/materials/model/material';
import {
  getMaterialCodeLabelFallback,
  normalizeMaterialAssetType,
  type MaterialAssetType,
} from '@/project/materials/model/material-asset-type';
import { getMaterialQrUrl } from '@/project/materials/utils/material-qr';
import {
  Canvas,
  FabricImage,
  StaticCanvas,
  Textbox,
  type FabricObject,
} from 'fabric';
import QRCode from 'qrcode';
import { createSignedStorageUrl } from '@/lib/storage';
import type {
  MaterialLabelTemplate,
  MaterialLabelTemplateDesign,
} from '../model/material-label-template';

export const LABEL_EDITOR_PIXELS_PER_MM = 4;
export const LABEL_DEFAULT_WIDTH_MM = 60;
export const LABEL_DEFAULT_HEIGHT_MM = 20;
export const LABEL_MIN_WIDTH_MM = 20;
export const LABEL_MAX_WIDTH_MM = 200;
export const LABEL_MIN_HEIGHT_MM = 10;
export const LABEL_MAX_HEIGHT_MM = 120;
export const MATERIAL_LABEL_NOTE_BINDING = 'print.labelNote';

export function normalizeMaterialLabelTextbox(object: FabricObject) {
  if (object.type !== 'textbox') return;
  const textbox = object as Textbox;
  textbox.set({
    clipPath: undefined,
    labelTextAreaHeight: undefined,
    lockScalingY: true,
  });
  textbox.setControlsVisibility({
    mt: false,
    mb: false,
    tl: false,
    tr: false,
    bl: false,
    br: false,
  });
  textbox.initDimensions();
  textbox.setCoords();
}

export const MATERIAL_LABEL_FIELDS = [
  {
    key: 'code',
    messageId: 'project.materialLabels.materialFields.code',
    sample: 'Mã thiết bị',
    kind: 'text',
  },
  {
    key: 'codeLabel',
    messageId: 'project.materialLabels.materialFields.codeLabel',
    sample: 'Mã thiết bị',
    kind: 'text',
  },
  {
    key: 'name',
    messageId: 'project.materialLabels.materialFields.name',
    sample: 'Tên thiết bị',
    kind: 'text',
  },
  {
    key: 'modelName',
    messageId: 'project.materialLabels.materialFields.modelName',
    sample: 'Tên mẫu thiết bị',
    kind: 'text',
  },
  {
    key: 'serialNumber',
    messageId: 'project.materialLabels.materialFields.serialNumber',
    sample: 'C02XG123KPH0',
    kind: 'text',
  },
  {
    key: 'ownerName',
    messageId: 'project.materialLabels.materialFields.ownerName',
    sample: 'Đơn vị đang giữ',
    kind: 'text',
  },
  {
    key: 'ownerCode',
    messageId: 'project.materialLabels.materialFields.ownerCode',
    sample: 'Mã đơn vị',
    kind: 'text',
  },
  {
    key: 'coverImage',
    messageId: 'project.materialLabels.materialFields.coverImage',
    sample: '',
    kind: 'image',
  },
] as const;

export const MATERIAL_LABEL_PRINT_INPUT_FIELDS = [
  {
    key: MATERIAL_LABEL_NOTE_BINDING,
    messageId: 'project.materialLabels.print.labelNoteBinding',
    sample: 'Ghi chú nhãn',
    kind: 'text',
  },
] as const;

export const MATERIAL_LABEL_BINDING_FIELDS = [
  ...MATERIAL_LABEL_FIELDS,
  ...MATERIAL_LABEL_PRINT_INPUT_FIELDS,
] as const;

export type MaterialLabelFieldKey =
  (typeof MATERIAL_LABEL_BINDING_FIELDS)[number]['key'];
export type MaterialLabelMaterialFieldKey =
  (typeof MATERIAL_LABEL_FIELDS)[number]['key'];
export type MaterialLabelTextFieldKey = Extract<
  MaterialLabelMaterialFieldKey,
  | 'code'
  | 'codeLabel'
  | 'name'
  | 'modelName'
  | 'serialNumber'
  | 'ownerName'
  | 'ownerCode'
>;

const QR_IMAGE_OPTIONS = {
  errorCorrectionLevel: 'H' as const,
  margin: 4,
  width: 1024,
  color: { dark: '#111111', light: '#ffffff' },
};

export async function createQrImageDataUrl(value: string): Promise<string> {
  return QRCode.toDataURL(value, QR_IMAGE_OPTIONS);
}

function createLabelTextbox({
  id,
  text,
  left,
  top,
  width,
  fontSize,
  fontWeight = 'normal',
  binding,
}: {
  id: string;
  text: string;
  left: number;
  top: number;
  width: number;
  fontSize: number;
  fontWeight?: string;
  binding: string;
}) {
  const textbox = new Textbox(text, {
    left,
    top,
    width,
    fontSize,
    originX: 'left',
    originY: 'top',
    fontFamily: 'Arial',
    fontWeight,
    fill: '#111827',
    lineHeight: 1.1,
    splitByGrapheme: false,
  });
  textbox.set({
    labelElementId: id,
    labelElementType: 'text',
    labelBinding: binding,
  });
  return textbox;
}

export async function addQrImageToCanvas(
  canvas: Canvas,
  value: string,
  options: { left?: number; top?: number; size?: number } = {},
) {
  const size = options.size ?? 96;
  const image = await FabricImage.fromURL(await createQrImageDataUrl(value));
  const left = options.left ?? Math.max(12, (canvas.getWidth() - size) / 2);
  const top = options.top ?? Math.max(12, (canvas.getHeight() - size) / 2);
  image.set({
    left,
    top,
    originX: 'left',
    originY: 'top',
    scaleX: size / Math.max(1, image.width ?? size),
    scaleY: size / Math.max(1, image.height ?? size),
    labelElementId: `qr-${crypto.randomUUID()}`,
    labelElementType: 'qr',
    qrCode: true,
  });
  canvas.add(image);
  canvas.setActiveObject(image);
  canvas.requestRenderAll();
  return image;
}

export async function loadMaterialLabelDesign(
  canvas: Canvas,
  design: MaterialLabelTemplateDesign | null | undefined,
  widthMm: number,
  heightMm: number,
  sampleMaterialId: string,
) {
  const width = Math.round(widthMm * LABEL_EDITOR_PIXELS_PER_MM);
  const height = Math.round(heightMm * LABEL_EDITOR_PIXELS_PER_MM);
  canvas.setDimensions({ width, height });
  canvas.clear();
  canvas.backgroundColor = '#ffffff';

  const objects = Array.isArray(design?.objects) ? design.objects : [];
  if (objects.length > 0) {
    await canvas.loadFromJSON(design as Record<string, unknown>);
    canvas.setDimensions({ width, height });
    canvas.backgroundColor = '#ffffff';
    canvas.getObjects().forEach((object) => {
      if (object.get('labelElementType') === 'qr' || object.get('qrCode')) {
        object.set({ labelElementType: 'qr', qrCode: true });
      }
      normalizeMaterialLabelTextbox(object);
    });
  } else {
    const margin = Math.round(width * 0.05);
    const qrSize = Math.min(height - margin * 2, Math.round(width * 0.34));
    await addQrImageToCanvas(canvas, getMaterialQrUrl(sampleMaterialId), {
      left: margin,
      top: Math.round((height - qrSize) / 2),
      size: qrSize,
    });
    const textLeft = margin + qrSize + Math.round(width * 0.045);
    const textWidth = Math.max(40, width - textLeft - margin);
    canvas.add(
      createLabelTextbox({
        id: 'field-name',
        text: 'Tên thiết bị',
        left: textLeft,
        top: Math.round(height * 0.2),
        width: textWidth,
        fontSize: Math.max(12, Math.round(height * 0.18)),
        binding: 'name',
      }),
      createLabelTextbox({
        id: 'field-code',
        text: 'Mã thiết bị',
        left: textLeft,
        top: Math.round(height * 0.62),
        width: textWidth,
        fontSize: Math.max(12, Math.round(height * 0.16)),
        binding: 'code',
      }),
    );
  }
  canvas.requestRenderAll();
}

export function serializeMaterialLabelDesign(
  canvas: Canvas,
): MaterialLabelTemplateDesign {
  const design = canvas.toObject([
    'labelElementId',
    'labelElementType',
    'labelBinding',
    'name',
    'editorLocked',
    'qrCode',
    'labelSampleValue',
    'labelSampleImageSrc',
  ]) as Record<string, unknown>;
  if (Array.isArray(design.objects)) {
    design.objects = design.objects.map((rawObject) => {
      const object = rawObject as Record<string, unknown>;
      const isBoundText =
        typeof object.labelBinding === 'string' &&
        Boolean(object.labelBinding) &&
        (object.type === 'textbox' || object.type === 'text') &&
        typeof object.labelSampleValue === 'string';
      return isBoundText
        ? { ...object, text: object.labelSampleValue }
        : object;
    });
  }
  return {
    ...design,
    version: 1,
  };
}

export function getMaterialBindingValue(
  material: Material,
  binding: MaterialLabelMaterialFieldKey,
) {
  switch (binding) {
    case 'code':
      return material.code;
    case 'codeLabel':
      return getMaterialCodeLabelFallback(material.assetType);
    case 'name':
      return material.nameOverride?.trim() || material.modelSnapshot.name;
    case 'modelName':
      return material.modelSnapshot.name;
    case 'serialNumber':
      return material.serialNumber ?? '';
    case 'ownerName':
      return material.ownerSnapshot.name;
    case 'ownerCode':
      return material.ownerSnapshot.code;
  }
}

async function getMaterialCoverImageUrl(material: Material) {
  const materialCover = material.images.find((image) => image.isCover);
  const modelCover = material.modelSnapshot.images.find(
    (image) => image.isCover,
  );
  return (
    materialCover?.url ||
    materialCover?.externalUrl ||
    modelCover?.externalUrl ||
    (modelCover?.storagePath
      ? await createSignedStorageUrl(
          MATERIAL_MODEL_IMAGES_BUCKET,
          modelCover.storagePath,
          3600,
        )
      : '')
  );
}

export async function applyMaterialLabelPreview(
  canvas: Canvas,
  material: Material | null,
  fallbackMaterialId: string,
  isCurrent: () => boolean = () => true,
) {
  const qrDataUrl = await createQrImageDataUrl(
    getMaterialQrUrl(material?.id ?? fallbackMaterialId),
  );
  const materialCoverUrl = material
    ? await getMaterialCoverImageUrl(material)
    : '';
  if (!isCurrent()) return;

  for (const object of canvas.getObjects()) {
    if (!isCurrent()) return;
    const binding = object.get('labelBinding');
    if (
      typeof binding === 'string' &&
      binding &&
      (object.type === 'textbox' || object.type === 'text')
    ) {
      const field = MATERIAL_LABEL_FIELDS.find((item) => item.key === binding);
      if (material && field?.kind === 'text') {
        object.set(
          'text',
          getMaterialBindingValue(
            material,
            field.key as MaterialLabelTextFieldKey,
          ),
        );
      } else {
        const sampleValue = object.get('labelSampleValue');
        if (typeof sampleValue === 'string') object.set('text', sampleValue);
      }
      normalizeMaterialLabelTextbox(object);
    }

    if (
      binding === 'coverImage' &&
      object.type === 'image' &&
      (material || object.get('labelSampleImageSrc'))
    ) {
      const image = object as FabricImage;
      const sampleSrc = String(object.get('labelSampleImageSrc') ?? '');
      const nextSrc = materialCoverUrl || sampleSrc;
      if (nextSrc && image.getSrc() !== nextSrc) {
        const displayWidth = image.getScaledWidth();
        const displayHeight = image.getScaledHeight();
        await image.setSrc(nextSrc, { crossOrigin: 'anonymous' });
        if (!isCurrent()) return;
        image.set({
          scaleX: displayWidth / Math.max(1, image.width ?? displayWidth),
          scaleY: displayHeight / Math.max(1, image.height ?? displayHeight),
        });
      }
    }

    if (object.get('labelElementType') === 'qr' || object.get('qrCode')) {
      const image = object as FabricImage;
      const displayWidth = image.getScaledWidth();
      const displayHeight = image.getScaledHeight();
      await image.setSrc(qrDataUrl);
      if (!isCurrent()) return;
      image.set({
        scaleX: displayWidth / Math.max(1, image.width ?? displayWidth),
        scaleY: displayHeight / Math.max(1, image.height ?? displayHeight),
        qrCode: true,
        labelElementType: 'qr',
      });
    }
  }

  canvas.requestRenderAll();
}

export async function renderMaterialLabelSvg(
  template: MaterialLabelTemplate,
  material: Material,
  labelNote = '',
) {
  const width = Math.round(template.widthMm * LABEL_EDITOR_PIXELS_PER_MM);
  const height = Math.round(template.heightMm * LABEL_EDITOR_PIXELS_PER_MM);
  const canvas = new StaticCanvas(document.createElement('canvas'), {
    width,
    height,
    backgroundColor: '#ffffff',
    renderOnAddRemove: false,
  });

  try {
    const objects = Array.isArray(template.design?.objects)
      ? template.design.objects
      : [];
    if (objects.length > 0) {
      await canvas.loadFromJSON(template.design as Record<string, unknown>);
      canvas.setDimensions({ width, height });
      canvas.backgroundColor = '#ffffff';
    } else {
      const interactiveCanvas = new Canvas(document.createElement('canvas'), {
        width,
        height,
        backgroundColor: '#ffffff',
        renderOnAddRemove: false,
      });
      await loadMaterialLabelDesign(
        interactiveCanvas,
        null,
        template.widthMm,
        template.heightMm,
        material.id,
      );
      await canvas.loadFromJSON(
        serializeMaterialLabelDesign(interactiveCanvas),
      );
      await interactiveCanvas.dispose();
    }

    canvas.getObjects().forEach((object) => {
      object.set({ originX: 'left', originY: 'top' });
      normalizeMaterialLabelTextbox(object);
      object.setCoords();
    });

    const qrDataUrl = await createQrImageDataUrl(getMaterialQrUrl(material.id));
    for (const object of canvas.getObjects()) {
      const binding = object.get('labelBinding');
      if (
        binding === MATERIAL_LABEL_NOTE_BINDING &&
        (object.type === 'textbox' || object.type === 'text')
      ) {
        (object as FabricObject & { text?: string }).set('text', labelNote);
      }
      if (typeof binding === 'string') {
        const field = MATERIAL_LABEL_FIELDS.find(
          (item) => item.key === binding,
        );
        if (field) {
          if (field.kind === 'text' && object.type === 'textbox') {
            (object as FabricObject & { text?: string }).set(
              'text',
              getMaterialBindingValue(
                material,
                field.key as MaterialLabelTextFieldKey,
              ),
            );
            normalizeMaterialLabelTextbox(object);
          } else if (field.kind === 'image' && object.type === 'image') {
            const materialCover = material.images.find(
              (image) => image.isCover,
            );
            const modelCover = material.modelSnapshot.images.find(
              (image) => image.isCover,
            );
            const coverImage =
              materialCover?.url ||
              materialCover?.externalUrl ||
              modelCover?.externalUrl ||
              (modelCover?.storagePath
                ? await createSignedStorageUrl(
                    MATERIAL_MODEL_IMAGES_BUCKET,
                    modelCover.storagePath,
                    3600,
                  )
                : '');
            if (coverImage) {
              const image = object as FabricImage;
              const displayWidth = image.getScaledWidth();
              const displayHeight = image.getScaledHeight();
              await image.setSrc(coverImage, { crossOrigin: 'anonymous' });
              image.set({
                scaleX: displayWidth / Math.max(1, image.width ?? displayWidth),
                scaleY:
                  displayHeight / Math.max(1, image.height ?? displayHeight),
              });
            }
          }
        }
      }
      if (object.get('labelElementType') === 'qr' || object.get('qrCode')) {
        const image = object as FabricImage;
        const displayWidth = image.getScaledWidth();
        const displayHeight = image.getScaledHeight();
        await image.setSrc(qrDataUrl);
        image.set({
          scaleX: displayWidth / Math.max(1, image.width ?? displayWidth),
          scaleY: displayHeight / Math.max(1, image.height ?? displayHeight),
          qrCode: true,
          labelElementType: 'qr',
        });
      }
    }

    canvas.requestRenderAll();
    return canvas.toSVG({ suppressPreamble: true });
  } finally {
    await canvas.dispose();
  }
}

function getEffectiveGroupForLabelTemplates(
  groupsById: ReadonlyMap<string, MaterialGroup>,
  groupId: string | null | undefined,
): MaterialGroup | null {
  let current = groupId ? groupsById.get(groupId) : undefined;
  const visited = new Set<string>();
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    if (
      (current.recommendedLabelTemplateIds?.length ?? 0) > 0 ||
      Boolean(current.defaultLabelTemplateId)
    ) {
      return current;
    }
    current = current.parentId ? groupsById.get(current.parentId) : undefined;
  }
  return null;
}

function isTemplateCompatibleWithAssetType(
  template: MaterialLabelTemplate,
  assetType: MaterialAssetType | null,
): boolean {
  if (!assetType) return true;
  const scoped = template.recommendedAssetTypes ?? [];
  return scoped.length === 0 || scoped.includes(assetType);
}

export function resolveLabelTemplateRecommendation(
  materials: readonly Material[],
  groups: readonly MaterialGroup[],
  activeTemplates: readonly MaterialLabelTemplate[],
  preferredTemplateByMaterialId?: ReadonlyMap<string, string | null>,
): {
  recommendedTemplateIds: Set<string>;
  defaultTemplateId: string;
} {
  const activeIds = new Set(activeTemplates.map((template) => template.id));
  const groupsById = new Map(groups.map((group) => [group.id, group]));
  const distinctAssetTypes = new Set(
    materials.map((material) => normalizeMaterialAssetType(material.assetType)),
  );
  const commonAssetType =
    distinctAssetTypes.size === 1 ? ([...distinctAssetTypes][0] ?? null) : null;

  const effectiveGroups: MaterialGroup[] = [];
  const seenGroupIds = new Set<string>();
  for (const material of materials) {
    const effectiveGroup = getEffectiveGroupForLabelTemplates(
      groupsById,
      material.modelSnapshot.groupId,
    );
    if (effectiveGroup && !seenGroupIds.has(effectiveGroup.id)) {
      seenGroupIds.add(effectiveGroup.id);
      effectiveGroups.push(effectiveGroup);
    }
  }

  const recommendedTemplateIds = new Set<string>();
  for (const group of effectiveGroups) {
    for (const templateId of group.recommendedLabelTemplateIds ?? []) {
      if (!activeIds.has(templateId)) continue;
      const template = activeTemplates.find((item) => item.id === templateId);
      if (
        template &&
        isTemplateCompatibleWithAssetType(template, commonAssetType)
      ) {
        recommendedTemplateIds.add(templateId);
      }
    }
  }

  if (commonAssetType) {
    for (const template of activeTemplates) {
      if (
        (template.recommendedAssetTypes ?? []).includes(commonAssetType) &&
        (effectiveGroups.length === 0 ||
          recommendedTemplateIds.size === 0 ||
          recommendedTemplateIds.has(template.id))
      ) {
        recommendedTemplateIds.add(template.id);
      }
    }
  }

  // 1. Existing per-material print preference when all materials share it.
  if (preferredTemplateByMaterialId && materials.length > 0) {
    const previousIds = materials.map((material) =>
      preferredTemplateByMaterialId.get(material.id),
    );
    const firstId = previousIds[0];
    if (
      firstId &&
      activeIds.has(firstId) &&
      previousIds.every((id) => id === firstId)
    ) {
      return { recommendedTemplateIds, defaultTemplateId: firstId };
    }
  }

  // 2. Group default (when compatible with common assetType) or group+type match.
  const groupDefaults = effectiveGroups
    .map((group) => group.defaultLabelTemplateId)
    .filter((id): id is string => Boolean(id && activeIds.has(id)));
  const uniqueGroupDefaults = [...new Set(groupDefaults)];
  if (uniqueGroupDefaults.length === 1) {
    const candidate = activeTemplates.find(
      (item) => item.id === uniqueGroupDefaults[0],
    );
    if (
      candidate &&
      isTemplateCompatibleWithAssetType(candidate, commonAssetType)
    ) {
      return { recommendedTemplateIds, defaultTemplateId: candidate.id };
    }
  }

  if (commonAssetType) {
    // Prefer a group-recommended template that is default or scoped to this assetType.
    const groupRecommendedTemplates = activeTemplates.filter((template) =>
      effectiveGroups.some((group) =>
        (group.recommendedLabelTemplateIds ?? []).includes(template.id),
      ),
    );
    const groupTypeDefault = groupRecommendedTemplates.find((template) =>
      (template.defaultAssetTypes ?? []).includes(commonAssetType),
    );
    if (groupTypeDefault) {
      return {
        recommendedTemplateIds,
        defaultTemplateId: groupTypeDefault.id,
      };
    }
    const groupTypeScoped = groupRecommendedTemplates.find((template) =>
      (template.recommendedAssetTypes ?? []).includes(commonAssetType),
    );
    if (groupTypeScoped) {
      return {
        recommendedTemplateIds,
        defaultTemplateId: groupTypeScoped.id,
      };
    }

    // 3. AssetType default or scoped template globally.
    const globalTypeDefault = activeTemplates.find((template) =>
      (template.defaultAssetTypes ?? []).includes(commonAssetType),
    );
    if (globalTypeDefault) {
      return {
        recommendedTemplateIds,
        defaultTemplateId: globalTypeDefault.id,
      };
    }
    const globalTypeScoped = activeTemplates.find((template) =>
      (template.recommendedAssetTypes ?? []).includes(commonAssetType),
    );
    if (globalTypeScoped) {
      return {
        recommendedTemplateIds,
        defaultTemplateId: globalTypeScoped.id,
      };
    }
  }

  // Fallback to single group default or first group-recommended active template.
  if (uniqueGroupDefaults.length === 1) {
    return {
      recommendedTemplateIds,
      defaultTemplateId: uniqueGroupDefaults[0],
    };
  }
  const firstRecommended = activeTemplates.find((template) =>
    recommendedTemplateIds.has(template.id),
  );
  if (firstRecommended) {
    return {
      recommendedTemplateIds,
      defaultTemplateId: firstRecommended.id,
    };
  }

  // 4. Global default / first active template.
  const fallbackId =
    activeTemplates.find((template) => template.isDefault)?.id ??
    activeTemplates[0]?.id ??
    '';
  return { recommendedTemplateIds, defaultTemplateId: fallbackId };
}
