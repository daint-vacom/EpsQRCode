/**
 * Scaffolded by column-filter-builder from `src/project/materials/table/material-column-filters.fixture.ts`. Run `npm run gen:column-filter` — do NOT hand-write this file.
 * You own this file now — wire the generated filters into the table and keep domain mapping outside the builder.
 */
import { cn } from '@/lib/utils';
import { SearchInput } from '@/components/ui/inputs/search-input';
import {
  MultiSelect,
  type MultiSelectOption,
} from '@/components/ui/multi-select';
import {
  OptionSelect,
  type OptionSelectProps,
  type SelectOption,
} from '@/components/ui/option-select';

export interface AvailabilityColumnFilterProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  loading?: boolean;
  triggerContent?: OptionSelectProps['triggerContent'];
  renderOption?: OptionSelectProps['renderOption'];
  disabled?: boolean;
  className?: string;
}

export interface QrCodeColumnFilterProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  loading?: boolean;
  triggerContent?: OptionSelectProps['triggerContent'];
  renderOption?: OptionSelectProps['renderOption'];
  disabled?: boolean;
  className?: string;
}

export interface IdentityColumnFilterProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

export interface AssetTypeColumnFilterProps {
  value: string[];
  onChange: (value: string[]) => void;
  options: MultiSelectOption[];
  disabled?: boolean;
  className?: string;
}

export interface GroupColumnFilterProps {
  value: string[];
  onChange: (value: string[]) => void;
  options: MultiSelectOption[];
  disabled?: boolean;
  className?: string;
}

export interface CustodyColumnFilterProps {
  value: string[];
  onChange: (value: string[]) => void;
  options: MultiSelectOption[];
  disabled?: boolean;
  className?: string;
}

export interface ConditionColumnFilterProps {
  value: string[];
  onChange: (value: string[]) => void;
  options: MultiSelectOption[];
  disabled?: boolean;
  className?: string;
}

export function MaterialAvailabilityColumnFilter({
  value,
  onChange,
  options,
  loading = false,
  triggerContent,
  renderOption,
  disabled = false,
  className,
}: AvailabilityColumnFilterProps) {
  return (
    <OptionSelect
      value={value}
      onChange={onChange}
      options={options}
      searchable
      placeholder={''}
      searchPlaceholder={'Tìm trạng thái sử dụng...'}
      ariaLabel={'Lọc theo sử dụng'}
      loading={loading}
      disabled={disabled}
      triggerContent={triggerContent}
      renderOption={renderOption}
      className={cn(
        'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
        className,
      )}
    />
  );
}

export function MaterialQrCodeColumnFilter({
  value,
  onChange,
  options,
  loading = false,
  triggerContent,
  renderOption,
  disabled = false,
  className,
}: QrCodeColumnFilterProps) {
  return (
    <OptionSelect
      value={value}
      onChange={onChange}
      options={options}
      searchable
      placeholder={''}
      searchPlaceholder={'Tìm trạng thái quét QR...'}
      ariaLabel={'Lọc theo mã QR'}
      loading={loading}
      disabled={disabled}
      triggerContent={triggerContent}
      renderOption={renderOption}
      className={cn(
        'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
        className,
      )}
    />
  );
}

export function MaterialIdentityColumnFilter({
  value,
  onChange,
  disabled = false,
  className,
}: IdentityColumnFilterProps) {
  return (
    <SearchInput
      value={value}
      onSearch={onChange}
      debounceMs={300}
      placeholder={''}
      aria-label={'Tìm theo mã, tên hoặc số sê-ri'}
      variant="sm"
      className={cn('min-w-0 w-full shrink-0 bg-background', className)}
      disabled={disabled}
    />
  );
}

export function MaterialAssetTypeColumnFilter({
  value,
  onChange,
  options,
  disabled = false,
  className,
}: AssetTypeColumnFilterProps) {
  return (
    <MultiSelect
      value={value}
      onChange={onChange}
      options={options}
      placeholder={''}
      searchPlaceholder={'Tìm loại thiết bị...'}
      maxChips={0}
      disabled={disabled}
      className={cn(
        'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
        className,
      )}
    />
  );
}

export function MaterialGroupColumnFilter({
  value,
  onChange,
  options,
  disabled = false,
  className,
}: GroupColumnFilterProps) {
  return (
    <MultiSelect
      value={value}
      onChange={onChange}
      options={options}
      placeholder={''}
      searchPlaceholder={'Tìm nhóm thiết bị...'}
      maxChips={0}
      disabled={disabled}
      className={cn(
        'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
        className,
      )}
    />
  );
}

export function MaterialCustodyColumnFilter({
  value,
  onChange,
  options,
  disabled = false,
  className,
}: CustodyColumnFilterProps) {
  return (
    <MultiSelect
      value={value}
      onChange={onChange}
      options={options}
      placeholder={''}
      searchPlaceholder={'Tìm đơn vị đang giữ...'}
      maxChips={0}
      disabled={disabled}
      className={cn(
        'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
        className,
      )}
    />
  );
}

export function MaterialConditionColumnFilter({
  value,
  onChange,
  options,
  disabled = false,
  className,
}: ConditionColumnFilterProps) {
  return (
    <MultiSelect
      value={value}
      onChange={onChange}
      options={options}
      placeholder={''}
      searchPlaceholder={'Tìm tình trạng...'}
      maxChips={0}
      disabled={disabled}
      className={cn(
        'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
        className,
      )}
    />
  );
}
