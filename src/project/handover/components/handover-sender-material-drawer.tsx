import { useIntl } from 'react-intl';
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '@/components/ui/drawer';
import { MaterialIdentity } from '@/components/material-identity';
import type { HandoverItem } from '../model/handover';

export type HandoverSenderMaterialPreview = Pick<
  HandoverItem,
  | 'materialId'
  | 'materialCode'
  | 'materialName'
  | 'modelName'
  | 'modelCode'
  | 'serialNumber'
  | 'senderCondition'
  | 'senderNote'
>;

export function HandoverSenderMaterialDrawer({
  items,
  onOpenChange,
}: {
  items: HandoverSenderMaterialPreview[];
  onOpenChange: (open: boolean) => void;
}) {
  const intl = useIntl();
  const firstItem = items[0];
  const model = [firstItem?.modelName, firstItem?.modelCode]
    .filter(Boolean)
    .join(' · ');
  const isGroup = items.length > 1;
  return (
    <Drawer open={items.length > 0} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[85dvh]">
        <DrawerHeader className="text-start">
          <DrawerTitle>
            {intl.formatMessage({
              id: isGroup
                ? 'project.handover.actions.viewMaterialGroup'
                : 'project.handover.actions.viewMaterial',
            })}
          </DrawerTitle>
          <DrawerDescription>
            {intl.formatMessage({ id: 'project.handover.steps.senderItems' })}
          </DrawerDescription>
        </DrawerHeader>
        <div className="min-h-0 overflow-y-auto px-6 pb-6">
          {isGroup ? (
            <p className="border-b border-border pb-3 text-sm font-medium">
              {model} ·{' '}
              {intl.formatMessage(
                { id: 'project.handover.table.materialHandoverCount' },
                { count: items.length },
              )}
            </p>
          ) : null}
          <ul className="divide-y divide-border">
            {items.map((item) => {
              const values = [
                ...(!isGroup
                  ? [['project.materials.grouping.model', model]]
                  : []),
                ['project.materials.fields.serialNumber', item.serialNumber],
                [
                  'project.handover.fields.condition',
                  intl.formatMessage({
                    id: `project.materials.condition.${item.senderCondition}`,
                  }),
                ],
                ['project.handover.fields.note', item.senderNote],
              ];
              return (
                <li key={item.materialId} className="space-y-3 py-4">
                  <MaterialIdentity
                    name={item.materialName}
                    code={item.materialCode}
                  />
                  <dl className="divide-y divide-border text-sm">
                    {values.map(([label, value]) => (
                      <div
                        key={label}
                        className="grid grid-cols-[minmax(8rem,1fr)_2fr] gap-4 py-3"
                      >
                        <dt className="text-muted-foreground">
                          {intl.formatMessage({ id: label ?? '' })}
                        </dt>
                        <dd className="min-w-0 break-words whitespace-pre-wrap">
                          {value || '—'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </li>
              );
            })}
          </ul>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
