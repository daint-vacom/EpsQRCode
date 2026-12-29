import { vi as messagesVi } from '@/i18n/messages/vi';
import type { HandoverDocument } from '@/project/handover/model/handover';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MaterialHandoverHistoryPanel } from './material-handover-history-panel';

const mocks = vi.hoisted(() => ({
  handovers: [] as HandoverDocument[],
  total: 0,
  isPending: false,
  isError: false,
  hasPermission: () => true,
  lastFilters: null as Record<string, unknown> | null,
}));

vi.mock('@/providers/user-provider', () => ({
  useUser: () => ({
    userId: 'user-1',
    hasPermission: mocks.hasPermission,
  }),
}));

vi.mock('@/project/handover/hooks/use-handovers', () => ({
  useHandoversQuery: (filters: Record<string, unknown>) => {
    mocks.lastFilters = filters;
    return {
      data: {
        items: mocks.handovers,
        total: mocks.total,
        page: 1,
        pageSize: 10,
      },
      isPending: mocks.isPending,
      isFetching: false,
      isError: mocks.isError,
      error: mocks.isError ? new Error('Load failed') : null,
      refetch: vi.fn(),
    };
  },
}));

const sampleHandover: HandoverDocument = {
  id: 'handover-1',
  code: 'BG-0001',
  type: 'transfer',
  status: 'completed',
  mode: 'standard',
  receiptId: null,
  senderParty: {
    id: 'party-1',
    code: 'P04',
    name: 'Phòng Kỹ Thuật - An Toàn',
    type: 'department',
  },
  recipientParty: {
    id: 'party-2',
    code: 'P01',
    name: 'Phòng Hành Chính',
    type: 'department',
  },
  senderRepresentative: null,
  recipientRepresentative: null,
  recipientHasQrAccount: true,
  plannedDate: null,
  dueDate: null,
  note: null,
  items: [
    {
      id: 'item-1',
      materialId: 'material-1',
      senderGroupId: 'group-1',
      receiverGroupId: null,
      modelId: 'model-1',
      onwardRecipientPartyId: null,
      materialCode: 'TB-001',
      materialName: 'Máy đo',
      modelCode: 'MOD-1',
      modelName: 'Máy đo',
      serialNumber: null,
      condition: 'good',
      note: null,
      senderCondition: 'good',
      receiverOutcome: 'received',
    },
  ],
  attachments: [],
  version: 1,
  createdBy: 'user-1',
  confirmedBy: 'user-2',
  createdAt: new Date('2026-12-20T08:00:00Z'),
  completedAt: new Date('2026-12-21T08:00:00Z'),
};

function renderPanel(canCreateHandover = true) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <IntlProvider locale="vi" messages={messagesVi}>
        <MemoryRouter>
          <MaterialHandoverHistoryPanel
            materialId="material-1"
            canCreateHandover={canCreateHandover}
          />
        </MemoryRouter>
      </IntlProvider>
    </QueryClientProvider>,
  );
}

describe('MaterialHandoverHistoryPanel', () => {
  beforeEach(() => {
    mocks.handovers = [];
    mocks.total = 0;
    mocks.isPending = false;
    mocks.isError = false;
    mocks.hasPermission = () => true;
    mocks.lastFilters = null;
  });

  it('passes materialId filter and renders handover history rows', () => {
    mocks.handovers = [sampleHandover];
    mocks.total = 1;

    renderPanel(true);

    expect(mocks.lastFilters).toMatchObject({
      materialId: 'material-1',
      page: 1,
      pageSize: 10,
    });
    expect(screen.getByText('BG-0001')).toBeInTheDocument();
    expect(screen.getByText('Phòng Kỹ Thuật - An Toàn')).toBeInTheDocument();
    expect(screen.getByText('Phòng Hành Chính')).toBeInTheDocument();
    expect(screen.getByText('Hoàn tất')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Lập phiếu bàn giao' }),
    ).toBeInTheDocument();
  });

  it('renders empty state when the material has no handovers', () => {
    renderPanel(false);

    expect(
      screen.getByText('Thiết bị này chưa có phiếu bàn giao nào.'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Lập phiếu bàn giao' }),
    ).not.toBeInTheDocument();
  });

  it('renders authorization error state without handover view permission', () => {
    mocks.hasPermission = () => false;

    renderPanel(true);

    expect(
      screen.getByText('Không có quyền xem phiếu bàn giao'),
    ).toBeInTheDocument();
  });
});
