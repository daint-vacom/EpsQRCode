import { useIntl } from 'react-intl';
import { Badge } from '@/components/ui/badge';
import type { MaterialCondition } from '../model/material';
import {
  getMaterialAssetTypeShortMessageId,
  normalizeMaterialAssetType,
} from '../model/material-asset-type';

export function MaterialConditionBadge({
  value,
  count,
}: {
  value: string | null;
  count?: number;
}) {
  const intl = useIntl();
  if (value !== 'good' && value !== 'damaged') return value ?? '—';

  return (
    <Badge variant={value === 'damaged' ? 'destructive' : 'success'}>
      {count !== undefined ? `${intl.formatNumber(count)} ` : null}
      {intl.formatMessage({ id: `project.materials.condition.${value}` })}
    </Badge>
  );
}

export function MaterialConditionCountBadges({
  counts,
}: {
  counts: Partial<Record<MaterialCondition, number>>;
}) {
  const total = (counts.good ?? 0) + (counts.damaged ?? 0);
  if (total === 0) return '—';

  return (
    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
      {(['good', 'damaged'] as const).map((condition) => {
        const count = counts[condition] ?? 0;
        if (count === 0) return null;

        return (
          <MaterialConditionBadge
            key={condition}
            value={condition}
            count={total > 1 ? count : undefined}
          />
        );
      })}
    </span>
  );
}

export function MaterialStatusBadge({ value }: { value: string | null }) {
  const intl = useIntl();
  if (value !== 'available' && value !== 'loaned') return value ?? '—';

  return (
    <Badge variant={value === 'loaned' ? 'secondary' : 'outline'}>
      {intl.formatMessage({ id: `project.materials.status.${value}` })}
    </Badge>
  );
}

export function MaterialAssetTypeBadge({
  value,
  size = 'md',
  showEmpty = false,
}: {
  value: string | null | undefined;
  size?: 'sm' | 'md';
  showEmpty?: boolean;
}) {
  const intl = useIntl();
  if (value === '…') return '…';
  const normalized = normalizeMaterialAssetType(value);
  if (!normalized) return showEmpty ? '—' : null;

  return (
    <Badge
      variant={normalized === 'fixed_asset' ? 'primary' : 'info'}
      appearance="light"
      size={size}
    >
      {intl.formatMessage({
        id: getMaterialAssetTypeShortMessageId(normalized),
      })}
    </Badge>
  );
}

export function MaterialAvailabilityBadge({
  value,
}: {
  value: boolean | null;
}) {
  const intl = useIntl();
  if (value === null) return '—';

  return (
    <Badge
      variant={value ? 'success' : 'secondary'}
      appearance="light"
      size="sm"
    >
      {intl.formatMessage({
        id: value
          ? 'project.materialQrTracking.qrDialog.active'
          : 'project.materialQrTracking.qrDialog.inactive',
      })}
    </Badge>
  );
}
