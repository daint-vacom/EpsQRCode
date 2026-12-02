import { useIntl } from 'react-intl';
import { Badge } from '@/components/ui/badge';
import { formatSafetyInspectionInterval } from './safety-inspection-schedule-cells';

export function SafetyInspectionTypeNameCell({
  name,
  archivedAt,
}: {
  name: string | null;
  archivedAt?: string | null;
}) {
  const intl = useIntl();
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="truncate text-sm font-medium text-foreground">
        {name ?? '—'}
      </span>
      {archivedAt ? (
        <Badge variant="secondary" className="w-fit">
          {intl.formatMessage({
            id: 'project.materials.safetyInspection.typeCatalog.archived',
          })}
        </Badge>
      ) : null}
    </div>
  );
}

export function SafetyInspectionTemplateNameCell({ name }: { name: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="truncate text-sm font-medium text-foreground">
        {name}
      </span>
    </div>
  );
}

export function SafetyInspectionTemplateIntervalCell({
  value,
  unit,
}: {
  value: number | null;
  unit: 'day' | 'month' | 'quarter' | null;
}) {
  const intl = useIntl();
  return (
    <span className="text-sm">
      {formatSafetyInspectionInterval(intl, value, unit)}
    </span>
  );
}
