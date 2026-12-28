/**
 * Scaffolded by column-filter-builder from `src/project/material-safety-inspections/table/safety-inspection-column-filters.fixture.ts`. Run `npm run gen:column-filter` — do NOT hand-write this file.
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

export interface CodeColumnFilterProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

export interface InspectedAtColumnFilterProps {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  disabled?: boolean;
  className?: string;
}

export interface MaterialColumnFilterProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

export interface InspectionTypeColumnFilterProps {
  value: string[];
  onChange: (value: string[]) => void;
  options: MultiSelectOption[];
  disabled?: boolean;
  className?: string;
}

export interface InspectorNameColumnFilterProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

export interface ResultColumnFilterProps {
  value: string[];
  onChange: (value: string[]) => void;
  options: MultiSelectOption[];
  disabled?: boolean;
  className?: string;
}

export function SafetyInspectionCodeColumnFilter({
  value,
  onChange,
  disabled = false,
  className,
}: CodeColumnFilterProps) {
  return (
    <SearchInput
      value={value}
      onSearch={onChange}
      debounceMs={300}
      placeholder={''}
      aria-label={'Tìm theo mã phiếu kiểm định'}
      variant="sm"
      className={cn('min-w-0 w-full shrink-0 bg-background', className)}
      disabled={disabled}
    />
  );
}

export function SafetyInspectionInspectedAtColumnFilter({
  value,
  onChange,
  disabled = false,
  className,
}: InspectedAtColumnFilterProps) {
  return (
    <div className={className}>
      <DateRangeFilter
        value={value}
        onChange={onChange}
        label={'Ngày kiểm định'}
        placeholder={''}
        disabled={disabled}
      />
    </div>
  );
}

export function SafetyInspectionMaterialColumnFilter({
  value,
  onChange,
  disabled = false,
  className,
}: MaterialColumnFilterProps) {
  return (
    <SearchInput
      value={value}
      onSearch={onChange}
      debounceMs={300}
      placeholder={''}
      aria-label={'Tìm theo mã hoặc tên thiết bị'}
      variant="sm"
      className={cn('min-w-0 w-full shrink-0 bg-background', className)}
      disabled={disabled}
    />
  );
}

export function SafetyInspectionInspectionTypeColumnFilter({
  value,
  onChange,
  options,
  disabled = false,
  className,
}: InspectionTypeColumnFilterProps) {
  return (
    <MultiSelect
      value={value}
      onChange={onChange}
      options={options}
      placeholder={''}
      searchPlaceholder={'Tìm loại kiểm định...'}
      maxChips={0}
      disabled={disabled}
      className={cn(
        'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
        className,
      )}
    />
  );
}

export function SafetyInspectionInspectorNameColumnFilter({
  value,
  onChange,
  disabled = false,
  className,
}: InspectorNameColumnFilterProps) {
  return (
    <SearchInput
      value={value}
      onSearch={onChange}
      debounceMs={300}
      placeholder={''}
      aria-label={'Tìm theo người kiểm định'}
      variant="sm"
      className={cn('min-w-0 w-full shrink-0 bg-background', className)}
      disabled={disabled}
    />
  );
}

export function SafetyInspectionResultColumnFilter({
  value,
  onChange,
  options,
  disabled = false,
  className,
}: ResultColumnFilterProps) {
  return (
    <MultiSelect
      value={value}
      onChange={onChange}
      options={options}
      placeholder={''}
      searchPlaceholder={'Tìm kết quả kiểm định...'}
      maxChips={0}
      disabled={disabled}
      className={cn(
        'h-7 min-h-7 min-w-0 rounded-md bg-background px-2.5 text-xs',
        className,
      )}
    />
  );
}
