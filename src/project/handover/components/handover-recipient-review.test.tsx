import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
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
  it('shows adjusted and unchanged items with adjustments first', () => {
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

    const [adjusted, notReceived, unchanged] = screen.getAllByRole('listitem');
    expect(within(adjusted).getByText('MAT-02')).toBeInTheDocument();
    expect(within(adjusted).getByText('Ghi chú bên giao')).toBeInTheDocument();
    expect(within(adjusted).getByText('Tay cầm nứt')).toBeInTheDocument();
    expect(within(notReceived).getByText('MAT-03')).toBeInTheDocument();
    expect(within(unchanged).getByText('Không hiệu chỉnh')).toBeInTheDocument();
  });

  it('keeps the sender note and reorders the recipient’s edited row after typing', () => {
    render(
      <Review
        items={[handoverItem('MAT-01'), handoverItem('MAT-02')]}
        editable
      />,
    );

    const note = screen.getByRole('textbox', { name: 'Ghi chú MAT-02' });
    fireEvent.focus(note);
    fireEvent.change(note, { target: { value: 'Bổ sung của bên nhận' } });
    expect(
      within(screen.getAllByRole('listitem')[0]).getByText('MAT-01'),
    ).toBeInTheDocument();
    fireEvent.blur(note);

    const [first] = screen.getAllByRole('listitem');
    expect(within(first).getByText('MAT-02')).toBeInTheDocument();
    expect(within(first).getByText('Ghi chú bên giao')).toBeInTheDocument();
    expect(within(first).getByRole('textbox')).toHaveValue(
      'Bổ sung của bên nhận',
    );
  });
});
