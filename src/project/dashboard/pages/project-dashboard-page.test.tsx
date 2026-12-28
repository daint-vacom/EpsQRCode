import { dashboardMessagesVi } from '@/project/dashboard/messages';
import { formatCompactVnd } from '@/project/dashboard/model/accounting-dashboard';
import { readDashboardPeriodUrlState } from '@/project/dashboard/model/dashboard-period-url';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ProjectDashboardPage } from './project-dashboard-page';

const mockHasPermission = vi.fn();

vi.mock('@/providers/user-provider', () => ({
  useUser: () => ({
    userId: 'user-1',
    hasPermission: mockHasPermission,
  }),
}));

vi.mock('@/providers/workspace-provider', () => ({
  useWorkspace: () => ({
    isPermissionsPending: false,
  }),
}));

vi.mock(
  '@/project/dashboard/components/equipment-overview-dashboard-panel',
  () => ({
    EquipmentOverviewDashboardPanel: () => (
      <div data-testid="equipment-overview-panel">Equipment Overview Panel</div>
    ),
  }),
);

vi.mock('@/project/dashboard/components/handover-dashboard-panel', () => ({
  HandoverDashboardPanel: () => (
    <div data-testid="handover-dashboard-panel">Handover Panel</div>
  ),
}));

vi.mock('@/project/dashboard/components/accounting-dashboard-panel', () => ({
  AccountingDashboardPanel: () => (
    <div data-testid="accounting-dashboard-panel">Accounting Panel</div>
  ),
}));

vi.mock('@/project/reports/pages/safety-inspection-report-page', () => ({
  SafetyInspectionReportPage: () => (
    <div data-testid="inspection-dashboard-panel">Inspection Panel</div>
  ),
}));

function renderDashboard(initialEntry = '/') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <IntlProvider locale="vi" messages={dashboardMessagesVi}>
        <MemoryRouter initialEntries={[initialEntry]}>
          <ProjectDashboardPage />
        </MemoryRouter>
      </IntlProvider>
    </QueryClientProvider>,
  );
}

describe('ProjectDashboardPage', () => {
  it('renders the 4 domain tabs with Equipment overview first and default', () => {
    mockHasPermission.mockReturnValue(true);

    renderDashboard('/?dashboardView=default');

    expect(screen.queryByRole('tab', { name: 'Mặc định' })).toBeNull();
    expect(
      screen.getByRole('tab', { name: 'Tổng quan thiết bị' }),
    ).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Bàn giao' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Kế toán' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Kiểm định' })).toBeTruthy();
    expect(screen.getByTestId('equipment-overview-panel')).toBeTruthy();
  });

  it('allows Equipment overview, Accounting and Inspection tabs when user has only material view permission', () => {
    mockHasPermission.mockImplementation(
      (code: string) => code === 'materials:material:view',
    );

    renderDashboard('/');

    expect(
      screen.getByRole('tab', { name: 'Tổng quan thiết bị' }),
    ).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Bàn giao' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Kế toán' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Kiểm định' })).toBeTruthy();
    expect(screen.getByTestId('equipment-overview-panel')).toBeTruthy();
  });

  it('falls back to Accounting tab when user has only receipt view permission', () => {
    mockHasPermission.mockImplementation(
      (code: string) => code === 'materials:receipt:view',
    );

    renderDashboard('/');

    expect(
      screen.queryByRole('tab', { name: 'Tổng quan thiết bị' }),
    ).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Bàn giao' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Kế toán' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Kiểm định' })).toBeNull();
    expect(screen.getByTestId('accounting-dashboard-panel')).toBeTruthy();
  });

  it('shows access error state when user lacks all dashboard permissions', () => {
    mockHasPermission.mockReturnValue(false);

    renderDashboard('/');

    expect(
      screen.getByText('Bạn chưa được cấp quyền xem nội dung tổng quan'),
    ).toBeTruthy();
  });
});

describe('dashboard helpers', () => {
  it('formats compact VND values cleanly', () => {
    expect(formatCompactVnd(12_480_000_000)).toContain('tỷ ₫');
    expect(formatCompactVnd(850_000_000)).toContain('tr ₫');
    expect(formatCompactVnd(450_000)).toContain('₫');
  });

  it('reads default current-year period when URL has no params', () => {
    const state = readDashboardPeriodUrlState(new URLSearchParams(), 2026);
    expect(state.selectedPeriod).toBe('current-year');
    expect(state.startDate).toBe('2026-01-01');
    expect(state.endDate).toBe('2026-12-31');
  });
});
