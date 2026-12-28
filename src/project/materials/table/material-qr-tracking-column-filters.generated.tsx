/**
 * Scaffolded by column-filter-builder from `src/project/materials/table/material-qr-tracking-column-filters.fixture.ts`. Run `npm run gen:column-filter` — do NOT hand-write this file.
 * You own this file now — wire the generated filters into the table and keep domain mapping outside the builder.
 */
import { cn } from '@/lib/utils';
import {
  DateRangeFilter,
  NumberRangeFilter,
  type DateRangeValue,
  type NumberRangeValue,
} from '@/components/ui/filters/range-filter';
import { SearchInput } from '@/components/ui/inputs/search-input';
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

export interface ScanCountColumnFilterProps {
  value: NumberRangeValue;
  onChange: (value: NumberRangeValue) => void;
  disabled?: boolean;
  className?: string;
}

export interface LastPrintedAtColumnFilterProps {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  disabled?: boolean;
  className?: string;
}

export function MaterialQrTrackingAvailabilityColumnFilter({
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

export function MaterialQrTrackingQrCodeColumnFilter({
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

export function MaterialQrTrackingIdentityColumnFilter({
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

export function MaterialQrTrackingScanCountColumnFilter({
  value,
  onChange,
  disabled = false,
  className,
}: ScanCountColumnFilterProps) {
  return (
    <div className={className}>
      <NumberRangeFilter
        value={value}
        onChange={onChange}
        label={'Lượt quét'}
        placeholder={''}
        disabled={disabled}
      />
    </div>
  );
}

export function MaterialQrTrackingLastPrintedAtColumnFilter({
  value,
  onChange,
  disabled = false,
  className,
}: LastPrintedAtColumnFilterProps) {
  return (
    <div className={className}>
      <DateRangeFilter
        value={value}
        onChange={onChange}
        label={'Ngày in'}
        placeholder={''}
        disabled={disabled}
      />
    </div>
  );
}
