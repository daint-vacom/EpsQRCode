/**
 * Scaffolded by form-builder from `src/project/materials/forms/material.form.fixture.ts`. Run `npm run gen:form` — do NOT hand-write this file.
 * You own this file now — keep create and edit dialog state separate in the parent. Create forms
 * keep their draft when closed; edit forms reset after the selected entity is assigned on the next
 * open. Never clear the selected entity or reset the form while an edit dialog is closing. To change
 * fields, widths or layout, edit the spec and re-gen to a scratch path, then reconcile your edits.
 * Do not hand-edit this banner or the generated options consts — that's how review detects a
 * bypassed builder.
 */
import { useState, type KeyboardEvent } from 'react';
import { CodeInputField } from '@/project/code-generation/components/code-input-field';
import { useMaterialGroupsQuery } from '@/project/material-groups/hooks/use-material-groups';
import { getMaterialGroupPath } from '@/project/material-groups/model/material-group-tree';
import type { MaterialModel } from '@/project/material-models/model/material-model';
import { MaterialModelSelectionDialog } from '@/project/receipts/components/material-model-selection-dialog';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import type { UseFormProps, UseFormReturn } from 'react-hook-form';
import { useIntl } from 'react-intl';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { DatePickerInput } from '@/components/ui/inputs/date-picker-input';
import { NumericInput } from '@/components/ui/inputs/numeric-input';
import { OptionSelect } from '@/components/ui/option-select';
import type { SelectOption } from '@/components/ui/option-select';
import { ShortcutTooltip } from '@/components/ui/shortcut-tooltip';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { MaterialIdentity } from '@/components/material-identity';
import { LinkedCodesEditor } from '../components/linked-codes-editor';
import {
  getMaterialAssetTypeMessageId,
  getMaterialCodeLabelMessageId,
  MATERIAL_ASSET_TYPES,
  normalizeMaterialAssetType,
} from '../model/material-asset-type';
import {
  materialFormSchema,
  type MaterialFormSchemaValues,
} from './material-form.schema';

const conditionOptions = [
  { value: 'good', label: 'Còn tốt' },
  { value: 'damaged', label: 'Hỏng hóc' },
];

export const materialDefaultValues: MaterialFormSchemaValues = {
  code: '',
  codeMode: 'auto',
  assetType: null,
  modelId: '',
  useModelImages: true,
  serialNumber: '',
  linkedCodes: [],
  placedIntoServiceDate: '',
  manufacturedDate: '',
  expiryDate: '',
  capitalSourceId: '',
  unitPriceOverride: null,
  isActive: true,
  nameOverride: '',
  descriptionOverride: '',
  unit: '',
  ownerPartyId: '',
  ownerSnapshot: {
    kind: 'eps',
    code: '',
    name: '',
    representativeName: '',
    phone: '',
    email: '',
  },
  condition: 'good',
  note: '',
  specificationOverrides: {},
  specificationOverrideLabels: {},
  customSpecifications: [],
};

// TODO(scaffold): replace with the real entity type used for edit-mode mapping.
type MaterialFormSource = unknown;

export function useMaterialForm(
  options?: Omit<UseFormProps<MaterialFormSchemaValues>, 'resolver'>,
) {
  return useForm<MaterialFormSchemaValues>({
    resolver: zodResolver(materialFormSchema),
    defaultValues: materialDefaultValues,
    ...options,
  });
}

export function mapMaterialToFormValues(
  entity: MaterialFormSource,
): MaterialFormSchemaValues {
  // TODO(scaffold): map entity → form values for edit mode.
  void entity;
  return materialDefaultValues;
}

interface MaterialFormProps {
  form: UseFormReturn<MaterialFormSchemaValues>;
  onSubmit: (values: MaterialFormSchemaValues) => void;
  id?: string;
  renderFormElement?: boolean;
  mode: 'create' | 'edit';
  readOnly?: boolean;
  hideCode?: boolean;
  models: MaterialModel[];
  capitalSourceIdOptions: SelectOption[];
}

export function MaterialForm({
  form,
  onSubmit,
  id = 'material-form',
  renderFormElement = true,
  mode,
  readOnly = false,
  hideCode = false,
  models,
  capitalSourceIdOptions,
}: MaterialFormProps) {
  const intl = useIntl();
  const [isModelSelectionOpen, setIsModelSelectionOpen] = useState(false);
  const codeMode = form.watch('codeMode');
  const assetType = normalizeMaterialAssetType(form.watch('assetType'));
  const assetTypeOptions: SelectOption[] = MATERIAL_ASSET_TYPES.map((type) => ({
    value: type,
    label: intl.formatMessage({ id: getMaterialAssetTypeMessageId(type) }),
  }));
  const selectedModel = models.find(
    (model) => model.id === form.watch('modelId'),
  );
  const materialGroupsQuery = useMaterialGroupsQuery(
    Boolean(selectedModel?.groupId),
  );
  const selectedModelGroupName =
    selectedModel?.groupId && materialGroupsQuery.data
      ? getMaterialGroupPath(materialGroupsQuery.data, selectedModel.groupId) ||
        null
      : null;
  const materialCodePrefix = selectedModel?.code.replace(
    /^(MauTB|MVT)-/i,
    'TB-',
  );
  const fields = (
    <div className="grid grid-cols-1 gap-x-4 gap-y-5 md:grid-cols-12">
      <FormField
        control={form.control}
        name="modelId"
        render={({ field }) => (
          <FormItem
            className="md:col-span-12"
            layout="horizontal"
            labelWidth="md"
          >
            <FormLabel>
              {intl.formatMessage({
                id: 'project.materials.fields.model',
              })}
              <span className="text-destructive"> *</span>
            </FormLabel>
            <FormControl>
              {readOnly || mode === 'edit' ? (
                selectedModel ? (
                  <MaterialIdentity
                    name={selectedModel.name}
                    code={selectedModel.code}
                    secondaryCode={selectedModelGroupName}
                    imageUrl={selectedModel.imageUrl}
                  />
                ) : (
                  <Input variant="md" value="" readOnly />
                )
              ) : (
                <div className="flex min-w-0 items-center justify-between gap-2">
                  {selectedModel ? (
                    <div className="min-w-0 flex-1">
                      <MaterialIdentity
                        name={selectedModel.name}
                        code={selectedModel.code}
                        secondaryCode={selectedModelGroupName}
                        imageUrl={selectedModel.imageUrl}
                      />
                    </div>
                  ) : null}
                  <Button
                    type="button"
                    variant="primary"
                    appearance="ghost"
                    size="md"
                    className="shrink-0"
                    onClick={() => setIsModelSelectionOpen(true)}
                  >
                    {intl.formatMessage({
                      id: 'project.materials.actions.chooseModel',
                    })}
                  </Button>
                  <MaterialModelSelectionDialog
                    open={isModelSelectionOpen}
                    onOpenChange={setIsModelSelectionOpen}
                    selectionMode="single"
                    selectedModelIds={field.value ? [field.value] : []}
                    onConfirm={(selectedModels) => {
                      const nextModel = selectedModels[0];
                      if (nextModel) {
                        field.onChange(nextModel.id);
                      }
                    }}
                  />
                </div>
              )}
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {!hideCode ? (
        <FormField
          control={form.control}
          name="code"
          render={({ field }) => (
            <FormItem
              className="md:col-span-12"
              layout="horizontal"
              labelWidth="md"
            >
              <FormLabel>
                {intl.formatMessage({
                  id: getMaterialCodeLabelMessageId(assetType),
                })}
                {codeMode === 'manual' && (
                  <span className="text-destructive"> *</span>
                )}
              </FormLabel>
              <FormControl>
                {readOnly ? (
                  <Input variant="md" {...field} readOnly />
                ) : (
                  <CodeInputField
                    variant="md"
                    {...field}
                    mode={mode}
                    codeMode={codeMode}
                    pattern={
                      selectedModel ? `${materialCodePrefix}-001` : 'TB-MAU-001'
                    }
                    resetKey={selectedModel?.id}
                    showCodeModeSelector={mode === 'create'}
                    onCodeModeChange={(nextCodeMode) => {
                      form.setValue('codeMode', nextCodeMode, {
                        shouldDirty: true,
                      });
                      form.setValue('code', '');
                      form.clearErrors('code');
                    }}
                  />
                )}
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      ) : null}

      <FormField
        control={form.control}
        name="assetType"
        render={({ field }) => {
          const currentAssetType = normalizeMaterialAssetType(field.value);
          return (
            <FormItem
              className="md:col-span-12"
              layout="horizontal"
              labelWidth="md"
            >
              <FormLabel>
                {intl.formatMessage({
                  id: 'project.materials.fields.assetType',
                })}
                <span className="text-destructive"> *</span>
              </FormLabel>
              <FormControl>
                {readOnly ? (
                  <Input
                    variant="md"
                    value={intl.formatMessage({
                      id: getMaterialAssetTypeMessageId(currentAssetType),
                    })}
                    readOnly
                  />
                ) : (
                  <OptionSelect
                    variant="md"
                    value={currentAssetType ?? ''}
                    options={assetTypeOptions}
                    placeholder={intl.formatMessage({
                      id: 'project.materials.assetType.placeholder',
                    })}
                    searchable={false}
                    canDeselect={false}
                    onChange={(value) =>
                      field.onChange(normalizeMaterialAssetType(value))
                    }
                  />
                )}
              </FormControl>
              <FormMessage />
            </FormItem>
          );
        }}
      />

      <FormField
        control={form.control}
        name="useModelImages"
        render={({ field }) => (
          <FormItem
            className="md:col-span-12 flex-row items-center gap-2.5"
            layout="horizontal"
            labelWidth="md"
          >
            <FormControl>
              {readOnly ? (
                <Input
                  variant="md"
                  value={intl.formatMessage({
                    id: field.value
                      ? 'project.materials.form.publicDisplay.enabled'
                      : 'project.materials.form.publicDisplay.disabled',
                  })}
                  readOnly
                />
              ) : (
                <Switch
                  checked={field.value}
                  onCheckedChange={field.onChange}
                />
              )}
            </FormControl>
            <FormLabel className="font-normal text-foreground">
              {intl.formatMessage({
                id: 'project.materials.fields.useModelImages',
              })}
            </FormLabel>
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="serialNumber"
        render={({ field }) => (
          <FormItem
            className="md:col-span-12"
            layout="horizontal"
            labelWidth="md"
          >
            <FormLabel>
              {intl.formatMessage({
                id: 'project.materials.fields.serialNumber',
              })}
            </FormLabel>
            <FormControl>
              <Input variant="md" {...field} readOnly={readOnly} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="linkedCodes"
        render={({ field }) => (
          <div className="md:col-span-12">
            <LinkedCodesEditor
              label={intl.formatMessage({
                id: 'project.materials.fields.linkedCodes',
              })}
              value={field.value}
              onChange={field.onChange}
              readOnly={readOnly}
            />
          </div>
        )}
      />

      <FormField
        control={form.control}
        name="nameOverride"
        render={({ field }) => (
          <FormItem
            className="md:col-span-12"
            layout="horizontal"
            labelWidth="md"
          >
            <FormLabel>
              {intl.formatMessage({ id: 'project.materials.fields.name' })}
            </FormLabel>
            <FormControl>
              <Input variant="md" {...field} readOnly={readOnly} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="descriptionOverride"
        render={({ field }) => (
          <FormItem
            className="md:col-span-12"
            layout="horizontal"
            labelWidth="md"
            alignment="start"
          >
            <FormLabel>
              {intl.formatMessage({
                id: 'project.materials.fields.description',
              })}
            </FormLabel>
            <FormControl>
              <Textarea rows={3} {...field} readOnly={readOnly} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="unit"
        render={({ field }) => (
          <FormItem
            className="md:col-span-12"
            layout="horizontal"
            labelWidth="md"
          >
            <FormLabel>
              {intl.formatMessage({ id: 'project.materials.fields.unit' })}
            </FormLabel>
            <FormControl>
              <Input variant="md" {...field} readOnly={readOnly} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="placedIntoServiceDate"
        render={({ field }) => (
          <FormItem
            className="md:col-span-12"
            layout="horizontal"
            labelWidth="md"
          >
            <FormLabel>
              {intl.formatMessage({
                id: 'project.materials.fields.placedIntoServiceDate',
              })}
            </FormLabel>
            <FormControl>
              <DatePickerInput
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                calendarLabel="Chọn ngày đưa vào sử dụng"
                valueMode="iso-date"
                variant="md"
                readOnly={readOnly}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="manufacturedDate"
        render={({ field }) => (
          <FormItem
            className="md:col-span-12"
            layout="horizontal"
            labelWidth="md"
          >
            <FormLabel>
              {intl.formatMessage({
                id: 'project.materials.fields.manufacturedDate',
              })}
            </FormLabel>
            <FormControl>
              <DatePickerInput
                value={field.value ?? ''}
                onChange={field.onChange}
                onBlur={field.onBlur}
                calendarLabel="Chọn ngày sản xuất"
                valueMode="iso-date"
                variant="md"
                readOnly={readOnly}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="expiryDate"
        render={({ field }) => (
          <FormItem
            className="md:col-span-12"
            layout="horizontal"
            labelWidth="md"
          >
            <FormLabel>
              {intl.formatMessage({
                id: 'project.materials.fields.expiryDate',
              })}
            </FormLabel>
            <FormControl>
              <DatePickerInput
                value={field.value ?? ''}
                onChange={field.onChange}
                onBlur={field.onBlur}
                calendarLabel="Chọn hạn sử dụng"
                valueMode="iso-date"
                variant="md"
                readOnly={readOnly}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="capitalSourceId"
        render={({ field }) => (
          <FormItem
            className="md:col-span-12"
            layout="horizontal"
            labelWidth="md"
          >
            <FormLabel>
              {intl.formatMessage({
                id: 'project.materials.fields.capitalSource',
              })}
            </FormLabel>
            <FormControl>
              {readOnly ? (
                <Input
                  variant="md"
                  value={
                    capitalSourceIdOptions.find(
                      (option) => option.value === field.value,
                    )?.label ?? ''
                  }
                  readOnly
                />
              ) : (
                <OptionSelect
                  value={field.value}
                  onChange={field.onChange}
                  options={capitalSourceIdOptions}
                  searchable
                />
              )}
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="unitPriceOverride"
        render={({ field }) => (
          <FormItem
            className="md:col-span-12"
            layout="horizontal"
            labelWidth="md"
          >
            <FormLabel>
              {intl.formatMessage({
                id: 'project.materials.fields.unitPriceOverride',
              })}
            </FormLabel>
            <FormControl>
              <NumericInput
                prefix="₫ "
                className="text-left"
                value={field.value}
                variant="md"
                onBlur={field.onBlur}
                onValueChange={field.onChange}
                readOnly={readOnly}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {mode === 'create' && (
        <FormField
          control={form.control}
          name="condition"
          render={({ field }) => (
            <FormItem
              className="md:col-span-12"
              layout="horizontal"
              labelWidth="md"
            >
              <FormLabel>
                {intl.formatMessage({
                  id: 'project.materials.fields.condition',
                })}
                <span className="text-destructive"> *</span>
              </FormLabel>
              <FormControl>
                <OptionSelect
                  value={field.value}
                  onChange={field.onChange}
                  options={conditionOptions}
                  searchable={false}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      <FormField
        control={form.control}
        name="note"
        render={({ field }) => (
          <FormItem
            className="md:col-span-12"
            layout="horizontal"
            labelWidth="md"
            alignment="start"
          >
            <FormLabel>
              {intl.formatMessage({ id: 'project.materials.fields.note' })}
            </FormLabel>
            <FormControl>
              <Textarea rows={2} {...field} readOnly={readOnly} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );

  return (
    <Form {...form}>
      {renderFormElement ? (
        <form id={id} onSubmit={form.handleSubmit(onSubmit)}>
          {fields}
        </form>
      ) : (
        fields
      )}
    </Form>
  );
}

interface MaterialFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  form: UseFormReturn<MaterialFormSchemaValues>;
  onSubmit: (values: MaterialFormSchemaValues) => void;
  isSaving?: boolean;
  title?: string;
  models: MaterialModel[];
  capitalSourceIdOptions: SelectOption[];
}

export function MaterialFormDialog({
  open,
  onOpenChange,
  mode,
  form,
  onSubmit,
  isSaving = false,
  title,
  models,
  capitalSourceIdOptions,
}: MaterialFormDialogProps) {
  const intl = useIntl();
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const handleDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (isSaving || !(event.ctrlKey || event.metaKey)) return;

    const key = event.key.toLowerCase();
    if (key !== 's' && key !== 'enter') return;

    event.preventDefault();
    void form.handleSubmit(onSubmit)();
  };
  const requestClose = (nextOpen: boolean) => {
    if (nextOpen) {
      onOpenChange(true);
      return;
    }

    if (mode === 'edit') {
      setConfirmCloseOpen(true);
      return;
    }

    onOpenChange(false);
  };

  const confirmClose = () => {
    setConfirmCloseOpen(false);
    onOpenChange(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={requestClose}>
        <DialogContent
          className="flex max-w-2xl flex-col gap-0 overflow-hidden p-0"
          onKeyDown={handleDialogKeyDown}
        >
          <DialogHeader className="shrink-0 space-y-1.5 px-6 py-5 text-start">
            <DialogTitle>
              {title ??
                intl.formatMessage({ id: 'project.materials.page.title' })}
            </DialogTitle>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            <MaterialForm
              form={form}
              onSubmit={onSubmit}
              id="material-form"
              mode={mode}
              models={models}
              capitalSourceIdOptions={capitalSourceIdOptions}
            />
          </div>

          <DialogFooter className="shrink-0 px-6 py-4">
            <ShortcutTooltip
              label={intl.formatMessage({ id: 'common.actions.cancel' })}
              shortcut="Esc"
            >
              <Button
                type="button"
                variant="outline"
                onClick={() => requestClose(false)}
                disabled={isSaving}
              >
                {intl.formatMessage({ id: 'common.actions.cancel' })}
              </Button>
            </ShortcutTooltip>
            <ShortcutTooltip
              label={intl.formatMessage({ id: 'common.actions.save' })}
              shortcut="Ctrl/Cmd + S"
            >
              <Button
                type="submit"
                variant="primary"
                form="material-form"
                loading={isSaving}
                loadingText={intl.formatMessage({ id: 'common.state.saving' })}
              >
                {intl.formatMessage({ id: 'common.actions.save' })}
              </Button>
            </ShortcutTooltip>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirmCloseOpen}
        onOpenChange={setConfirmCloseOpen}
        title={intl.formatMessage({
          id: 'common.dialogs.closeWithUnsavedTitle',
        })}
        description={intl.formatMessage({
          id: 'common.dialogs.closeWithUnsavedDescription',
        })}
        confirmLabel={intl.formatMessage({ id: 'common.actions.close' })}
        confirmVariant="destructive"
        onConfirm={confirmClose}
      />
    </>
  );
}
