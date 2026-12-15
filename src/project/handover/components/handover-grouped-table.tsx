import type { ReactNode } from 'react';
import { useIntl } from 'react-intl';
import {
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

export function HandoverGroupedTable({
  children,
  minWidthClass = 'min-w-[920px]',
  hasActions = true,
  actionsHeader,
  noteLast = false,
}: {
  children: ReactNode;
  minWidthClass?: string;
  hasActions?: boolean;
  actionsHeader?: ReactNode;
  noteLast?: boolean;
}) {
  const intl = useIntl();
  return (
    <div className="overflow-auto">
      <table
        className={`w-full ${minWidthClass} caption-bottom text-foreground text-sm`}
      >
        <TableHeader>
          <TableRow>
            <TableHead className="sticky top-0 z-20 w-14 bg-muted">
              STT
            </TableHead>
            <TableHead className="sticky top-0 z-20 min-w-64 bg-muted">
              {intl.formatMessage({ id: 'project.handover.fields.material' })}
            </TableHead>
            <TableHead className="sticky top-0 z-20 w-24 bg-muted">
              {intl.formatMessage({ id: 'project.handover.fields.quantity' })}
            </TableHead>
            <TableHead className="sticky top-0 z-20 w-48 min-w-48 bg-muted">
              {intl.formatMessage({ id: 'project.handover.fields.condition' })}
            </TableHead>
            {noteLast && hasActions ? (
              <>
                <TableHead className="sticky top-0 z-20 w-80 min-w-80 bg-muted">
                  {actionsHeader}
                </TableHead>
                <TableHead className="sticky top-0 z-20 min-w-72 bg-muted">
                  {intl.formatMessage({ id: 'project.handover.fields.note' })}
                </TableHead>
              </>
            ) : null}
            {!noteLast || !hasActions ? (
              <>
                <TableHead className="sticky top-0 z-20 min-w-72 bg-muted">
                  {intl.formatMessage({ id: 'project.handover.fields.note' })}
                </TableHead>
                {hasActions ? (
                  <TableHead
                    className={`sticky top-0 right-0 z-30 bg-muted ${actionsHeader ? 'w-80 min-w-80' : 'w-40 text-right'}`}
                  >
                    {actionsHeader}
                  </TableHead>
                ) : null}
              </>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>{children}</TableBody>
      </table>
    </div>
  );
}
