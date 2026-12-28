/**
 * Scaffolded by column-filter-builder from `src/project/receipts/table/material-receipt-column-filters.fixture.ts`. Run `npm run gen:column-filter` — do NOT hand-write this file.
 * You own this file now — wire the generated filters into the table and keep domain mapping outside the builder.
 */
import { cn } from '@/lib/utils';
import {
  DateRangeFilter,
  type DateRangeValue,
} from '@/components/ui/filters/range-filter';
import { SearchInput } from '@/components/ui/inputs/search-input';
import {
  MultiSelect,
  type MultiSelectOption,
} from '@/components/ui/multi-select';

export interface ReceiptColumnFilterProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

export interface WarehouseColumnFilterProps {
  value: string[];
  onChange: (value: string[]) => void;
  options: MultiSelectOption[];
  disabled?: boolean;
  className?: string;
}

export interface ReceivedOnColumnFilterProps {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  disabled?: boolean;
  className?: string;
}

export interface CreatedAtColumnFilterProps {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  disabled?: boolean;
  className?: string;
}

export interface StatusColumnFilterProps {
  value: string[];
  onChange: (value: string[]) => void;
  options: MultiSelectOption[];
  disabled?: boolean;
  className?: string;
}

export function MaterialReceiptReceiptColumnFilter({
  value,
  onChange,
  disabled = false,
  className,
}: ReceiptColumnFilterProps) {
  return (
    <SearchInput
      value={value}
      onSearch={onChange}
      debounceMs={300}
      placeholder={''}
      aria-label={'Tìm theo mã phiếu nhập'}
      variant="sm"
      className={cn('min-w-0 w-full shrink-0 bg-background', className)}
      disabled={disabled}
    />
  );
}

export function MaterialReceiptWarehouseColumnFilter({
  value,
  onChange,
  options,
  disabled = false,
  className,
}: WarehouseColumnFilterProps) {
  return (
    <MultiSelect
      value={value}
      onChange={onChange}
      options={options}
      placeholder={''}
      searchPlaceholder={'Tìm kho nhập...'}
      maxChips={0}
      disabled={disabled}
      className={cn(
        'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
        className,
      )}
    />
  );
}

export function MaterialReceiptReceivedOnColumnFilter({
  value,
  onChange,
  disabled = false,
  className,
}: ReceivedOnColumnFilterProps) {
  return (
    <div className={className}>
      <DateRangeFilter
        value={value}
        onChange={onChange}
        label={'Ngày nhập'}
        placeholder={''}
        disabled={disabled}
      />
    </div>
  );
}

export function MaterialReceiptCreatedAtColumnFilter({
  value,
  onChange,
  disabled = false,
  className,
}: CreatedAtColumnFilterProps) {
  return (
    <div className={className}>
      <DateRangeFilter
        value={value}
        onChange={onChange}
        label={'Ngày tạo'}
        placeholder={''}
        disabled={disabled}
      />
    </div>
  );
}

export function MaterialReceiptStatusColumnFilter({
  value,
  onChange,
  options,
  disabled = false,
  className,
}: StatusColumnFilterProps) {
  return (
    <MultiSelect
      value={value}
      onChange={onChange}
      options={options}
      placeholder={''}
      searchPlaceholder={'Tìm trạng thái...'}
      maxChips={0}
      disabled={disabled}
      className={cn(
        'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
        className,
      )}
    />
  );
}
