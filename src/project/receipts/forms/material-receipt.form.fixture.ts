import type { FormSpec } from '@/builders/form';

const spec: FormSpec = {
  entity: 'MaterialReceipt',
  componentName: 'MaterialReceiptHeaderFormDialog',
  schemaImport: '../model/material-receipt',
  schemaName: 'materialReceiptFormSchema',
  valuesType: 'MaterialReceiptFormValues',
  title: 'Phiếu nhập thiết bị',
  titleMessageId: 'receipts.dialogs.formTitle',
  specPath: 'src/project/receipts/forms/material-receipt.form.fixture.ts',
  fields: [
    {
      kind: 'select',
      name: 'warehouseId',
      label: 'Kho nhận',
      labelMessageId: 'receipts.fields.warehouse',
      required: true,
      layout: 'horizontal',
      labelWidth: 'md',
      optionsFrom: 'prop',
    },
    {
      kind: 'date',
      name: 'receivedOn',
      label: 'Ngày nhập',
      labelMessageId: 'receipts.fields.receivedOn',
      layout: 'horizontal',
      labelWidth: 'md',
      required: true,
      format: 'iso',
    },
    {
      kind: 'textarea',
      name: 'note',
      label: 'Ghi chú',
      labelMessageId: 'receipts.fields.note',
      layout: 'horizontal',
      labelWidth: 'md',
      alignment: 'start',
      rows: 3,
    },
    {
      kind: 'select',
      name: 'requestRegistrationScope',
      label: 'Đối tượng được đăng ký nhận',
      labelMessageId: 'receipts.fields.requestRegistrationScope',
      required: true,
      layout: 'horizontal',
      labelWidth: 'md',
      optionsFrom: 'prop',
    },
  ],
};

export default spec;
