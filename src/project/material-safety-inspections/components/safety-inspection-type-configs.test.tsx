import { vi as messagesVi } from '@/i18n/messages/vi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import { describe, expect, it, vi } from 'vitest';
import { SafetyInspectionTypeConfigs } from './safety-inspection-type-configs';

const mocks = vi.hoisted(() => ({
  save: vi.fn().mockResolvedValue('type-1'),
}));

vi.mock('../hooks/use-safety-inspection-type-configs', () => ({
  useSafetyInspectionTypeConfigsQuery: () => ({
    data: [
      {
        typeId: 'type-1',
        typeName: 'Kiểm tra định kỳ',
        checklist: [
          {
            id: 'g1',
            name: 'Nhóm',
            criteria: [{ id: 'c1', content: 'Kiểm tra' }],
          },
        ],
        intervalValue: 1,
        intervalUnit: 'month',
        enabled: true,
        startsOn: '2026-10-01',
        sourceKind: 'group',
        sourceId: 'scope-1',
        hasParent: true,
        directConfig: {
          nameOverride: null,
          checklist: null,
          checklistMode: 'replace',
          intervalValue: 1,
          intervalUnit: 'month',
          enabled: true,
          startsOn: '2026-10-01',
        },
      },
    ],
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useSaveSafetyInspectionTypeConfigMutation: () => ({
    mutateAsync: mocks.save,
    isPending: false,
    isError: false,
    reset: vi.fn(),
  }),
}));

function renderEditor() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <IntlProvider locale="vi" messages={messagesVi}>
      <QueryClientProvider client={client}>
        <SafetyInspectionTypeConfigs scopeKind="model" scopeId="scope-1" />
      </QueryClientProvider>
    </IntlProvider>,
  );
}

describe('SafetyInspectionTypeConfigs', () => {
  it('saves configuration without a manual schedule recalculation control', async () => {
    const user = userEvent.setup();
    renderEditor();

    expect(
      screen.queryByText(
        'Tính lại hạn hiện tại cho các thiết bị áp dụng chu kỳ này',
      ),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(mocks.save).toHaveBeenCalledWith(
        expect.not.objectContaining({
          recalculate: expect.anything(),
          expectedPreviewToken: expect.anything(),
        }),
      ),
    );
  });
});
