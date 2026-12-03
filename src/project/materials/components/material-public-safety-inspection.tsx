import {
  formatSafetyInspectionInterval,
  SafetyInspectionDueDate,
} from '@/project/material-safety-inspections/components/safety-inspection-schedule-cells';
import { ClipboardCheck } from 'lucide-react';
import { useIntl } from 'react-intl';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardHeader,
  CardTable,
  CardTitle,
} from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import type {
  MaterialPublicSafetyInspectionHistoryItem,
  MaterialPublicSafetyInspectionSchedule,
} from '../model/material';

function formatInspectionDate(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function getScheduleStatus(schedule: MaterialPublicSafetyInspectionSchedule) {
  if (schedule.status === 'disabled') {
    return {
      id: 'project.materials.safetyInspection.schedule.disabled',
      variant: 'secondary' as const,
    };
  }
  if (schedule.status === 'not_scheduled') {
    return {
      id: 'project.materials.safetyInspection.schedule.notScheduled',
      variant: 'outline' as const,
    };
  }
  if (schedule.status === 'in_progress') {
    return {
      id: 'project.materials.safetyInspection.queue.status.inProgress',
      variant: 'warning' as const,
    };
  }
  if (schedule.status === 'due') {
    return {
      id: 'project.materials.safetyInspection.queue.status.due',
      variant: 'destructive' as const,
    };
  }
  return {
    id: 'project.materials.safetyInspection.queue.status.upcoming',
    variant: 'success' as const,
  };
}

export function MaterialPublicSafetyInspectionScheduleTab({
  schedules,
}: {
  schedules: MaterialPublicSafetyInspectionSchedule[];
}) {
  const intl = useIntl();

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {intl.formatMessage({
            id: 'project.materials.safetyInspection.schedule.title',
          })}
        </CardTitle>
      </CardHeader>
      {schedules.length === 0 ? (
        <CardContent className="pt-0">
          <EmptyState
            icon={ClipboardCheck}
            title={intl.formatMessage({
              id: 'project.materials.safetyInspection.schedule.empty',
            })}
            className="min-h-36"
          />
        </CardContent>
      ) : (
        <CardTable>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] table-fixed text-left text-sm">
              <colgroup>
                <col className="w-[36%]" />
                <col className="w-[18%]" />
                <col className="w-[26%]" />
                <col className="w-[20%]" />
              </colgroup>
              <thead className="bg-muted">
                <tr className="border-b border-border">
                  <th className="px-3 py-2.5 text-xs font-semibold text-secondary-foreground sm:px-4">
                    {intl.formatMessage({
                      id: 'project.materials.safetyInspection.type',
                    })}
                  </th>
                  <th className="px-3 py-2.5 text-xs font-semibold text-secondary-foreground sm:px-4">
                    {intl.formatMessage({
                      id: 'project.materials.safetyInspection.schedule.interval',
                    })}
                  </th>
                  <th className="px-3 py-2.5 text-xs font-semibold text-secondary-foreground sm:px-4">
                    {intl.formatMessage({
                      id: 'project.materials.safetyInspection.queue.nextDue',
                    })}
                  </th>
                  <th className="px-3 py-2.5 text-xs font-semibold text-secondary-foreground sm:px-4">
                    {intl.formatMessage({
                      id: 'project.materials.safetyInspection.queue.status',
                    })}
                  </th>
                </tr>
              </thead>
              <tbody>
                {schedules.map((schedule) => {
                  const status = getScheduleStatus(schedule);
                  return (
                    <tr
                      key={schedule.typeId}
                      className="border-b border-border last:border-b-0"
                    >
                      <td className="break-words whitespace-normal px-3 py-2.5 align-top font-medium text-foreground sm:px-4">
                        {schedule.typeName}
                      </td>
                      <td className="px-3 py-2.5 align-top text-muted-foreground sm:px-4">
                        {formatSafetyInspectionInterval(
                          intl,
                          schedule.intervalValue,
                          schedule.intervalUnit,
                        )}
                      </td>
                      <td className="px-3 py-2.5 align-top sm:px-4">
                        {schedule.nextDueDate !== null &&
                        schedule.daysRemaining !== null ? (
                          <SafetyInspectionDueDate
                            dueDate={schedule.nextDueDate}
                            daysRemaining={schedule.daysRemaining}
                          />
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-2.5 align-top sm:px-4">
                        <Badge variant={status.variant} size="sm">
                          {intl.formatMessage({ id: status.id })}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardTable>
      )}
    </Card>
  );
}

export function MaterialPublicSafetyInspectionHistoryTab({
  history,
}: {
  history: MaterialPublicSafetyInspectionHistoryItem[];
}) {
  const intl = useIntl();

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          {intl.formatMessage({
            id: 'project.materials.safetyInspection.history.title',
          })}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        {history.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title={intl.formatMessage({
              id: 'project.materials.safetyInspection.history.empty',
            })}
            className="min-h-36"
          />
        ) : (
          <div className="divide-y divide-border rounded-lg border border-border">
            {history.map((inspection) => {
              const resultId = inspection.result
                ? `project.materials.safetyInspection.results.${inspection.result}`
                : 'project.materials.safetyInspection.results.unassessed';
              const variant =
                inspection.result === 'passed'
                  ? 'success'
                  : inspection.result === 'failed'
                    ? 'destructive'
                    : 'secondary';

              return (
                <div
                  key={inspection.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">
                      {inspection.typeName}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {formatInspectionDate(
                        inspection.inspectedAt,
                        intl.locale,
                      )}
                    </p>
                  </div>
                  <Badge variant={variant} size="sm">
                    {intl.formatMessage({ id: resultId })}
                  </Badge>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
