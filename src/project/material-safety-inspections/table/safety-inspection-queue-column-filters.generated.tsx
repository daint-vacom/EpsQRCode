/**
 * Scaffolded by column-filter-builder from `src/project/material-safety-inspections/table/safety-inspection-queue-column-filters.fixture.ts`. Run `npm run gen:column-filter` — do NOT hand-write this file.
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

export interface StatusColumnFilterProps {
  value: string[];
  onChange: (value: string[]) => void;
  options: MultiSelectOption[];
  disabled?: boolean;
  className?: string;
}

export interface IdentityColumnFilterProps {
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

export interface LastInspectionColumnFilterProps {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  disabled?: boolean;
  className?: string;
}

export interface NextDueColumnFilterProps {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  disabled?: boolean;
  className?: string;
}

export function SafetyInspectionQueueStatusColumnFilter({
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

export function SafetyInspectionQueueIdentityColumnFilter({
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
      aria-label={'Tìm theo mã hoặc tên thiết bị'}
      variant="sm"
      className={cn('min-w-0 w-full shrink-0 bg-background', className)}
      disabled={disabled}
    />
  );
}

export function SafetyInspectionQueueInspectionTypeColumnFilter({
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

export function SafetyInspectionQueueLastInspectionColumnFilter({
  value,
  onChange,
  disabled = false,
  className,
}: LastInspectionColumnFilterProps) {
  return (
    <div className={className}>
      <DateRangeFilter
        value={value}
        onChange={onChange}
        label={'Lần gần nhất'}
        placeholder={''}
        disabled={disabled}
      />
    </div>
  );
}

export function SafetyInspectionQueueNextDueColumnFilter({
  value,
  onChange,
  disabled = false,
  className,
}: NextDueColumnFilterProps) {
  return (
    <div className={className}>
      <DateRangeFilter
        value={value}
        onChange={onChange}
        label={'Hạn tiếp theo'}
        placeholder={''}
        disabled={disabled}
      />
    </div>
  );
}
