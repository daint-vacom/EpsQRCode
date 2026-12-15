import type { ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { TableCell, TableRow } from '@/components/ui/table';

export function HandoverGroupRow({
  number,
  expanded,
  onToggle,
  identity,
  quantity,
  condition,
  note,
  actions,
  hasActions,
  recipientReviewLayout = false,
}: {
  number: number;
  expanded: boolean;
  onToggle: () => void;
  identity: ReactNode;
  quantity: ReactNode;
  condition: ReactNode;
  note: ReactNode;
  actions?: ReactNode;
  hasActions: boolean;
  recipientReviewLayout?: boolean;
}) {
  return (
    <TableRow hoverable={false}>
      <TableCell className="px-4 py-2 text-muted-foreground">
        {number}
      </TableCell>
      <TableCell className="px-4 py-2">
        <button
          type="button"
          aria-expanded={expanded}
          className="flex min-w-0 items-center gap-2 text-start"
          onClick={onToggle}
        >
          {expanded ? (
            <ChevronDown className="size-4 shrink-0" />
          ) : (
            <ChevronRight className="size-4 shrink-0" />
          )}
          {identity}
        </button>
      </TableCell>
      <TableCell className="px-4 py-2 tabular-nums">{quantity}</TableCell>
      <TableCell className="px-4 py-2">{condition}</TableCell>
      {recipientReviewLayout ? (
        <>
          <TableCell className="w-80 min-w-80 px-3 py-2">{actions}</TableCell>
          <TableCell className="min-w-72 px-4 py-2">{note}</TableCell>
        </>
      ) : (
        <>
          <TableCell className="px-4 py-2">{note}</TableCell>
          {hasActions ? (
            <TableCell className="sticky right-0 z-10 bg-card px-3 py-2 text-right shadow-[-8px_0_12px_-12px_rgba(15,23,42,0.45)]">
              {actions}
            </TableCell>
          ) : null}
        </>
      )}
    </TableRow>
  );
}
