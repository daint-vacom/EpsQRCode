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
import { HandoverQrScanPage } from './handover-qr-scan-page';

const mocks = vi.hoisted(() => ({
  loadSession: vi.fn(),
  submitEvent: vi.fn(),
}));

vi.mock('@zxing/browser', () => ({
  BrowserQRCodeReader: vi.fn().mockImplementation(() => ({
    decodeFromConstraints: vi.fn().mockResolvedValue({ stop: vi.fn() }),
  })),
}));

vi.mock('../api/handover-qr-scan.api', () => ({
  loadHandoverQrScanSessionByToken: mocks.loadSession,
  submitHandoverQrScanEvent: mocks.submitEvent,
}));

vi.mock('@/providers/user-provider', () => ({
  useUser: () => ({ userId: 'user-1', hasPermission: () => true }),
}));

vi.mock('@/providers/workspace-provider', () => ({
  useWorkspace: () => ({ isPermissionsPending: false }),
}));

describe('HandoverQrScanPage companion scanner', () => {
  beforeEach(() => {
    mocks.loadSession.mockReset();
    mocks.submitEvent.mockReset();
  });

  it('loads session, submits scanned QR material, and locks when desktop closes session', async () => {
    const materialId = '11111111-2222-4333-8444-555555555555';
    mocks.loadSession.mockResolvedValue({
      sessionId: 'session-1',
      token: 'token-123',
      mode: 'sender_add',
      handoverId: null,
      handoverCode: null,
      context: { handoverCode: 'BG-NHAP' },
      status: 'active',
      expiresAt: new Date(Date.now() + 60_000),
      recentEvents: [],
    });
    mocks.submitEvent
      .mockResolvedValueOnce({
        seq: 1,
        status: 'accepted',
        accepted: true,
        sessionStatus: 'active',
        materialId,
        materialCode: 'VT-001',
        materialName: 'Máy đo',
        message: 'Đã gửi vật tư VT-001 sang máy tính.',
      })
      .mockResolvedValueOnce({
        seq: 2,
        status: 'duplicate',
        accepted: false,
        sessionStatus: 'active',
        materialId,
        materialCode: 'VT-001',
        materialName: 'Máy đo',
        message: 'Vật tư VT-001 đã có trong phiếu.',
      })
      .mockResolvedValueOnce({
        status: 'rejected',
        accepted: false,
        sessionStatus: 'closed',
        message: 'Phiên quét trên máy tính đã đóng.',
      });

    render(
      <IntlProvider locale="vi" messages={handoverMessagesVi}>
        <MemoryRouter initialEntries={['/phieu-ban-giao/quet/token-123']}>
          <Routes>
            <Route path="/" element={<DetailEntryLayout />}>
              <Route
                path="phieu-ban-giao/quet/:token"
                element={<HandoverQrScanPage />}
              />
            </Route>
          </Routes>
        </MemoryRouter>
      </IntlProvider>,
    );

    expect(await screen.findByText('BG-NHAP')).toBeInTheDocument();
    const input = screen.getByLabelText(
      'Hoặc nhập mã thiết bị / dán liên kết QR',
    );
    fireEvent.change(input, {
      target: { value: `https://eps.test/vat-tu/${materialId}?open=scan` },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra' }));

    await waitFor(() => {
      expect(mocks.submitEvent).toHaveBeenCalledWith({
        token: 'token-123',
        materialId,
      });
    });
    expect(
      await waitFor(() =>
        within(screen.getByRole('status')).getByText(
          'Đã gửi vật tư VT-001 sang máy tính.',
        ),
      ),
    ).toBeInTheDocument();

    // Duplicate scan displays duplicate warning while keeping session active.
    fireEvent.change(input, {
      target: { value: `https://eps.test/vat-tu/${materialId}?open=scan` },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra' }));
    await waitFor(() => {
      expect(
        within(screen.getByRole('status')).getByText(
          'Vật tư VT-001 đã có trong phiếu.',
        ),
      ).toBeInTheDocument();
    });

    // Next scan gets closed session status from server and displays closed state.
    fireEvent.change(input, { target: { value: 'VT-002' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kiểm tra' }));

    expect(
      await screen.findByText(
        'Phiên quét trên máy tính đã đóng hoặc hết hạn. Hãy mở lại mã ghép cặp mới trên máy tính.',
      ),
    ).toBeInTheDocument();
  });
});
