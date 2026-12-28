import { useCallback, useMemo, useState } from 'react';
import {
  buildColumnFilterAst,
  countActiveColumnFilters,
  sanitizeFilterGroupForQuery,
  type ColumnFilterBindings,
  type ColumnFilterValue,
  type ColumnFilterValues,
} from './filter-ast';

export interface UseColumnFilterAstOptions<
  TBindings extends ColumnFilterBindings,
> {
  initialValues?: ColumnFilterValues<TBindings>;
  onFilterChange?: () => void;
}

export function useColumnFilterAst<TBindings extends ColumnFilterBindings>(
  bindings: TBindings,
  options: UseColumnFilterAstOptions<TBindings> = {},
) {
  const { initialValues, onFilterChange } = options;
  const [values, setValues] = useState<ColumnFilterValues<TBindings>>(
    () => initialValues ?? {},
  );

  const setValue = useCallback(
    <K extends keyof TBindings>(columnId: K, nextValue: ColumnFilterValue) => {
      setValues((current) => {
        if (current[columnId] === nextValue) return current;
        return {
          ...current,
          [columnId]: nextValue,
        };
      });
      onFilterChange?.();
    },
    [onFilterChange],
  );

  const clearColumn = useCallback(
    <K extends keyof TBindings>(columnId: K) => {
      setValues((current) => {
        if (!(columnId in current) || current[columnId] === undefined) {
          return current;
        }
        const next = { ...current };
        delete next[columnId];
        return next;
      });
      onFilterChange?.();
    },
    [onFilterChange],
  );

  const clearAll = useCallback(() => {
    setValues((current) => (Object.keys(current).length === 0 ? current : {}));
    onFilterChange?.();
  }, [onFilterChange]);

  const ast = useMemo(
    () => buildColumnFilterAst(bindings, values),
    [bindings, values],
  );

  const sanitizedAst = useMemo(() => sanitizeFilterGroupForQuery(ast), [ast]);

  const activeCount = useMemo(
    () => countActiveColumnFilters(bindings, values),
    [bindings, values],
  );

  return useMemo(
    () => ({
      values,
      setValue,
      clearColumn,
      clearAll,
      ast,
      sanitizedAst,
      activeCount,
    }),
    [activeCount, ast, clearAll, clearColumn, sanitizedAst, setValue, values],
  );
}
