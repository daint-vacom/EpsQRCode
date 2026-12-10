import { useState } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useIntl, type IntlShape } from 'react-intl';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  REPORT_PERIOD_OPTIONS,
  type ReportPeriodKey,
} from '../model/report-period';

export interface ReportPeriodSelectProps {
  value?: ReportPeriodKey;
  valueYear?: number;
  initialYear: number;
  onChange: (value: ReportPeriodKey, year: number) => void;
}

function getPeriodOptionLabel(
  option: (typeof REPORT_PERIOD_OPTIONS)[number],
  intl: IntlShape,
) {
  if (option.kind === 'month') {
    return intl.formatMessage(
      { id: 'reports.safetyInspection.filters.periodMonth' },
      { month: option.value },
    );
  }

  if (option.kind === 'quarter') {
    const quarter = ['I', 'II', 'III', 'IV'][option.value - 1];
    return intl.formatMessage(
      { id: 'reports.safetyInspection.filters.periodQuarter' },
      { quarter },
    );
  }

  return intl.formatMessage({
    id: 'reports.safetyInspection.filters.periodCurrentYear',
  });
}

export function ReportPeriodSelect({
  value,
  valueYear,
  initialYear,
  onChange,
}: ReportPeriodSelectProps) {
  const intl = useIntl();
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(initialYear);
  const periodOptions = REPORT_PERIOD_OPTIONS;
  const placeholder = intl.formatMessage({
    id: 'reports.safetyInspection.filters.quickSelect',
  });
  const selectedOption = periodOptions.find((option) => option.key === value);
  const selectedLabel = selectedOption
    ? `${getPeriodOptionLabel(selectedOption, intl)} ${valueYear ?? initialYear}`
    : placeholder;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="md"
          className="w-full justify-between font-normal"
          aria-label={intl.formatMessage({
            id: 'reports.safetyInspection.filters.period',
          })}
        >
          <span className="flex min-w-0 items-center gap-2">
            <CalendarDays
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground"
            />
            <span className="truncate">{selectedLabel}</span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground"
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="flex max-h-[min(34rem,calc(100dvh-2rem))] w-(--radix-popover-trigger-width) flex-col overflow-hidden p-3"
      >
        <div className="inline-flex w-full shrink-0 items-center justify-between gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            mode="icon"
            aria-label={intl.formatMessage({
              id: 'reports.safetyInspection.filters.previousYearButton',
            })}
            title={intl.formatMessage({
              id: 'reports.safetyInspection.filters.previousYearButton',
            })}
            onClick={() => setYear((currentYear) => currentYear - 1)}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <span className="min-w-10 text-center text-sm font-bold tabular-nums text-primary">
            {year}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            mode="icon"
            aria-label={intl.formatMessage({
              id: 'reports.safetyInspection.filters.nextYearButton',
            })}
            title={intl.formatMessage({
              id: 'reports.safetyInspection.filters.nextYearButton',
            })}
            onClick={() => setYear((currentYear) => currentYear + 1)}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <div className="-me-3 mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto pe-3">
          {periodOptions.map((option) => {
            const isSelected = value === option.key && valueYear === year;
            return (
              <Button
                key={option.key}
                type="button"
                size="md"
                variant={isSelected ? 'light' : 'ghost'}
                className={`w-full justify-center text-sm font-normal ${isSelected ? 'text-primary' : ''}`}
                onClick={() => {
                  onChange(option.key, year);
                  setOpen(false);
                }}
              >
                {getPeriodOptionLabel(option, intl)}
              </Button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
