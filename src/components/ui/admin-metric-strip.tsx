import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';

type AdminMetric = {
  key: string;
  label: ReactNode;
  value: ReactNode;
  icon?: ReactNode;
  detail?: ReactNode;
};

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
        {items.map((item) => (
          <Card key={item.key} className="min-w-0 px-3 py-2">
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
          </Card>
        ))}
      </dl>
    </section>
  );
}
