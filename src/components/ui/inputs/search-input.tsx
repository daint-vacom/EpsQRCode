import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, ComponentProps } from 'react';
import { Search, X } from 'lucide-react';
import { debounce } from '@/lib/helpers';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { useDataGridHeaderFilterContent } from '@/components/ui/data-grid-filter-context';
import { Input, InputWrapper } from '@/components/ui/input';

export interface SearchInputProps extends Omit<
  ComponentProps<typeof Input>,
  'onChange' | 'type' | 'value'
> {
  value?: string;
  onSearch?: (value: string) => void;
  debounceMs?: number;
}

export function SearchInput({
  value = '',
  onSearch,
  debounceMs = 300,
  placeholder = 'Tìm kiếm...',
  className,
  variant,
  background,
  disabled,
  ...props
}: SearchInputProps) {
  const filterPopover = useDataGridHeaderFilterContent();
  const [inputValue, setInputValue] = useState(value);
  const cancelTokenRef = useRef(0);
  const onSearchRef = useRef(onSearch);

  useEffect(() => {
    onSearchRef.current = onSearch;
  }, [onSearch]);

  useEffect(() => {
    setInputValue(value);
  }, [value]);

  const debouncedSearch = useMemo(
    () =>
      debounce((nextValue: unknown, token: unknown) => {
        if (
          typeof nextValue === 'string' &&
          typeof token === 'number' &&
          token === cancelTokenRef.current
        ) {
          onSearchRef.current?.(nextValue);
        }
      }, debounceMs),
    [debounceMs],
  );

  useEffect(() => {
    return () => {
      cancelTokenRef.current += 1;
    };
  }, []);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextValue = event.target.value;
    const nextToken = cancelTokenRef.current + 1;

    cancelTokenRef.current = nextToken;
    setInputValue(nextValue);
    debouncedSearch(nextValue, nextToken);
  };

  const handleClear = () => {
    cancelTokenRef.current += 1;
    setInputValue('');
    onSearchRef.current?.('');
  };

  const wrapper = (
    <InputWrapper
      variant={variant}
      background={background}
      className={cn(
        variant === 'header' ? undefined : 'text-foreground',
        className,
      )}
    >
      <Search
        className={
          variant === 'header' ? 'text-current/60' : 'text-muted-foreground'
        }
        aria-hidden="true"
      />
      <Input
        {...props}
        autoFocus={filterPopover.embedded || props.autoFocus}
        variant={variant}
        data-shortcut-target="page-search"
        type="search"
        className="[&::-webkit-search-cancel-button]:appearance-none"
        value={inputValue}
        placeholder={placeholder}
        disabled={disabled}
        onChange={handleChange}
      />
      {inputValue ? (
        <Button
          type="button"
          variant="ghost"
          mode="icon"
          size="sm"
          aria-label="Xóa tìm kiếm"
          disabled={disabled}
          onClick={handleClear}
          className={cn(
            '-me-1 size-6',
            variant === 'header'
              ? 'text-current/60 hover:text-current'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <X className="size-3.5" />
        </Button>
      ) : null}
    </InputWrapper>
  );

  if (filterPopover.embedded) {
    return <div className="p-2.5">{wrapper}</div>;
  }

  return wrapper;
}
