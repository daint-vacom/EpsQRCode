import { fireEvent, render, screen, within } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { IntlProvider } from 'react-intl';
import { describe, expect, it, vi } from 'vitest';
import { handoverMessagesVi } from '../messages';
import type { HandoverItem } from '../model/handover';
import type { HandoverFormValues } from '../model/handover-form-schema';
import { HandoverItemsEditorTable } from './handover-items-editor-table.generated';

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
