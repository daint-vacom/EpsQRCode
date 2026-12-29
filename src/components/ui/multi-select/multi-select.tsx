import { Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ComponentProps, KeyboardEvent, ReactNode } from 'react';
import { cva } from 'class-variance-authority';
import { ChevronsUpDown, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge, BadgeButton } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Command, CommandInput } from '@/components/ui/command';
import { useDataGridHeaderFilterContent } from '@/components/ui/data-grid-filter-context';
import { ErrorState } from '@/components/ui/error-state';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import type { SelectOption } from '@/components/ui/select-option';
import {
  filterMultiSelectOptions,
  filterNestedMultiSelectOptions,
  flattenMultiSelectOptions,
  MultiSelectList,
  NestedMultiSelectList,
  nodeToString,
} from './multi-select-list';

export type MultiSelectOption<T = unknown> = SelectOption<T> & {
  ariaLabel?: string;
  count?: number;
};

export type MultiSelectGroupOption<T = unknown> = Omit<
  MultiSelectOption<T>,
  'value' | 'group'
> & {
  value?: string;
  options: Array<MultiSelectTreeOption<T>>;
};

export type MultiSelectTreeOption<T = unknown> =
  MultiSelectOption<T> | MultiSelectGroupOption<T>;

export type MultiSelectSize = 'sm' | 'md' | 'lg';

export interface MultiSelectProps<T = unknown> {
  value?: string[];
  onChange?: (values: string[]) => void;
  options: Array<MultiSelectOption<T>>;
  nestedOptions?: Array<MultiSelectTreeOption<T>>;
  placeholder?: string;
  searchPlaceholder?: string;
  searchMode?: 'popover' | 'inline';
  emptyMessage?: string;
  loading?: boolean;
  loadingMessage?: string;
  errorMessage?: string;
  onRetry?: () => void;
  retryLabel?: string;
  onOpenChange?: (open: boolean) => void;
  renderSelectedOption?: (
    option: MultiSelectOption<T>,
    onRemove: () => void,
  ) => ReactNode;
  disabled?: boolean;
  maxChips?: number;
  showSelectedOptionWrapper?: boolean;
  showSelectedOptionsInTrigger?: boolean;
  /** Measure the available trigger width and show every item that fits. */
  selectedOptionsLayout?: 'inline' | 'stacked' | 'fit';
  size?: MultiSelectSize;
  ariaLabel?: string;
  triggerVariant?: ComponentProps<typeof Button>['variant'];
  triggerMode?: ComponentProps<typeof Button>['mode'];
  triggerStartIcon?: ReactNode;
  triggerEndIcon?: ReactNode;
  className?: string;
}

const multiSelectTriggerVariants = cva(
  'flex w-full items-center justify-between gap-2 rounded-md border border-input font-normal text-foreground shadow-xs shadow-black/5',
  {
    variants: {
      size: {
        sm: 'h-[var(--admin-control-height-sm,1.75rem)] min-h-[var(--admin-control-height-sm,1.75rem)] px-2.5 text-xs',
        md: 'h-[var(--admin-control-height-md,2.125rem)] min-h-[var(--admin-control-height-md,2.125rem)] px-3 text-[0.8125rem]',
        lg: 'h-[var(--admin-control-height-lg,2.5rem)] min-h-[var(--admin-control-height-lg,2.5rem)] px-4 text-sm',
      },
    },
    defaultVariants: {
      size: 'md',
    },
  },
);

const multiSelectSearchTextVariants = {
  sm: 'text-xs',
  md: 'text-[0.8125rem] leading-(--text-sm--line-height)',
  lg: 'text-sm',
} as const;

export function MultiSelect<T = unknown>({
  value = [],
  onChange,
  options,
  nestedOptions,
  placeholder = 'Chọn...',
  searchPlaceholder = 'Tìm...',
  searchMode = 'popover',
  emptyMessage = 'Không có kết quả',
  loading = false,
  loadingMessage = 'Đang tải...',
  errorMessage,
  onRetry,
  retryLabel,
  onOpenChange,
  renderSelectedOption,
  disabled = false,
  maxChips,
  showSelectedOptionWrapper = false,
  showSelectedOptionsInTrigger = true,
  selectedOptionsLayout = 'inline',
  size,
  ariaLabel,
  triggerVariant = 'outline',
  triggerMode = 'input',
  triggerStartIcon,
  triggerEndIcon,
  className,
}: MultiSelectProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [autoFitChipCount, setAutoFitChipCount] = useState(0);
  const resolvedSize = size ?? 'md';
  const selectedContentRef = useRef<HTMLSpanElement | null>(null);
  const selectedOptionMeasureRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const overflowMeasureRefs = useRef<Array<HTMLSpanElement | null>>([]);

  const selectedOptions = useMemo(() => {
    const availableOptions = nestedOptions
      ? flattenMultiSelectOptions(nestedOptions)
      : options;

    return availableOptions.filter((option) => value.includes(option.value));
  }, [nestedOptions, options, value]);
  const isStacked = selectedOptionsLayout === 'stacked';
  const isFitLayout = selectedOptionsLayout === 'fit';
  const visibleChipLimit = isStacked
    ? selectedOptions.length
    : isFitLayout
      ? autoFitChipCount
      : selectedOptions.length === 1
        ? 1
        : (maxChips ?? 2);
  const visibleChips = showSelectedOptionsInTrigger
    ? selectedOptions.slice(0, visibleChipLimit)
    : [];
  const overflowCount = showSelectedOptionsInTrigger
    ? Math.max(0, selectedOptions.length - visibleChipLimit)
    : 0;
  const hasSelection = selectedOptions.length > 0;
  const endIcon =
    triggerEndIcon === undefined ? (
      <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" />
    ) : (
      triggerEndIcon
    );

  useLayoutEffect(() => {
    if (!isFitLayout || isStacked || !showSelectedOptionsInTrigger) return;

    const container = selectedContentRef.current;
    if (!container) return;

    const computeVisibleCount = () => {
      const searchInput = container.querySelector('input');
      const searchWidth =
        searchMode === 'inline' && searchInput
          ? Number.parseFloat(window.getComputedStyle(searchInput).minWidth) ||
            0
          : 0;
      const availableWidth = Math.max(0, container.clientWidth - searchWidth);
      const gap =
        Number.parseFloat(window.getComputedStyle(container).columnGap) || 0;
      const itemWidths = selectedOptions.map(
        (_, index) =>
          selectedOptionMeasureRefs.current[index]?.getBoundingClientRect()
            .width ?? 0,
      );

      let bestFit = 0;
      let visibleItemsWidth = 0;
      for (
        let visibleCount = 0;
        visibleCount <= selectedOptions.length;
        visibleCount++
      ) {
        if (visibleCount > 0) {
          visibleItemsWidth +=
            itemWidths[visibleCount - 1] + (visibleCount > 1 ? gap : 0);
        }

        const hiddenCount = selectedOptions.length - visibleCount;
        const overflowWidth = hiddenCount
          ? (overflowMeasureRefs.current[
              hiddenCount - 1
            ]?.getBoundingClientRect().width ?? 20) +
            (visibleCount > 0 ? gap : 0)
          : 0;

        if (visibleItemsWidth + overflowWidth <= availableWidth) {
          bestFit = visibleCount;
        }
      }

      setAutoFitChipCount((current) =>
        current === bestFit ? current : bestFit,
      );
    };

    computeVisibleCount();
    const resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(computeVisibleCount);
    resizeObserver?.observe(container);
    window.addEventListener('resize', computeVisibleCount);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', computeVisibleCount);
    };
  }, [
    isFitLayout,
    isStacked,
    searchMode,
    selectedOptions,
    showSelectedOptionsInTrigger,
  ]);

  const handleOpenChange = (nextOpen: boolean) => {
    setIsOpen(nextOpen);
    onOpenChange?.(nextOpen);

    if (!nextOpen) {
      setQuery('');
    }
  };

  const handleToggle = (option: MultiSelectOption<T>) => {
    if (option.disabled) {
      return;
    }

    const nextValues = value.includes(option.value)
      ? value.filter((item) => item !== option.value)
      : [...value, option.value];

    onChange?.(nextValues);
    setQuery('');
  };

  const handleRemove = (nextValue: string) => {
    onChange?.(value.filter((item) => item !== nextValue));
  };

  const renderSelectedOptionContent = (option: MultiSelectOption<T>) => {
    const labelText =
      option.ariaLabel || nodeToString(option.label) || option.value;

    if (renderSelectedOption) {
      return renderSelectedOption(option, () => handleRemove(option.value));
    }

    if (!showSelectedOptionWrapper) return option.label;

    return (
      <Badge
        variant="secondary"
        appearance="light"
        className={cn(
          'justify-start',
          isStacked ? 'w-fit max-w-full' : 'max-w-32',
        )}
      >
        <span className="min-w-0 truncate">{option.label}</span>
        <BadgeButton
          aria-label={`Bỏ ${labelText}`}
          onMouseDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            handleRemove(option.value);
          }}
        >
          <X />
        </BadgeButton>
      </Badge>
    );
  };

  const handleToggleGroup = (groupOptions: MultiSelectOption<T>[]) => {
    const selectableValues = groupOptions
      .filter((option) => !option.disabled)
      .map((option) => option.value);
    if (selectableValues.length === 0) return;

    const allSelected = selectableValues.every((optionValue) =>
      value.includes(optionValue),
    );
    const nextValues = new Set(value);

    selectableValues.forEach((optionValue) => {
      if (allSelected) nextValues.delete(optionValue);
      else nextValues.add(optionValue);
    });

    onChange?.(Array.from(nextValues));
    setQuery('');
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter' || !query.trim()) return;

    const firstMatch = (
      nestedOptions
        ? flattenMultiSelectOptions(
            filterNestedMultiSelectOptions(nestedOptions, query),
          )
        : filterMultiSelectOptions(options, query)
    ).find((option) => !option.disabled);
    if (!firstMatch) return;

    event.preventDefault();
    event.stopPropagation();
    handleToggle(firstMatch);
  };

  const handleInlineSearchKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
  ) => {
    const inputQuery = event.currentTarget.value;

    if (event.key === 'Backspace' && !inputQuery && value.length > 0) {
      handleRemove(value[value.length - 1]);
      return;
    }

    if (event.key !== 'Enter' || !inputQuery.trim()) return;

    const firstMatch = (
      nestedOptions
        ? flattenMultiSelectOptions(
            filterNestedMultiSelectOptions(nestedOptions, inputQuery),
          )
        : filterMultiSelectOptions(options, inputQuery)
    ).find((option) => !option.disabled);
    if (!firstMatch) return;

    event.preventDefault();
    event.stopPropagation();
    handleToggle(firstMatch);
  };

  const triggerContent = (
    <>
      {triggerStartIcon}
      <span
        ref={selectedContentRef}
        className={cn(
          'flex min-w-0 flex-1 items-center gap-1.5 text-start',
          isStacked
            ? 'flex-col items-start overflow-visible'
            : 'flex-nowrap overflow-hidden',
        )}
      >
        {visibleChips.map((option) => (
          <Fragment key={option.value}>
            {renderSelectedOptionContent(option)}
          </Fragment>
        ))}
        {overflowCount > 0 ? (
          <Badge variant="outline" className="shrink-0 text-muted-foreground">
            +{overflowCount}
          </Badge>
        ) : null}
        {searchMode === 'inline' ? (
          <input
            aria-label={searchPlaceholder}
            className={cn(
              'min-w-20 flex-1 bg-transparent font-normal text-foreground outline-none placeholder:text-muted-foreground/80',
              multiSelectSearchTextVariants[resolvedSize],
            )}
            disabled={disabled}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onFocus={() => setIsOpen(true)}
            onClick={(event) => {
              event.stopPropagation();
              if (!disabled) setIsOpen(true);
            }}
            onKeyDown={handleInlineSearchKeyDown}
            placeholder={hasSelection ? searchPlaceholder : placeholder}
          />
        ) : null}
        {searchMode !== 'inline' &&
        (!hasSelection || !showSelectedOptionsInTrigger) ? (
          <span className="truncate font-normal text-muted-foreground">
            {placeholder}
          </span>
        ) : null}
      </span>
      {endIcon}
    </>
  );

  const filterPopover = useDataGridHeaderFilterContent();
  const commandContent = (
    <Command shouldFilter={false} className="bg-popover text-foreground">
      {(
        filterPopover.embedded
          ? options.length > 5 || Boolean(nestedOptions)
          : searchMode === 'popover'
      ) ? (
        <CommandInput
          autoFocus={filterPopover.embedded || searchMode === 'popover'}
          value={query}
          onValueChange={setQuery}
          onKeyDown={handleSearchKeyDown}
          placeholder={searchPlaceholder}
        />
      ) : null}
      {loading ? (
        <div
          role="status"
          className="px-3 py-6 text-center text-sm text-muted-foreground"
        >
          {loadingMessage}
        </div>
      ) : errorMessage && options.length === 0 ? null : nestedOptions ? (
        <NestedMultiSelectList
          options={nestedOptions}
          selectedValues={value}
          query={query}
          emptyMessage={emptyMessage}
          onToggle={handleToggle}
          onToggleGroup={handleToggleGroup}
        />
      ) : (
        <MultiSelectList
          options={options}
          selectedValues={value}
          query={query}
          emptyMessage={emptyMessage}
          onToggle={handleToggle}
        />
      )}
      {!loading && errorMessage ? (
        <ErrorState
          title={errorMessage}
          onRetry={onRetry}
          retryLabel={retryLabel}
          className="min-h-0 gap-2 px-3 py-3 [&_svg]:size-4"
        />
      ) : null}
      {filterPopover.embedded && value.length > 0 ? (
        <div className="border-t border-border p-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full justify-center text-xs"
            disabled={disabled}
            onClick={() => {
              onChange?.([]);
              setQuery('');
            }}
          >
            Xóa bộ lọc
          </Button>
        </div>
      ) : null}
    </Command>
  );

  if (filterPopover.embedded) {
    return commandContent;
  }

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        {searchMode === 'inline' ? (
          <div
            role="combobox"
            aria-label={ariaLabel}
            aria-expanded={isOpen}
            aria-busy={loading}
            className={cn(
              multiSelectTriggerVariants({ size: resolvedSize }),
              'bg-background py-1.5',
              isStacked &&
                'h-auto min-h-[var(--admin-control-height-md,2.125rem)] items-start',
              disabled && 'cursor-not-allowed opacity-50',
              className,
            )}
            onClick={() => {
              if (!disabled) setIsOpen(true);
            }}
          >
            {triggerContent}
          </div>
        ) : (
          <Button
            type="button"
            role="combobox"
            aria-label={ariaLabel}
            aria-expanded={isOpen}
            aria-busy={loading}
            disabled={disabled}
            variant={triggerVariant}
            mode={triggerMode}
            autoHeight={isStacked}
            placeholder={!hasSelection || !showSelectedOptionsInTrigger}
            className={cn(
              multiSelectTriggerVariants({ size: resolvedSize }),
              'bg-background',
              isStacked &&
                'h-auto min-h-[var(--admin-control-height-md,2.125rem)] items-start py-1.5',
              className,
            )}
          >
            {triggerContent}
          </Button>
        )}
      </PopoverTrigger>
      {isFitLayout && showSelectedOptionsInTrigger && !isStacked ? (
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none fixed left-[-10000px] top-0 invisible inline-flex w-max flex-nowrap items-center gap-1.5 whitespace-nowrap',
            multiSelectSearchTextVariants[resolvedSize],
          )}
        >
          {selectedOptions.map((option, index) => (
            <span
              key={option.value}
              ref={(element) => {
                selectedOptionMeasureRefs.current[index] = element;
              }}
              className="inline-flex w-max shrink-0"
            >
              {renderSelectedOptionContent(option)}
            </span>
          ))}
          {selectedOptions.map((_, index) => (
            <span
              key={index}
              ref={(element) => {
                overflowMeasureRefs.current[index] = element;
              }}
              className="inline-flex w-max shrink-0"
            >
              <Badge
                variant="outline"
                className="shrink-0 text-muted-foreground"
              >
                +{index + 1}
              </Badge>
            </span>
          ))}
        </span>
      ) : null}
      <PopoverContent
        className="w-(--radix-popover-trigger-width) min-w-[220px] border-border bg-popover p-0 text-foreground"
        align="start"
        onOpenAutoFocus={(event) => {
          if (searchMode === 'inline') event.preventDefault();
        }}
      >
        {commandContent}
      </PopoverContent>
    </Popover>
  );
}
