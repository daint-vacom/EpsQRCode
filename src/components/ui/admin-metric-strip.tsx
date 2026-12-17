import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

type AdminMetric = {
  key: string;
  label: ReactNode;
  value: ReactNode;
  icon?: ReactNode;
  detail?: ReactNode;
  onClick?: () => void;
};

export function AdminMetricStripSkeleton({
  label,
  count = 4,
}: {
  label: string;
  count?: number;
}) {
  return (
    <section aria-label={label}>
      <div className="grid grid-cols-2 gap-admin-page-section md:grid-cols-4">
        {Array.from({ length: count }, (_, index) => (
          <Skeleton
            key={index}
            className="h-[4.375rem] min-w-0 rounded-[var(--radius-admin-card)]"
          />
        ))}
      </div>
    </section>
  );
}

export function AdminMetricStrip({
  label,
  items,
}: {
  label: string;
  items: readonly AdminMetric[];
}) {
  return (
    <section aria-label={label}>
      <dl className="grid grid-cols-2 gap-admin-page-section md:grid-cols-4">
        {items.map((item) => {
          const content = (
            <>
              <dt className="flex min-w-0 items-start justify-between gap-2 text-sm text-muted-foreground">
                <div className="min-w-0 break-words">{item.label}</div>
                {item.icon ? (
                  <div aria-hidden="true" className="shrink-0">
                    {item.icon}
                  </div>
                ) : null}
              </dt>
              <dd className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-2 tabular-nums">
                <div className="min-w-0 break-words text-xl font-semibold">
                  {item.value}
                </div>
                {item.detail != null ? (
                  <div className="text-xs text-muted-foreground">
                    {item.detail}
                  </div>
                ) : null}
              </dd>
            </>
          );

          if (item.onClick) {
            return (
              <Card
                key={item.key}
                className="min-w-0 overflow-hidden p-0 transition-colors hover:border-primary/40 hover:bg-muted/30"
              >
                <button
                  type="button"
                  onClick={item.onClick}
                  className="block h-full w-full cursor-pointer px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  {content}
                </button>
              </Card>
            );
          }

          return (
            <Card key={item.key} className="min-w-0 px-3 py-2">
              {content}
            </Card>
          );
        })}
      </dl>
    </section>
  );
}
