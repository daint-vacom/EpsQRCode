import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { describe, expect, it } from 'vitest';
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
}: {
  items: HandoverItem[];
  editable?: boolean;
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
});
