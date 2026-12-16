import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { describe, expect, it, vi } from 'vitest';
import { handoverMessagesVi } from '../messages';
import type { HandoverItem } from '../model/handover';
import { HandoverRecipientReview } from './handover-recipient-review';
import type { HandoverRecipientResult } from './handover-recipient-review';

function handoverItem(
  code: string,
  overrides: Partial<HandoverItem> = {},
): HandoverItem {
  return {
    id: code,
    materialId: code,
    senderGroupId: 'group-1',
    receiverGroupId: 'group-1',
    modelId: 'model-1',
    onwardRecipientPartyId: null,
    materialCode: code,
    materialName: 'Máy khoan',
    modelCode: 'MD-01',
    modelName: 'Mẫu máy khoan',
    serialNumber: null,
    senderCondition: 'good',
    senderNote: 'Ghi chú bên giao',
    condition: 'good',
    note: 'Ghi chú bên giao',
    receiverOutcome: 'pending',
    ...overrides,
  };
}

function Review({
  items,
  editable,
  verifiedMaterialIds,
  onScanQr,
  onScanWithPhone,
}: {
  items: HandoverItem[];
  editable?: boolean;
  verifiedMaterialIds?: ReadonlySet<string>;
  onScanQr?: () => void;
  onScanWithPhone?: () => void;
}) {
  const [results, setResults] = useState(
    new Map<string, HandoverRecipientResult>(),
  );
  return (
    <IntlProvider locale="vi" messages={handoverMessagesVi}>
      <HandoverRecipientReview
        items={items}
        results={results}
        editable={editable ?? false}
        warehouse
        type="transfer"
        originalRecipientPartyId="recipient-1"
        originalRecipientLabel="Bên nhận gốc"
        verifiedMaterialIds={verifiedMaterialIds}
        onScanQr={onScanQr}
        onScanWithPhone={onScanWithPhone}
        onChange={(result) =>
          setResults((current) =>
            new Map(current).set(result.materialId, result),
          )
        }
      />
    </IntlProvider>
  );
}

describe('HandoverRecipientReview', () => {
  it('shows grouped materials, sender notes, and current recipient results', () => {
    render(
      <Review
        items={[
          handoverItem('MAT-01'),
          handoverItem('MAT-02', {
            condition: 'damaged',
            note: 'Tay cầm nứt',
            receiverOutcome: 'received',
          }),
          handoverItem('MAT-03', { receiverOutcome: 'not_received' }),
        ]}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Mẫu máy khoan/ }));
    expect(screen.getByText('MAT-02')).toBeInTheDocument();
    expect(screen.getAllByText('Ghi chú bên giao').length).toBeGreaterThan(0);
    expect(screen.getByText('Tay cầm nứt')).toBeInTheDocument();
    expect(screen.getAllByText('Có hiệu chỉnh').length).toBeGreaterThan(0);
    expect(screen.getByText('Không nhận')).toBeInTheDocument();
  });

  it('keeps the sender note visible while editing recipient notes', () => {
    render(
      <Review
        items={[handoverItem('MAT-01'), handoverItem('MAT-02')]}
        editable
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Mẫu máy khoan/ }));

    const note = screen.getByRole('textbox', { name: 'Ghi chú MAT-02' });
    fireEvent.focus(note);
    fireEvent.change(note, { target: { value: 'Bổ sung của bên nhận' } });
    fireEvent.blur(note);

    expect(note).toHaveValue('Bổ sung của bên nhận');
    expect(screen.getAllByText('Ghi chú bên giao').length).toBeGreaterThan(0);
  });

  it('displays QR verification progress and verified badges without blocking manual edits', () => {
    const onScanQr = vi.fn();
    const onScanWithPhone = vi.fn();
    render(
      <Review
        items={[handoverItem('MAT-01'), handoverItem('MAT-02')]}
        editable
        verifiedMaterialIds={new Set(['MAT-01'])}
        onScanQr={onScanQr}
        onScanWithPhone={onScanWithPhone}
      />,
    );

    expect(screen.getByText('Đã đối chiếu QR: 1/2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quét QR đối chiếu' }));
    expect(onScanQr).toHaveBeenCalledTimes(1);
    fireEvent.click(
      screen.getByRole('button', { name: 'Quét bằng điện thoại' }),
    );
    expect(onScanWithPhone).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Mẫu máy khoan/ }));
    expect(screen.getAllByText('Đã quét QR')).toHaveLength(1);
  });
});
