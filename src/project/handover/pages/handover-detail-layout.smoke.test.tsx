import { useRef, useState } from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DetailEntryLayout } from '@/components/layouts/detail-entry-layout';
import { handoverMessagesVi } from '../messages';
import type { HandoverDocument } from '../model/handover';
import { HandoverDetailPage } from './handover-detail-page';

const pendingDocument: HandoverDocument = {
  id: 'handover-1',
  code: 'BB-2026-001',
  type: 'loan',
  status: 'pending',
  mode: 'standard',
  receiptId: null,
  senderParty: {
    id: 'sender-1',
    code: 'S-1',
    name: 'Bộ phận giao',
    type: 'department',
  },
  recipientParty: {
    id: 'recipient-1',
    code: 'R-1',
    name: 'Bộ phận nhận',
    type: 'department',
  },
  senderRepresentative: null,
  recipientRepresentative: null,
  recipientHasQrAccount: true,
  plannedDate: '2026-10-20',
  dueDate: '2026-11-20',
  note: null,
  items: [
    {
      id: 'item-1',
      materialId: 'material-1',
      senderGroupId: 'group-1',
      receiverGroupId: null,
      modelId: 'model-1',
      onwardRecipientPartyId: null,
      materialCode: 'MAT-001',
      materialName: 'Thiết bị kiểm tra',
      modelCode: 'MODEL-1',
      modelName: 'Thiết bị',
      serialNumber: null,
      condition: 'good',
      note: null,
      senderCondition: 'good',
      receiverOutcome: 'pending',
    },
  ],
  attachments: [],
  version: 2,
  createdBy: 'user-sender',
  confirmedBy: null,
  createdAt: '2026-10-19T10:00:00Z',
  completedAt: null,
};

const mocks = vi.hoisted(() => ({
  document: null as HandoverDocument | null,
  act: vi.fn().mockResolvedValue('handover-1'),
}));

vi.mock('@zxing/browser', () => ({
  BrowserQRCodeReader: vi.fn().mockImplementation(() => ({
    decodeFromConstraints: vi.fn().mockResolvedValue({ stop: vi.fn() }),
  })),
}));

vi.mock('../api/handover-qr-scan.api', () => ({
  lookupHandoverScanMaterial: vi.fn(),
  lookupHandoverScanMaterialByCode: vi.fn(),
  createHandoverQrScanSession: vi.fn(),
  syncHandoverQrScanMaterials: vi.fn().mockResolvedValue(true),
  pollHandoverQrScanEvents: vi.fn(),
  closeHandoverQrScanSession: vi.fn().mockResolvedValue(true),
}));

vi.mock('@/project/materials/hooks/use-materials', () => ({
  useMaterialsByIdsQuery: () => [],
}));

vi.mock('@/providers/user-provider', () => ({
  useUser: () => ({ userId: 'user-receiver', hasPermission: () => true }),
}));
vi.mock('@/providers/workspace-provider', () => ({
  useWorkspace: () => ({ isPermissionsPending: false }),
}));
vi.mock('@/project/custodians/hooks/use-custodians', () => ({
  useHandoverCounterpartyOptionsQuery: () => ({ data: [] }),
  useCustodiansQuery: () => ({
    data: [
      {
        id: 'sender-1',
        code: 'S-1',
        name: 'Bộ phận giao',
        type: 'department',
        isActive: true,
        accountUserId: 'user-sender',
        accountUserIds: ['user-sender'],
        representativeUserId: null,
      },
      {
        id: 'recipient-1',
        code: 'R-1',
        name: 'Bộ phận nhận',
        type: 'department',
        isActive: true,
        canRepresent: true,
        accountUserId: 'user-receiver',
        accountUserIds: ['user-receiver'],
        representativeUserId: null,
      },
    ],
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));
vi.mock('../hooks/use-handovers', () => ({
  useHandoverQuery: () => ({
    data: mocks.document,
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useHandoverHistoryQuery: () => ({
    data: [],
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useHandoverActionMutation: () => ({
    isPending: false,
    mutateAsync: mocks.act,
  }),
  useCompleteHandoverOfflineMutation: () => ({
    isPending: false,
    mutateAsync: mocks.act,
  }),
  useWarehouseHandoverActionMutation: () => ({
    isPending: false,
    mutateAsync: vi.fn(),
  }),
}));

function HandoverActionHosts() {
  const approvalActionsTargetRef = useRef<HTMLDivElement>(null);
  const [recipientReviewTarget, setRecipientReviewTarget] =
    useState<HTMLDivElement | null>(null);
  return (
    <>
      <div
        role="region"
        aria-label="Bên nhận hiệu chỉnh"
        ref={setRecipientReviewTarget}
      />
      <section aria-label="Ký xác nhận">
        <div ref={approvalActionsTargetRef} />
      </section>
      <HandoverDetailPage
        actionsOnly
        approvalActionsTargetRef={approvalActionsTargetRef}
        recipientReviewTarget={recipientReviewTarget}
      />
    </>
  );
}

describe('handover detail inside the real detail-entry layout', () => {
  beforeEach(() => {
    mocks.document = pendingDocument;
    mocks.act.mockClear();
  });

  it('publishes a stable toolbar and receiver actions without a layout update loop', () => {
    render(
      <IntlProvider locale="vi" messages={handoverMessagesVi}>
        <MemoryRouter initialEntries={['/handovers/handover-1']}>
          <Routes>
            <Route path="/" element={<DetailEntryLayout />}>
              <Route path="handovers/:id" element={<HandoverDetailPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </IntlProvider>,
    );

    expect(
      screen.getByRole('heading', {
        name: 'Phiếu bàn giao: BB-2026-001',
        level: 1,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Xác nhận nhận đủ' }),
    ).toBeInTheDocument();
  });

  it('submits the adjustment from the review step when the recipient signs', async () => {
    render(
      <IntlProvider locale="vi" messages={handoverMessagesVi}>
        <MemoryRouter initialEntries={['/handovers/handover-1']}>
          <Routes>
            <Route path="/" element={<DetailEntryLayout />}>
              <Route path="handovers/:id" element={<HandoverActionHosts />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </IntlProvider>,
    );

    const review = screen.getByRole('region', { name: 'Bên nhận hiệu chỉnh' });
    fireEvent.click(within(review).getByRole('button', { name: /Thiết bị/ }));
    fireEvent.change(
      within(review).getByRole('textbox', { name: 'Ghi chú MAT-001' }),
      {
        target: { value: 'Ghi chú từ bước hiệu chỉnh' },
      },
    );
    const signing = screen.getByRole('region', { name: 'Ký xác nhận' });
    fireEvent.click(
      within(signing).getByRole('button', { name: 'Xác nhận nhận đủ' }),
    );

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('textbox')).not.toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Xác nhận nhận đủ' }),
    );
    expect(mocks.act).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'confirm',
        itemResults: [
          {
            materialId: 'material-1',
            groupId: 'group-1',
            outcome: 'received',
            condition: 'good',
            note: 'Ghi chú từ bước hiệu chỉnh',
            onwardRecipientPartyId: null,
          },
        ],
      }),
    );
  });

  it('allows auxiliary QR verification for the receiver and still confirms manually', async () => {
    render(
      <IntlProvider locale="vi" messages={handoverMessagesVi}>
        <MemoryRouter initialEntries={['/handovers/handover-1']}>
          <Routes>
            <Route path="/" element={<DetailEntryLayout />}>
              <Route path="handovers/:id" element={<HandoverActionHosts />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </IntlProvider>,
    );

    const review = screen.getByRole('region', { name: 'Bên nhận hiệu chỉnh' });
    expect(
      within(review).getByText('Đã đối chiếu QR: 0/1'),
    ).toBeInTheDocument();

    fireEvent.click(
      within(review).getByRole('button', { name: 'Quét QR đối chiếu' }),
    );
    const scannerDialog = await screen.findByRole('dialog');
    const input = within(scannerDialog).getByLabelText(
      'Hoặc nhập mã thiết bị / dán liên kết QR',
    );

    // Wrong material outside this handover is rejected.
    fireEvent.change(input, { target: { value: 'WRONG-999' } });
    fireEvent.click(
      within(scannerDialog).getByRole('button', { name: 'Kiểm tra' }),
    );
    await waitFor(() => {
      expect(
        within(within(scannerDialog).getByRole('status')).getByText(
          'Thiết bị WRONG-999 không thuộc phiếu bàn giao.',
        ),
      ).toBeInTheDocument();
    });

    // Matching material verifies.
    fireEvent.change(input, { target: { value: 'MAT-001' } });
    fireEvent.click(
      within(scannerDialog).getByRole('button', { name: 'Kiểm tra' }),
    );
    await waitFor(() => {
      expect(
        within(within(scannerDialog).getByRole('status')).getByText(
          'Đã đối chiếu MAT-001 — Thiết bị kiểm tra',
        ),
      ).toBeInTheDocument();
    });
    expect(
      within(review).getByText('Đã đối chiếu QR: 1/1'),
    ).toBeInTheDocument();
  });
});
