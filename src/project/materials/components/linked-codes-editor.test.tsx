import { vi as messagesVi } from '@/i18n/messages/vi';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useForm } from 'react-hook-form';
import { IntlProvider } from 'react-intl';
import { describe, expect, it } from 'vitest';
import { Form, FormField } from '@/components/ui/form';
import type { LinkedCode } from '../model/linked-code';
import { LinkedCodesEditor } from './linked-codes-editor';

function TestHarness() {
  const form = useForm({ defaultValues: { linkedCodes: [] as LinkedCode[] } });

  return (
    <IntlProvider locale="vi" messages={messagesVi}>
      <Form {...form}>
        <FormField
          control={form.control}
          name="linkedCodes"
          render={({ field }) => (
            <LinkedCodesEditor
              label="Mã liên kết"
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      </Form>
    </IntlProvider>
  );
}

describe('LinkedCodesEditor', () => {
  it('shows placeholders for both inputs when adding a linked code', async () => {
    const user = userEvent.setup();
    render(<TestHarness />);

    await user.click(screen.getByRole('button', { name: 'Thêm mã liên kết' }));

    expect(
      screen.getByPlaceholderText('Nhãn mã (VD: Mã ERP)'),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText('Giá trị mã (VD: ERP-001)'),
    ).toBeInTheDocument();
  });
});
