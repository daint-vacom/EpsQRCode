import { Fragment, useState } from 'react';
import { MaterialConditionSelect } from '@/project/materials/components/material-condition-select';
import {
  MaterialConditionBadge,
  MaterialConditionCountBadges,
} from '@/project/materials/components/material-value-badges';
import { Power, QrCode, Smartphone } from 'lucide-react';
import { useIntl } from 'react-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { OptionSelect } from '@/components/ui/option-select';
import { TableCell, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { MaterialIdentity } from '@/components/material-identity';
import type { HandoverItem, HandoverItemInput } from '../model/handover';
import { HandoverGroupRow } from './handover-group-row';
import { HandoverGroupedTable } from './handover-grouped-table';
import { HandoverPartyDialogShell } from './handover-party-dialog-shell.generated';

export interface HandoverRecipientResult extends HandoverItemInput {
  received: boolean;
  onwardRecipientPartyId: string | null;
}

export interface HandoverRecipientOption {
  id: string;
  label: string;
}

export function HandoverRecipientReview({
  items,
  results,
  editable,
  warehouse,
  type,
  recipientOptions = [],
  originalRecipientPartyId = null,
  originalRecipientLabel = '',
  modelImageUrlsByMaterialId,
  materialImageUrlsById,
  verifiedMaterialIds,
  onScanQr,
  onScanWithPhone,
  remoteScanActive = false,
  remoteScanCount = 0,
  onEndRemoteScan,
  onChange,
}: {
  items: HandoverItem[];
  results: ReadonlyMap<string, HandoverRecipientResult>;
  editable: boolean;
  warehouse: boolean;
  type: 'transfer' | 'loan' | 'return';
  recipientOptions?: HandoverRecipientOption[];
  originalRecipientPartyId?: string | null;
  originalRecipientLabel?: string;
  modelImageUrlsByMaterialId?: ReadonlyMap<string, string | null>;
  materialImageUrlsById?: ReadonlyMap<string, string | null>;
  verifiedMaterialIds?: ReadonlySet<string>;
  onScanQr?: () => void;
  onScanWithPhone?: () => void;
  remoteScanActive?: boolean;
  remoteScanCount?: number;
  onEndRemoteScan?: () => void;
  onChange: (result: HandoverRecipientResult) => void;
}) {
  const intl = useIntl();
  const [expandedGroups, setExpandedGroups] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [selectedForSplit, setSelectedForSplit] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [partyDialogGroupId, setPartyDialogGroupId] = useState<string | null>(
    null,
  );
  const rows = items.map((item) => {
    const result = results.get(item.materialId) ?? {
      materialId: item.materialId,
      groupId: item.receiverGroupId || item.senderGroupId,
      condition: item.condition,
      note: item.note ?? '',
      received: item.receiverOutcome !== 'not_received',
      onwardRecipientPartyId: item.onwardRecipientPartyId ?? null,
    };
    const changed =
      !result.received ||
      result.condition !== item.senderCondition ||
      result.note.trim() !== (item.senderNote ?? '').trim();
    return {
      item,
      result,
      groupId: result.groupId || item.senderGroupId,
      changed,
    };
  });
  const groups = (() => {
    const map = new Map<string, typeof rows>();
    for (const row of rows) {
      const current = map.get(row.groupId) ?? [];
      current.push(row);
      map.set(row.groupId, current);
    }
    return [...map.entries()];
  })();
  const options = [
    ...(originalRecipientPartyId
      ? [
          {
            value: originalRecipientPartyId,
            label: originalRecipientLabel || originalRecipientPartyId,
          },
        ]
      : []),
    ...recipientOptions
      .filter((option) => option.id !== originalRecipientPartyId)
      .map((option) => ({ value: option.id, label: option.label })),
  ];
  const splitSelected = () => {
    const sourceGroups = new Map<string, string>();
    for (const { item, result, groupId } of rows) {
      if (!selectedForSplit.has(item.materialId)) continue;
      let nextGroupId = sourceGroups.get(groupId);
      if (!nextGroupId) {
        nextGroupId = crypto.randomUUID();
        sourceGroups.set(groupId, nextGroupId);
      }
      onChange({ ...result, groupId: nextGroupId });
    }
    setSelectedForSplit(new Set());
  };
  const setGroupRecipient = (groupId: string, partyId: string) => {
    const recipientId = partyId === originalRecipientPartyId ? null : partyId;
    for (const row of rows) {
      if (row.groupId === groupId)
        onChange({ ...row.result, onwardRecipientPartyId: recipientId });
    }
  };
  const expanded = (groupId: string) => expandedGroups.has(groupId);
  const verifiedCount = verifiedMaterialIds
    ? items.filter((item) => verifiedMaterialIds.has(item.materialId)).length
    : 0;
  const showScanToolbar =
    editable && (Boolean(onScanQr) || Boolean(onScanWithPhone));
  const showProgressBar =
    showScanToolbar || (verifiedMaterialIds && verifiedCount > 0);

  if (!rows.length) {
    return (
      <p className="p-6 text-center text-sm text-muted-foreground">
        {intl.formatMessage({ id: 'project.handover.empty.editorItems' })}
      </p>
    );
  }

  return (
    <div className="min-w-0">
      {showProgressBar || (editable && selectedForSplit.size > 0) ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <div className="flex items-center gap-2">
            {showProgressBar ? (
              <Badge
                variant={
                  verifiedCount === items.length && items.length > 0
                    ? 'success'
                    : 'secondary'
                }
                appearance="light"
              >
                {intl.formatMessage(
                  { id: 'project.handover.qr.review.progress' },
                  { verified: verifiedCount, total: items.length },
                )}
              </Badge>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {editable && selectedForSplit.size > 0 ? (
              <Button type="button" variant="secondary" onClick={splitSelected}>
                {intl.formatMessage({
                  id: 'project.handover.actions.splitGroup',
                })}
              </Button>
            ) : null}
            {showScanToolbar && onScanQr ? (
              <Button type="button" variant="outline" onClick={onScanQr}>
                <QrCode />
                {intl.formatMessage({
                  id: 'project.handover.qr.actions.verifyByQr',
                })}
              </Button>
            ) : null}
            {showScanToolbar && onScanWithPhone ? (
              remoteScanActive ? (
                <div className="flex items-center gap-1.5">
                  <Badge variant="info" appearance="light">
                    {intl.formatMessage(
                      { id: 'project.handover.qr.remote.connectedBadge' },
                      { count: remoteScanCount },
                    )}
                  </Badge>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onScanWithPhone}
                  >
                    <Smartphone />
                    {intl.formatMessage({
                      id: 'project.handover.qr.actions.showPairingQr',
                    })}
                  </Button>
                  {onEndRemoteScan ? (
                    <Button
                      type="button"
                      variant="destructive"
                      appearance="ghost"
                      mode="icon"
                      aria-label={intl.formatMessage({
                        id: 'project.handover.qr.actions.endRemoteSession',
                      })}
                      onClick={onEndRemoteScan}
                    >
                      <Power />
                    </Button>
                  ) : null}
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  onClick={onScanWithPhone}
                >
                  <Smartphone />
                  {intl.formatMessage({
                    id: 'project.handover.qr.actions.scanWithPhone',
                  })}
                </Button>
              )
            ) : null}
          </div>
        </div>
      ) : null}
      <HandoverGroupedTable
        actionsHeader={intl.formatMessage({
          id: 'project.handover.fields.finalRecipient',
        })}
        noteLast
      >
        {groups.map(([groupId, groupRows], groupIndex) => {
          const first = groupRows[0];
          const allSame = (select: (row: (typeof rows)[number]) => string) =>
            groupRows.every((row) => select(row) === select(first));
          const conditionCounts = groupRows.reduce(
            (counts, row) => {
              counts[row.result.condition] += 1;
              return counts;
            },
            { good: 0, damaged: 0 },
          );
          const finalRecipientId =
            first.result.onwardRecipientPartyId ??
            originalRecipientPartyId ??
            '';
          const finalRecipientName =
            (finalRecipientId === originalRecipientPartyId
              ? originalRecipientLabel
              : recipientOptions.find(
                  (option) => option.id === finalRecipientId,
                )?.label) ||
            first.item.onwardRecipientPartyName ||
            finalRecipientId ||
            '—';
          const canChangeRecipient =
            editable && type !== 'loan' && recipientOptions.length > 0;
          const isOpen = expanded(groupId);
          return (
            <Fragment key={groupId}>
              <HandoverGroupRow
                key={`group-${groupId}`}
                number={groupIndex + 1}
                expanded={isOpen}
                onToggle={() =>
                  setExpandedGroups((current) => {
                    const next = new Set(current);
                    if (next.has(groupId)) next.delete(groupId);
                    else next.add(groupId);
                    return next;
                  })
                }
                identity={
                  <MaterialIdentity
                    name={first.item.modelName}
                    code={first.item.modelCode}
                    imageUrl={modelImageUrlsByMaterialId?.get(
                      first.item.materialId,
                    )}
                  />
                }
                quantity={intl.formatNumber(groupRows.length)}
                condition={
                  <MaterialConditionCountBadges counts={conditionCounts} />
                }
                note={
                  allSame((row) => row.result.note)
                    ? first.result.note || ''
                    : '…'
                }
                hasActions
                recipientReviewLayout
                actions={
                  <div className="flex min-w-[20rem] items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-sm text-foreground">
                      {finalRecipientName}
                    </span>
                    {canChangeRecipient ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={(event) => {
                          event.stopPropagation();
                          setPartyDialogGroupId(groupId);
                        }}
                      >
                        {intl.formatMessage({
                          id: 'project.handover.actions.changeFinalRecipient',
                        })}
                      </Button>
                    ) : null}
                  </div>
                }
              />
              {isOpen
                ? groupRows.map(({ item, result, changed }, childIndex) => (
                    <TableRow key={item.id} hoverable={false}>
                      <TableCell className="px-4 py-2 text-muted-foreground">{`${groupIndex + 1}.${childIndex + 1}`}</TableCell>
                      <TableCell className="px-4 py-2">
                        <div className="flex min-w-0 items-center gap-2 ps-6">
                          {editable ? (
                            <Checkbox
                              className="shrink-0"
                              checked={selectedForSplit.has(item.materialId)}
                              aria-label={intl.formatMessage({
                                id: 'project.handover.actions.selectItemForSplit',
                              })}
                              onCheckedChange={(checked) =>
                                setSelectedForSplit((current) => {
                                  const next = new Set(current);
                                  if (checked === true)
                                    next.add(item.materialId);
                                  else next.delete(item.materialId);
                                  return next;
                                })
                              }
                            />
                          ) : null}
                          <div className="min-w-0">
                            <MaterialIdentity
                              name={item.materialName}
                              code={item.materialCode}
                              imageUrl={materialImageUrlsById?.get(
                                item.materialId,
                              )}
                            />
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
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
                              {verifiedMaterialIds?.has(item.materialId) ? (
                                <Badge variant="success" appearance="light">
                                  {intl.formatMessage({
                                    id: 'project.handover.qr.review.verifiedBadge',
                                  })}
                                </Badge>
                              ) : null}
                            </div>
                            {item.senderNote ? (
                              <p className="mt-1 break-words whitespace-pre-wrap text-xs text-muted-foreground">
                                {item.senderNote}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-2">1</TableCell>
                      <TableCell className="w-48 px-4 py-2">
                        {editable ? (
                          <MaterialConditionSelect
                            disabled={!result.received}
                            value={result.condition}
                            onChange={(condition) => {
                              if (condition) onChange({ ...result, condition });
                            }}
                          />
                        ) : (
                          <MaterialConditionBadge value={result.condition} />
                        )}
                      </TableCell>
                      <TableCell className="w-80 min-w-80 px-3 py-2">
                        {warehouse && editable ? (
                          <div className="flex items-center gap-2">
                            <Checkbox
                              id={`handover-received-${item.id}`}
                              checked={result.received}
                              aria-label={intl.formatMessage({
                                id: 'project.handover.fields.itemReceived',
                              })}
                              onCheckedChange={(checked) =>
                                onChange({
                                  ...result,
                                  received: checked === true,
                                })
                              }
                            />
                            <Label
                              htmlFor={`handover-received-${item.id}`}
                              className="cursor-pointer"
                            >
                              {intl.formatMessage({
                                id: 'project.handover.fields.keepAtRecipient',
                              })}
                            </Label>
                          </div>
                        ) : null}
                        {!(warehouse && editable) &&
                          (result.received ? (
                            intl.formatMessage({
                              id: 'project.handover.fields.keepAtRecipient',
                            })
                          ) : (
                            <Badge variant="destructive" appearance="light">
                              {intl.formatMessage({
                                id: 'project.handover.receiptOutcome.not_received',
                              })}
                            </Badge>
                          ))}
                      </TableCell>
                      <TableCell className="min-w-72 px-4 py-2">
                        {editable ? (
                          <Textarea
                            disabled={!result.received}
                            rows={1}
                            aria-label={`${intl.formatMessage({ id: 'project.handover.fields.note' })} ${item.materialCode}`}
                            value={result.note}
                            onChange={(event) =>
                              onChange({ ...result, note: event.target.value })
                            }
                          />
                        ) : (
                          result.note || '—'
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                : null}
            </Fragment>
          );
        })}
      </HandoverGroupedTable>
      {partyDialogGroupId !== null ? (
        <HandoverFinalRecipientDialog
          open
          onOpenChange={(open) => {
            if (!open) setPartyDialogGroupId(null);
          }}
          options={options}
          initialPartyId={
            groups.find(([groupId]) => groupId === partyDialogGroupId)?.[1][0]
              ?.result.onwardRecipientPartyId ??
            originalRecipientPartyId ??
            ''
          }
          onConfirm={(partyId) => {
            setGroupRecipient(partyDialogGroupId, partyId);
            setPartyDialogGroupId(null);
          }}
        />
      ) : null}
    </div>
  );
}

function HandoverFinalRecipientDialog({
  open,
  onOpenChange,
  options,
  initialPartyId,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  options: readonly { value: string; label: string }[];
  initialPartyId: string;
  onConfirm: (partyId: string) => void;
}) {
  const intl = useIntl();
  const [selectedPartyId, setSelectedPartyId] = useState(initialPartyId);
  const canConfirm = options.some((option) => option.value === selectedPartyId);

  return (
    <HandoverPartyDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={intl.formatMessage({
        id: 'project.handover.dialogs.selectFinalRecipientTitle',
      })}
      saveLabel={intl.formatMessage({
        id: 'project.handover.dialogs.selectFinalRecipientConfirm',
      })}
      isInvalid={!canConfirm}
      onSave={() => {
        if (canConfirm) onConfirm(selectedPartyId);
      }}
    >
      <div className="space-y-2">
        <Label variant="primary">
          {intl.formatMessage({ id: 'project.handover.fields.finalRecipient' })}
        </Label>
        <OptionSelect
          ariaLabel={intl.formatMessage({
            id: 'project.handover.fields.finalRecipient',
          })}
          value={selectedPartyId}
          onChange={setSelectedPartyId}
          options={[...options]}
          searchable
          placeholder={intl.formatMessage({
            id: 'project.handover.partyDialog.selectParty',
          })}
        />
      </div>
    </HandoverPartyDialogShell>
  );
}
