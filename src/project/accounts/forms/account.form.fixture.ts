import type { FormSpec } from '@/builders/form';

const spec: FormSpec = {
  entity: 'Account',
  schemaImport: '../model/account',
  schemaName: 'accountFormSchema',
  valuesType: 'AccountFormValues',
  title: 'Tài khoản QRCode',
  titleMessageId: 'accounts.dialog.title',
  specPath: 'src/project/accounts/forms/account.form.fixture.ts',
  fields: [
    {
      kind: 'select',
      name: 'status',
      label: 'Trạng thái QRCode',
      labelMessageId: 'accounts.fields.status',
      options: [
        {
          value: 'active',
          label: 'Đang hoạt động',
          messageId: 'accounts.status.active',
        },
        {
          value: 'suspended',
          label: 'Tạm khóa',
          messageId: 'accounts.status.suspended',
        },
        {
          value: 'deactivated',
          label: 'Ngừng sử dụng',
          messageId: 'accounts.status.deactivated',
        },
      ],
      layout: 'horizontal',
      labelWidth: 'md',
    },
    {
      kind: 'multiselect',
      name: 'roleIds',
      label: 'Vai trò',
      labelMessageId: 'accounts.fields.roles',
      optionsFrom: 'prop',
      layout: 'horizontal',
      labelWidth: 'md',
    },
    {
      kind: 'multiselect',
      name: 'warehouseIds',
      label: 'Kho phụ trách',
      labelMessageId: 'accounts.fields.warehouses',
      optionsFrom: 'prop',
      layout: 'horizontal',
      labelWidth: 'md',
    },
  ],
};

export default spec;
