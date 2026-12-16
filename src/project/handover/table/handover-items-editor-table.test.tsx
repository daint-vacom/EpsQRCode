import type { Material } from '@/project/materials/model/material';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { IntlProvider } from 'react-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handoverMessagesVi } from '../messages';
import type { HandoverItem } from '../model/handover';
import type { HandoverFormValues } from '../model/handover-form-schema';
import { HandoverItemsEditorTable } from './handover-items-editor-table.generated';

const scanMocks = vi.hoisted(() => ({
  lookupById: vi.fn(),
  lookupByCode: vi.fn(),
  createSession: vi.fn(),
  syncMaterials: vi.fn().mockResolvedValue(true),
  pollEvents: vi.fn(),
  closeSession: vi.fn().mockResolvedValue(true),
}));

vi.mock('@zxing/browser', () => ({
  BrowserQRCodeReader: vi.fn().mockImplementation(() => ({
    decodeFromConstraints: vi.fn().mockResolvedValue({ stop: vi.fn() }),
  })),
}));

vi.mock('../api/handover-qr-scan.api', () => ({
  lookupHandoverScanMaterial: scanMocks.lookupById,
  lookupHandoverScanMaterialByCode: scanMocks.lookupByCode,
  createHandoverQrScanSession: scanMocks.createSession,
  syncHandoverQrScanMaterials: scanMocks.syncMaterials,
  pollHandoverQrScanEvents: scanMocks.pollEvents,
  closeHandoverQrScanSession: scanMocks.closeSession,
}));

vi.mock('@/project/materials/components/material-selection-dialog', () => ({
  MaterialSelectionDialog: () => null,
}));

const items: HandoverItem[] = ['MAT-001', 'MAT-002'].map((code, index) => ({
  id: `line-${index}`,
  materialId: `material-${index}`,
  senderGroupId: 'group-1',
  receiverGroupId: null,
  modelId: 'model-1',
  onwardRecipientPartyId: null,
  materialCode: code,
  materialName: 'Máy khoan',
  modelCode: 'MODEL-001',
  modelName: 'Mẫu máy khoan',
  serialNumber: null,
  condition: index === 0 ? 'good' : 'damaged',
  senderCondition: 'good',
  receiverOutcome: 'pending',
  note: null,
}));

function ReadOnlyHandoverTable({
  onViewMaterial,
}: { onViewMaterial?: (id: string) => void } = {}) {
  const form = useForm<HandoverFormValues>({
    defaultValues: {
      items: items.map(({ materialId, condition }) => ({
        materialId,
        groupId: 'group-1',
        condition,
        note: '',
      })),
    },
  });

  return (
    <IntlProvider locale="vi" messages={handoverMessagesVi} onError={() => {}}>
      <HandoverItemsEditorTable
        form={form}
        materials={[]}
        materialFilters={{}}
        initialMaterialSearch=""
        readOnly
        readOnlyItems={items}
        groupByModel
        onViewMaterial={onViewMaterial}
      />
    </IntlProvider>
  );
}

describe('HandoverItemsEditorTable', () => {
  it('groups snapshot items by model and expands the original materials', () => {
    render(<ReadOnlyHandoverTable />);

    const toggle = screen.getByRole('button', { name: /Mẫu máy khoan/ });
    const groupRow = within(toggle.closest('tr')!);
    expect(groupRow.getByText('2')).toBeInTheDocument();
    expect(groupRow.getByText('…')).toBeInTheDocument();
    expect(screen.queryByText('MAT-001')).toBeNull();

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('MAT-001')).toBeInTheDocument();
    expect(screen.getByText('MAT-002')).toBeInTheDocument();
  });

  it('opens each material from the expanded child rows', () => {
    const onViewMaterial = vi.fn();
    render(<ReadOnlyHandoverTable onViewMaterial={onViewMaterial} />);
    fireEvent.click(screen.getByRole('button', { name: /Mẫu máy khoan/ }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Xem thiết bị' })[0]);
    expect(onViewMaterial).toHaveBeenCalledWith('material-0');
  });
});

function makeScannedMaterial(
  id: string,
  code: string,
  name = 'Máy đo điện',
): Material {
  return {
    id,
    code,
    modelId: 'model-qr-1',
    modelSnapshot: {
      id: 'model-qr-1',
      code: 'MD-QR-1',
      name: 'Mẫu máy đo',
      groupId: null,
      description: '',
      externalCodes: [],
      linkedCodes: [],
      manufacturer: '',
      unit: 'cái',
      unitPriceDefault: null,
      requiresInspection: false,
      inspectionIntervalValue: 12,
      inspectionIntervalUnit: 'month',
      skipInitialInspection: false,
      useGroupSafetyInspectionChecklist: false,
      specifications: [],
      images: [],
      capturedAt: new Date(),
    },
    modelImage: null,
    useModelImages: true,
    modelImages: [],
    modelSafetyInspectionConfig: {
      requiresInspection: false,
      inspectionIntervalValue: 12,
      inspectionIntervalUnit: 'month',
      skipInitialInspection: false,
      safetyInspectionChecklist: [],
    },
    inspectionSettingsOverrideEnabled: false,
    requiresInspectionOverride: null,
    inspectionIntervalValueOverride: null,
    inspectionIntervalUnitOverride: null,
    safetyInspectionChecklistOverrideEnabled: false,
    safetyInspectionChecklistOverride: null,
    nameOverride: name,
    descriptionOverride: '',
    images: [],
    specificationOverrides: {},
    specificationOverrideLabels: {},
    serialNumber: null,
    linkedCodes: [],
    ownerPartyId: 'sender-1',
    ownerSnapshot: {
      kind: 'eps',
      type: 'department',
      partyId: 'sender-1',
      catalogPartyId: 'sender-1',
      departmentId: 'sender-1',
      departmentCode: 'PB-1',
      departmentName: 'Phòng 1',
      teamId: null,
      teamCode: null,
      teamName: null,
      employeeId: null,
      employeeCode: null,
      employeeName: null,
      sourceType: null,
      sourceId: null,
      departmentSourceId: null,
      teamSourceId: null,
      employeeSourceId: null,
      externalOrganizationId: null,
      warehouseId: null,
      scopePartyId: null,
      code: 'PB-1',
      name: 'Phòng 1',
      representativeName: '',
      phone: '',
      email: '',
      capturedAt: new Date(),
    },
    borrowerPartyId: null,
    borrowerSnapshot: null,
    condition: 'good',
    note: '',
    status: 'available',
    isActive: true,
    activeLoanHandoverId: null,
    reservedHandoverId: null,
    reservationStatus: null,
    version: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

function EditableHandoverTable() {
  const form = useForm<HandoverFormValues>({
    defaultValues: { items: [] },
  });

  return (
    <IntlProvider locale="vi" messages={handoverMessagesVi} onError={() => {}}>
      <HandoverItemsEditorTable
        form={form}
        materials={[]}
        materialFilters={{
          ownerPartyId: 'sender-1',
          status: 'available',
          isActive: true,
        }}
        initialMaterialSearch=""
        allowReservedByHandoverId="handover-1"
        handoverId="handover-1"
        handoverCode="BG-01"
        groupByModel
      />
    </IntlProvider>
  );
}

describe('HandoverItemsEditorTable QR scanning', () => {
  beforeEach(() => {
    scanMocks.lookupById.mockReset();
    scanMocks.lookupByCode.mockReset();
    scanMocks.createSession.mockReset();
    scanMocks.syncMaterials.mockClear();
    scanMocks.pollEvents.mockReset();
    scanMocks.closeSession.mockClear();
  });

  it('adds scanned material via QR URL, prevents duplicates, and surfaces rejections', async () => {
    const materialId = '11111111-2222-4333-8444-555555555555';
    const otherId = '22222222-2222-4333-8444-555555555555';
    scanMocks.lookupById
      .mockResolvedValueOnce({
        accepted: true,
        message: null,
        material: makeScannedMaterial(materialId, 'VT-001'),
      })
      .mockResolvedValueOnce({
        accepted: false,
        message: 'Vật tư VT-999 đang được giữ trong một phiếu bàn giao khác.',
        material: null,
      });

    render(<EditableHandoverTable />);

    fireEvent.click(screen.getByRole('button', { name: 'Quét mã QR' }));
    const dialog = await screen.findByRole('dialog');
    const input = within(dialog).getByLabelText(
      'Hoặc nhập mã thiết bị / dán liên kết QR',
    );

    fireEvent.change(input, {
      target: { value: `https://eps.test/vat-tu/${materialId}?open=scan` },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Kiểm tra' }));

    await waitFor(() => {
      expect(scanMocks.lookupById).toHaveBeenCalledWith(
        materialId,
        { ownerPartyId: 'sender-1', status: 'available', isActive: true },
        'handover-1',
      );
    });
    await waitFor(() => {
      expect(
        within(within(dialog).getByRole('status')).getByText(
          'Đã thêm VT-001 — Máy đo điện',
        ),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('1 thiết bị bàn giao')).toBeInTheDocument();

    // Scanning the same material again warns as duplicate without calling RPC again.
    fireEvent.change(input, {
      target: { value: `https://eps.test/vat-tu/${materialId}?open=scan` },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Kiểm tra' }));
    await waitFor(() => {
      expect(
        within(within(dialog).getByRole('status')).getByText(
          'Thiết bị VT-001 đã có trong phiếu.',
        ),
      ).toBeInTheDocument();
    });
    expect(scanMocks.lookupById).toHaveBeenCalledTimes(1);

    // Rejected material shows error and does not add to the table.
    fireEvent.change(input, {
      target: { value: `https://eps.test/vat-tu/${otherId}?open=scan` },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Kiểm tra' }));
    await waitFor(() => {
      expect(
        within(within(dialog).getByRole('status')).getByText(
          'Vật tư VT-999 đang được giữ trong một phiếu bàn giao khác.',
        ),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('1 thiết bị bàn giao')).toBeInTheDocument();
  });

  it('syncs scanned materials from remote phone session into desktop table', async () => {
    const syncedMaterialId = '33333333-2222-4333-8444-555555555555';
    scanMocks.createSession.mockResolvedValue({
      sessionId: 'session-1',
      token: 'token-abc',
      mode: 'sender_add',
      handoverId: 'handover-1',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
    });
    scanMocks.pollEvents.mockResolvedValue({
      sessionId: 'session-1',
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
      events: [
        {
          seq: 1,
          materialId: syncedMaterialId,
          materialCode: 'VT-009',
          materialName: 'Máy thủy bình',
          accepted: true,
          message: 'Đã gửi vật tư VT-009 sang máy tính.',
          createdAt: new Date(),
          material: makeScannedMaterial(
            syncedMaterialId,
            'VT-009',
            'Máy thủy bình',
          ),
        },
      ],
    });

    render(<EditableHandoverTable />);

    fireEvent.click(
      screen.getByRole('button', { name: 'Quét bằng điện thoại' }),
    );
    await waitFor(() => {
      expect(scanMocks.createSession).toHaveBeenCalledWith(
        expect.objectContaining({
          handoverId: 'handover-1',
          mode: 'sender_add',
        }),
      );
    });

    await waitFor(
      () => {
        expect(screen.getByText('1 thiết bị bàn giao')).toBeInTheDocument();
      },
      { timeout: 4000 },
    );

    // Closing the pairing QR dialog keeps the phone session active until explicitly ended.
    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(scanMocks.closeSession).not.toHaveBeenCalled();
    expect(screen.getByText('Đang kết nối điện thoại (1)')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Ngắt kết nối điện thoại' }),
    );
    expect(scanMocks.closeSession).toHaveBeenCalledWith('session-1');
  });
});
