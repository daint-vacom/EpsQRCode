import { Package } from 'lucide-react';

export function MaterialIdentity({
  name,
  code,
  secondaryCode,
  imageUrl,
}: {
  name: string;
  code?: string;
  secondaryCode?: string | null;
  imageUrl?: string | null;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      {imageUrl ? (
        <img
          src={imageUrl}
          alt=""
          className="size-16 shrink-0 rounded-admin-control border border-border object-cover [[data-slot=data-grid-table][data-dense=true]_&]:size-[var(--admin-grid-identity-size,4rem)]"
        />
      ) : (
        <span className="flex size-16 shrink-0 items-center justify-center rounded-admin-control border border-border bg-admin-surface-alt text-muted-foreground [[data-slot=data-grid-table][data-dense=true]_&]:size-[var(--admin-grid-identity-size,4rem)]">
          <Package
            className="size-7 [[data-slot=data-grid-table][data-dense=true]_&]:size-[calc(var(--admin-grid-identity-size,4rem)*0.4375)]"
            aria-hidden="true"
          />
        </span>
      )}
      <span className="flex min-w-0 flex-col">
        <span className="line-clamp-3 whitespace-normal break-words font-medium text-foreground">
          {name}
        </span>
        {secondaryCode ? (
          <span className="flex flex-wrap items-baseline gap-x-1.5 text-xs text-muted-foreground">
            {code ? <span className="min-w-0 break-all">{code}</span> : null}
            {code ? <span aria-hidden="true">·</span> : null}
            <span className="min-w-0 break-all">{secondaryCode}</span>
          </span>
        ) : code ? (
          <span className="text-xs text-muted-foreground">{code}</span>
        ) : null}
      </span>
    </div>
  );
}
