import { useMemo } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useIntl } from 'react-intl';
import { Button } from '@/components/ui/button';
import { OptionSelect, type SelectOption } from '@/components/ui/option-select';
import {
  createLocalReportId,
  type ReportDatasetMeta,
  type ReportMode,
  type ReportSortDirection,
  type ReportSortRule,
} from '../model/pivot-report';

interface PivotSortBuilderProps {
  dataset: ReportDatasetMeta;
  mode: ReportMode;
  rowDimensionFields: string[];
  measureIds: string[];
  value: ReportSortRule[];
  onChange: (next: ReportSortRule[]) => void;
  disabled?: boolean;
}

export function PivotSortBuilder({
  dataset,
  mode,
  rowDimensionFields,
  measureIds,
  value,
  onChange,
  disabled = false,
}: PivotSortBuilderProps) {
  const intl = useIntl();

  const sortOptions = useMemo<SelectOption[]>(() => {
    if (mode === 'detail') {
      return dataset.fields
        .filter((f) => f.capabilities.sort)
        .map((f) => ({
          value: `dimension:${f.id}`,
          label: intl.formatMessage({ id: f.labelKey }),
        }));
    }
    const dimOptions = rowDimensionFields
      .map((fieldId) => dataset.fields.find((f) => f.id === fieldId))
      .filter((f): f is NonNullable<typeof f> => Boolean(f))
      .map((f) => ({
        value: `dimension:${f.id}`,
        label: intl.formatMessage({ id: f.labelKey }),
      }));
    const measOptions = measureIds
      .map((id) => dataset.measures.find((m) => m.id === id))
      .filter((m): m is NonNullable<typeof m> => Boolean(m))
      .map((m) => ({
        value: `measure:${m.id}`,
        label: intl.formatMessage({ id: m.labelKey }),
      }));
    return [...measOptions, ...dimOptions];
  }, [
    dataset.fields,
    dataset.measures,
    intl,
    measureIds,
    mode,
    rowDimensionFields,
  ]);

  const directionOptions = useMemo<SelectOption[]>(
    () => [
      {
        value: 'asc',
        label: intl.formatMessage({ id: 'reports.pivot.sort.asc' }),
      },
      {
        value: 'desc',
        label: intl.formatMessage({ id: 'reports.pivot.sort.desc' }),
      },
    ],
    [intl],
  );

  const addRule = () => {
    const first = sortOptions[0];
    if (!first) return;
    const [target, field] = first.value.split(':') as [
      'dimension' | 'measure',
      string,
    ];
    onChange([
      ...value,
      {
        id: createLocalReportId('sort'),
        target,
        field,
        dir: target === 'measure' ? 'desc' : 'asc',
      },
    ]);
  };

  const moveRule = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= value.length) return;
    const copy = [...value];
    const [item] = copy.splice(index, 1);
    copy.splice(targetIdx, 0, item);
    onChange(copy);
  };

  return (
    <div className="flex flex-col gap-2">
      {value.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          {intl.formatMessage({ id: 'reports.pivot.sort.empty' })}
        </p>
      ) : (
        value.map((rule, index) => (
          <div
            key={rule.id}
            className="grid grid-cols-[minmax(150px,1fr)_110px_auto_auto_auto] items-center gap-1.5"
          >
            <OptionSelect
              ariaLabel={intl.formatMessage({ id: 'reports.pivot.sort.field' })}
              options={sortOptions}
              value={`${rule.target}:${rule.field}`}
              onValueChange={(next) => {
                const [target, field] = next.split(':') as [
                  'dimension' | 'measure',
                  string,
                ];
                onChange(
                  value.map((item) =>
                    item.id === rule.id ? { ...item, target, field } : item,
                  ),
                );
              }}
              size="md"
              clearable={false}
              searchable
              disabled={disabled}
            />
            <OptionSelect
              ariaLabel={intl.formatMessage({
                id: 'reports.pivot.sort.direction',
              })}
              options={directionOptions}
              value={rule.dir}
              onValueChange={(next) =>
                onChange(
                  value.map((item) =>
                    item.id === rule.id
                      ? { ...item, dir: next as ReportSortDirection }
                      : item,
                  ),
                )
              }
              size="md"
              clearable={false}
              searchable={false}
              disabled={disabled}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={disabled || index === 0}
              aria-label={intl.formatMessage({ id: 'reports.pivot.sort.up' })}
              onClick={() => moveRule(index, -1)}
            >
              <ArrowUp aria-hidden="true" className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              disabled={disabled || index === value.length - 1}
              aria-label={intl.formatMessage({ id: 'reports.pivot.sort.down' })}
              onClick={() => moveRule(index, 1)}
            >
              <ArrowDown aria-hidden="true" className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 text-muted-foreground hover:text-destructive"
              disabled={disabled}
              aria-label={intl.formatMessage({
                id: 'reports.pivot.sort.remove',
              })}
              onClick={() =>
                onChange(value.filter((item) => item.id !== rule.id))
              }
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
            </Button>
          </div>
        ))
      )}

      <div className="flex items-center gap-2 pt-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={
            disabled ||
            value.length >= dataset.limits.maxSortRules ||
            sortOptions.length === 0
          }
          onClick={addRule}
        >
          <Plus aria-hidden="true" className="size-3.5" />
          {intl.formatMessage({ id: 'reports.pivot.sort.add' })}
        </Button>
        {value.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ms-auto text-muted-foreground hover:text-destructive"
            disabled={disabled}
            onClick={() => onChange([])}
          >
            {intl.formatMessage({ id: 'reports.pivot.sort.clear' })}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
