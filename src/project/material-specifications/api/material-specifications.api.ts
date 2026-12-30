import {
  epsApi,
  epsGraphql,
  getEpsUpdatedAt,
  loadAllEpsNodes,
  patchEps,
  type EpsRecord,
} from '@/features/eps/api/eps-api-client';
import type {
  MaterialSpecification,
  MaterialSpecificationFilterSummary,
  MaterialSpecificationFormValues,
} from '../model/material-specification';

type EpsMaterialSpecification = Omit<
  EpsRecord<MaterialSpecification>,
  'unit' | 'options'
> & {
  unit: string | null;
  options: Array<{ id: string; label: string; name: string | null }>;
};

const MATERIAL_SPECIFICATIONS_QUERY = `
  query MaterialSpecifications($first: Int, $after: String) {
    materialSpecifications(first: $first, after: $after) {
      nodes {
        id
        code
        name
        dataType
        unit
        description
        options { id label name }
        defaultValue
        createdAt
        updatedAt
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

function toPayload(values: MaterialSpecificationFormValues) {
  const isMeasurement = ['number', 'length', 'weight'].includes(
    values.dataType,
  );
  const defaultValue = values.defaultValue;
  const valueUnit =
    values.dataType === 'length' || values.dataType === 'weight'
      ? values.unit
      : values.unit.trim() || undefined;
  let normalizedDefaultValue: MaterialSpecificationFormValues['defaultValue'] =
    null;
  if (Array.isArray(defaultValue)) {
    const validOptionIds = new Set(values.options.map((option) => option.id));
    normalizedDefaultValue = defaultValue.filter((value) =>
      validOptionIds.has(value),
    );
  } else if (
    values.dataType === 'text' ||
    values.dataType === 'date' ||
    values.dataType === 'color'
  ) {
    normalizedDefaultValue =
      typeof defaultValue === 'string' ? defaultValue : null;
  } else if (values.dataType === 'boolean') {
    normalizedDefaultValue =
      typeof defaultValue === 'boolean' ? defaultValue : null;
  } else if (isMeasurement) {
    normalizedDefaultValue =
      typeof defaultValue === 'object' &&
      defaultValue !== null &&
      'amount' in defaultValue
        ? { amount: defaultValue.amount, unit: valueUnit || undefined }
        : null;
  }
  return {
    name: values.name.trim(),
    dataType: values.dataType,
    unit: values.dataType === 'number' ? values.unit.trim() || null : null,
    description: values.description.trim() || null,
    options: values.options,
    defaultValue: normalizedDefaultValue,
  };
}

export async function loadMaterialSpecifications(
  signal?: AbortSignal,
): Promise<MaterialSpecification[]> {
  const nodes = await loadAllEpsNodes<EpsMaterialSpecification>(
    MATERIAL_SPECIFICATIONS_QUERY,
    {},
    signal,
  );
  return nodes.map((specification) => ({
    ...specification,
    unit: specification.unit ?? '',
    description: specification.description ?? '',
    options: specification.options.map((option) => ({
      ...option,
      name: option.name ?? undefined,
    })),
    updatedAt: getEpsUpdatedAt(specification),
  }));
}

export async function loadMaterialSpecificationFilterSummary(
  search = '',
  signal?: AbortSignal,
): Promise<MaterialSpecificationFilterSummary> {
  const { materialSpecificationFilterSummary } = await epsGraphql<{
    materialSpecificationFilterSummary: MaterialSpecificationFilterSummary;
  }>(
    `query ($search: String) {
      materialSpecificationFilterSummary(search: $search) {
        total text number boolean date color length weight
      }
    }`,
    { search: search.trim() || null },
    signal,
  );
  return materialSpecificationFilterSummary;
}

export async function createMaterialSpecification(
  values: MaterialSpecificationFormValues,
): Promise<void> {
  await epsApi.post('/material-specifications', {
    code: values.codeMode === 'manual' ? values.code.trim() : null,
    ...toPayload(values),
  });
}

export async function updateMaterialSpecification(
  id: string,
  values: MaterialSpecificationFormValues,
): Promise<void> {
  await patchEps(`/material-specifications/${id}`, {
    code: values.code.trim(),
    ...toPayload(values),
  });
}

export async function deleteMaterialSpecification(id: string): Promise<void> {
  await epsApi.delete(`/material-specifications/${id}`);
}
