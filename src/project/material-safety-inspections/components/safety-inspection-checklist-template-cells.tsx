import { useIntl } from 'react-intl';
import { Badge } from '@/components/ui/badge';

export function SafetyInspectionChecklistTemplateContentsCell({
  groupCount,
  criterionCount,
}: {
  groupCount: number;
  criterionCount: number;
}) {
  const intl = useIntl();

  return (
    <Badge variant="secondary">
      {intl.formatMessage(
        {
          id: 'project.materials.safetyChecklistTemplates.fields.contentCount',
        },
        { groups: groupCount, criteria: criterionCount },
      )}
    </Badge>
  );
}

export function SafetyInspectionChecklistTemplateDescriptionCell({
  description,
}: {
  description: string | null;
}) {
  return description ? (
    <span className="line-clamp-2 text-sm text-muted-foreground">
      {description}
    </span>
  ) : null;
}
