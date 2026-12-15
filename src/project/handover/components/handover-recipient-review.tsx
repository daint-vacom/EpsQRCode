import { useState } from 'react';
import { useIntl } from 'react-intl';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { OptionSelect } from '@/components/ui/option-select';
import { Textarea } from '@/components/ui/textarea';
import { MaterialIdentity } from '@/components/material-identity';
import type { HandoverItem, HandoverItemInput } from '../model/handover';

export interface HandoverRecipientResult extends HandoverItemInput {
  received: boolean;
}

export function HandoverRecipientReview({
  items,
  results,
  editable,
  warehouse,
  onChange,
}: {
  items: HandoverItem[];
  results: ReadonlyMap<string, HandoverRecipientResult>;
  editable: boolean;
  warehouse: boolean;
  onChange: (result: HandoverRecipientResult) => void;
}) {
  const intl = useIntl();
  const [frozenOrder, setFrozenOrder] = useState<ReadonlyMap<
    string,
    number
  > | null>(null);
  const conditionLabel = (condition: HandoverItemInput['condition']) =>
    intl.formatMessage({ id: `project.handover.condition.${condition}` });
  const conditionOptions = (['good', 'damaged'] as const).map((condition) => ({
    value: condition,
    label: conditionLabel(condition),
  }));
  const rows = items.map((item) => {
    const result = results.get(item.materialId) ?? {
      materialId: item.materialId,
      condition: item.condition,
      note: item.note ?? '',
      received: item.receiverOutcome !== 'not_received',
    };
    return {
      item,
      result,
      changed:
        !result.received ||
        result.condition !== item.senderCondition ||
        result.note.trim() !== (item.senderNote ?? '').trim(),
    };
  });
  rows.sort((left, right) =>
    frozenOrder
      ? (frozenOrder.get(left.item.id) ?? rows.length) -
        (frozenOrder.get(right.item.id) ?? rows.length)
      : Number(right.changed) - Number(left.changed),
  );

  if (!rows.length) {
    return (
      <p className="p-6 text-center text-sm text-muted-foreground">
        {intl.formatMessage({ id: 'project.handover.empty.editorItems' })}
      </p>
    );
  }

  return (
    <ul className="divide-y divide-border">
      {rows.map(({ item, result, changed }) => (
        <li
          key={item.id}
          className="grid min-w-0 items-start gap-4 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]"
        >
          <div className="min-w-0 space-y-2">
            <MaterialIdentity
              name={item.materialName}
              code={item.materialCode}
            />
            <Badge
              variant={changed ? 'warning' : 'secondary'}
              appearance="light"
            >
              {intl.formatMessage({
                id: changed
                  ? 'project.handover.review.adjusted'
                  : 'project.handover.review.unchanged',
              })}
            </Badge>
          </div>
          <div className="min-w-0 space-y-1 text-sm">
            <p className="font-medium">
              {intl.formatMessage({ id: 'project.handover.fields.sender' })}
            </p>
            <p>{conditionLabel(item.senderCondition)}</p>
            <p className="break-words whitespace-pre-wrap text-muted-foreground">
              {item.senderNote || '—'}
            </p>
          </div>
          <div className="min-w-0 space-y-2 text-sm">
            <p className="font-medium">
              {intl.formatMessage({ id: 'project.handover.fields.recipient' })}
            </p>
            {editable ? (
              <>
                {warehouse ? (
                  <label className="flex items-center gap-2">
                    <Checkbox
                      checked={result.received}
                      onCheckedChange={(checked) =>
                        onChange({ ...result, received: checked === true })
                      }
                    />
                    {intl.formatMessage({
                      id: 'project.handover.fields.itemReceived',
                    })}
                  </label>
                ) : null}
                <OptionSelect
                  disabled={!result.received}
                  value={result.condition}
                  options={conditionOptions}
                  searchable={false}
                  onChange={(value) => {
                    if (value === 'good' || value === 'damaged')
                      onChange({ ...result, condition: value });
                  }}
                />
                <Textarea
                  disabled={!result.received}
                  rows={1}
                  aria-label={`${intl.formatMessage({ id: 'project.handover.fields.note' })} ${item.materialCode}`}
                  value={result.note}
                  onFocus={() =>
                    setFrozenOrder(
                      new Map(rows.map((row, index) => [row.item.id, index])),
                    )
                  }
                  onBlur={() => setFrozenOrder(null)}
                  onChange={(event) =>
                    onChange({ ...result, note: event.target.value })
                  }
                />
              </>
            ) : result.received ? (
              <>
                <p>{conditionLabel(result.condition)}</p>
                <p className="break-words whitespace-pre-wrap text-muted-foreground">
                  {result.note || '—'}
                </p>
              </>
            ) : (
              <Badge variant="destructive" appearance="light">
                {intl.formatMessage({
                  id: 'project.handover.receiptOutcome.not_received',
                })}
              </Badge>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
