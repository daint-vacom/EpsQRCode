import type { ReactNode } from 'react';
import { vi as messagesVi } from '@/i18n/messages/vi';
import type { MaterialGroup } from '@/project/material-groups/model/material-group';
import {
  MaterialModelForm,
  useMaterialModelForm,
} from '@/project/material-models/forms/material-model-form.generated';
import type { MaterialModel } from '@/project/material-models/model/material-model';
import { DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS } from '@/project/material-models/model/material-model';
import {
  MaterialForm,
  useMaterialForm,
} from '@/project/materials/forms/material-form.generated';
import { materialFormSchema } from '@/project/materials/forms/material-form.schema';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { describe, expect, it, vi } from 'vitest';
import { MaterialModelSelectionDialog } from './material-model-selection-dialog';

const sampleGroups: MaterialGroup[] = [
  {
    id: 'group-1',
    code: 'N-01',
    name: 'Thiết bị đo',
    parentId: null,
    description: '',
    labelTemplateId: null,
    requiresInspection: false,
    inspectionIntervalValue: 1,
    inspectionIntervalUnit: 'month',
    skipInitialInspection: false,
    safetyInspectionChecklist: [],
    specifications: [],
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
  },
  {
    id: 'group-2',
    code: 'N-02',
    name: 'Dụng cụ cơ khí',
    parentId: null,
    description: '',
    labelTemplateId: null,
    requiresInspection: false,
    inspectionIntervalValue: 1,
    inspectionIntervalUnit: 'month',
    skipInitialInspection: false,
    safetyInspectionChecklist: [],
    specifications: [],
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
  },
];

const sampleModels: MaterialModel[] = [
  {
    id: 'model-1',
    code: 'MOD-01',
    name: 'Đồng hồ đo áp suất',
    groupId: 'group-1',
    assetType: 'fixed_asset',
    description: '',
    externalCodes: [],
    linkedCodes: [],
    manufacturer: '',
    unit: 'Cái',
    unitPriceDefault: null,
    requiresInspection: false,
    inspectionIntervalValue: 1,
    inspectionIntervalUnit: 'month',
    skipInitialInspection: false,
    useGroupSafetyInspectionChecklist: false,
    safetyInspectionChecklist: [],
    specifications: [],
    images: [],
    imageUrl: null,
    publicDisplaySettings: DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
  },
  {
    id: 'model-2',
    code: 'MOD-02',
    name: 'Cờ lê lực',
    groupId: 'group-2',
    assetType: 'tool_equipment',
    description: '',
    externalCodes: [],
    linkedCodes: [],
    manufacturer: '',
    unit: 'Cái',
    unitPriceDefault: null,
    requiresInspection: false,
    inspectionIntervalValue: 1,
    inspectionIntervalUnit: 'month',
    skipInitialInspection: false,
    useGroupSafetyInspectionChecklist: false,
    safetyInspectionChecklist: [],
    specifications: [],
    images: [],
    imageUrl: null,
    publicDisplaySettings: DEFAULT_MATERIAL_PUBLIC_DISPLAY_SETTINGS,
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    updatedAt: new Date('2026-01-01T00:00:00Z'),
  },
];

vi.mock('@/project/material-models/hooks/use-material-models', () => ({
  useMaterialModelsQuery: () => ({
    data: sampleModels,
    isPending: false,
    isFetching: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useMaterialGroupModelCountsQuery: () => ({
    data: undefined,
    isPending: false,
    isError: false,
  }),
}));

vi.mock('@/project/material-groups/hooks/use-material-groups', () => ({
  useMaterialGroupsQuery: () => ({
    data: sampleGroups,
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

vi.mock('@/providers/user-provider', () => ({
  useUser: () => ({ userId: 'user-1', hasPermission: () => true }),
}));

function renderWithProviders(ui: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <IntlProvider locale="vi" messages={messagesVi}>
        {ui}
      </IntlProvider>
    </QueryClientProvider>,
  );
}

function MaterialFormHarness() {
  const form = useMaterialForm();
  return (
    <MaterialForm
      form={form}
      onSubmit={vi.fn()}
      mode="create"
      models={sampleModels}
      capitalSourceIdOptions={[]}
      renderFormElement={false}
    />
  );
}

describe('MaterialModelSelectionDialog & MaterialForm model picker', () => {
  it('filters models using the group card inside MaterialModelSelectionDialog', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    renderWithProviders(
      <MaterialModelSelectionDialog
        open
        onOpenChange={vi.fn()}
        onConfirm={onConfirm}
        selectionMode="single"
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Đồng hồ đo áp suất')).toBeInTheDocument();
    expect(within(dialog).getByText('Cờ lê lực')).toBeInTheDocument();

    await user.click(
      within(dialog).getByRole('button', { name: 'Dụng cụ cơ khí' }),
    );

    expect(
      within(dialog).queryByText('Đồng hồ đo áp suất'),
    ).not.toBeInTheDocument();
    expect(within(dialog).getByText('Cờ lê lực')).toBeInTheDocument();
  });

  it('opens the model selection dialog via Chọn button in MaterialForm create mode', async () => {
    const user = userEvent.setup();
    renderWithProviders(<MaterialFormHarness />);

    await user.click(screen.getByRole('button', { name: 'Chọn' }));

    const dialog = screen.getByRole('dialog');
    const row = within(dialog)
      .getByText('Đồng hồ đo áp suất')
      .closest('tr') as HTMLElement;
    await user.click(within(row).getByRole('checkbox'));
    await user.click(
      within(dialog).getByRole('button', { name: 'Chọn 1 mẫu thiết bị' }),
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByText('Đồng hồ đo áp suất')).toBeInTheDocument();
    expect(screen.getByText('MOD-01')).toBeInTheDocument();
  });

  it('requires assetType in materialFormSchema and includes assetType field in MaterialModelForm', () => {
    const missingAssetType = materialFormSchema.safeParse({
      code: '',
      codeMode: 'auto',
      assetType: null,
      modelId: '10000000-0000-4000-8000-000000000001',
      useModelImages: true,
      nameOverride: '',
      descriptionOverride: '',
      unit: '',
      serialNumber: '',
      linkedCodes: [],
      placedIntoServiceDate: '',
      capitalSourceId: '',
      unitPriceOverride: null,
      ownerPartyId: '10000000-0000-4000-8000-000000000002',
      condition: 'good',
      note: '',
      specificationOverrides: {},
    });
    expect(missingAssetType.success).toBe(false);

    const validAssetType = materialFormSchema.safeParse({
      code: '',
      codeMode: 'auto',
      assetType: 'fixed_asset',
      modelId: '10000000-0000-4000-8000-000000000001',
      useModelImages: true,
      nameOverride: '',
      descriptionOverride: '',
      unit: '',
      serialNumber: '',
      linkedCodes: [],
      placedIntoServiceDate: '',
      capitalSourceId: '',
      unitPriceOverride: null,
      ownerPartyId: '10000000-0000-4000-8000-000000000002',
      condition: 'good',
      note: '',
      specificationOverrides: {},
    });
    expect(validAssetType.success).toBe(true);

    function ModelFormHarness() {
      const form = useMaterialModelForm();
      return (
        <MaterialModelForm
          form={form}
          onSubmit={vi.fn()}
          mode="create"
          codePattern="MauTB-001"
          resetKey="create"
          renderFormElement={false}
        />
      );
    }

    renderWithProviders(<ModelFormHarness />);
    expect(screen.getByText('Loại thiết bị')).toBeInTheDocument();
  });
});
