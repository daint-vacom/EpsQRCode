import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { ROUTES } from '@/constants/routes';
import { getEpsSignedFileUrl } from '@/features/eps/api/eps-api-client';
import {
  useCustodiansQuery,
  useHandoverCounterpartyOptionsQuery,
} from '@/project/custodians/hooks/use-custodians';
import { HandoverRecipientReview } from '@/project/handover/components/handover-recipient-review';
import type { HandoverRecipientResult } from '@/project/handover/components/handover-recipient-review';
import { HandoverSignatureInfoRow } from '@/project/handover/components/handover-signature-info-row';
import { useMaterialsByIdsQuery } from '@/project/materials/hooks/use-materials';
import { MATERIAL_PERMISSION_CODES } from '@/project/materials/model/material-permissions';
import type { ParsedMaterialScanInput } from '@/project/materials/utils/material-qr';
import { MATERIAL_RECEIPT_PERMISSION_CODES } from '@/project/receipts/model/material-receipt';
import { Boxes, CircleCheck, Pencil, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useIntl } from 'react-intl';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { getApiErrorMessage } from '@/lib/errors';
import { navigateBackOrFallback } from '@/lib/navigation';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ErrorState } from '@/components/ui/error-state';
import { PageLoading } from '@/components/ui/loading';
import {
  Stepper,
  StepperContent,
  StepperIndicator,
  StepperItem,
  StepperNav,
  StepperSeparator,
  StepperTitle,
  StepperTrigger,
} from '@/components/ui/stepper';
import { Textarea } from '@/components/ui/textarea';
import { useDetailEntryLayoutHeader } from '@/components/layouts/detail-entry-layout';
import type { HandoverQrScanEvent } from '../api/handover-qr-scan.api';
import type { HandoverQrScanFeedback } from '../components/handover-qr-camera-scanner';
import { HandoverQrScannerDialog } from '../components/handover-qr-scanner-dialog';
import { HandoverRemoteScanDialog } from '../components/handover-remote-scan-dialog';
import { HandoverDetailLayout } from '../detail/handover-detail-layout.generated';
import { useHandoverRemoteScanSession } from '../hooks/use-handover-remote-scan-session';
import {
  useCompleteHandoverOfflineMutation,
  useHandoverActionMutation,
  useHandoverHistoryQuery,
  useHandoverQuery,
  useWarehouseHandoverActionMutation,
} from '../hooks/use-handovers';
import type { HandoverAction, HandoverDocument } from '../model/handover';
import { isExternalAllocation } from '../model/handover';
import { HANDOVER_PERMISSION_CODES } from '../model/handover-permissions';

type ReasonAction = 'reject' | 'cancel';
type PageAction = HandoverAction | 'approve';
const EMPTY_ITEMS: HandoverDocument['items'] = [];
const EMPTY_REVIEW = new Map<string, HandoverRecipientResult>();
const EMPTY_VERIFIED_IDS: ReadonlySet<string> = new Set();

export function HandoverDetailPage({
  actionsOnly = false,
  approvalActionsTargetRef,
  recipientReviewTarget,
  pendingEditMode = false,
  isPendingEditSaving = false,
  onStartPendingEdit,
  onCancelPendingEdit,
  onSavePendingEdit,
}: {
  actionsOnly?: boolean;
  approvalActionsTargetRef?: RefObject<HTMLDivElement | null>;
  recipientReviewTarget?: HTMLDivElement | null;
  pendingEditMode?: boolean;
  isPendingEditSaving?: boolean;
  onStartPendingEdit?: () => void;
  onCancelPendingEdit?: () => void;
  onSavePendingEdit?: () => void;
}) {
  const intl = useIntl();
  const navigate = useNavigate();
  const { id = '' } = useParams<{ id: string }>();
  const { userId, user, hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();
  const canView = hasPermission(HANDOVER_PERMISSION_CODES.view);
  const canManage = hasPermission(HANDOVER_PERMISSION_CODES.manage);
  const canViewReceipt =
    hasPermission(MATERIAL_RECEIPT_PERMISSION_CODES.view) ||
    hasPermission(MATERIAL_RECEIPT_PERMISSION_CODES.manage);
  const canViewMaterials = hasPermission(MATERIAL_PERMISSION_CODES.view);
  const canViewDocument = canView || canManage || canViewReceipt;
  const query = useHandoverQuery(id, isPermissionsPending || canViewDocument);
  const historyQuery = useHandoverHistoryQuery(
    id,
    isPermissionsPending || canViewDocument,
  );
  const custodiansQuery = useCustodiansQuery(
    true,
    isPermissionsPending || canViewDocument,
  );
  const mutation = useHandoverActionMutation();
  const offlineMutation = useCompleteHandoverOfflineMutation();
  const warehouseMutation = useWarehouseHandoverActionMutation();
  const { mutateAsync: mutateHandoverAction } = mutation;
  const isActionPending =
    mutation.isPending ||
    warehouseMutation.isPending ||
    offlineMutation.isPending;
  const [reasonAction, setReasonAction] = useState<ReasonAction | null>(null);
  const [reason, setReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [offlineConfirmOpen, setOfflineConfirmOpen] = useState(false);
  const [approvalActionsTarget, setApprovalActionsTarget] =
    useState<HTMLDivElement | null>(null);
  const [activeStep, setActiveStep] = useState(1);
  const [reviewDraft, setReviewDraft] = useState<{
    revision: string;
    results: Map<string, HandoverRecipientResult>;
  } | null>(null);
  const [verifiedDraft, setVerifiedDraft] = useState<{
    revision: string;
    ids: Set<string>;
  } | null>(null);
  const [receiverQrOpen, setReceiverQrOpen] = useState(false);
  const document = query.data;
  const onwardOptionsQuery = useHandoverCounterpartyOptionsQuery(
    document?.recipientParty.id ?? '',
    Boolean(
      document &&
      document.type !== 'loan' &&
      document.recipientCanRepresent &&
      canManage &&
      document.status === 'pending',
    ),
  );
  const custodianList = custodiansQuery.data ?? [];
  const senderParty = custodianList.find(
    (party) => party.id === document?.senderParty.id,
  );
  const recipientParty = custodianList.find(
    (party) => party.id === document?.recipientParty.id,
  );
  const isSender = Boolean(
    userId && (senderParty?.canRepresent || document?.senderCanRepresent),
  );
  const isReceiver = Boolean(
    userId &&
    document?.recipientParty.type !== 'other' &&
    !document?.recipientParty.isHandoverCustom &&
    (recipientParty?.canRepresent || document?.recipientCanRepresent),
  );
  const externalAllocation = Boolean(
    document && isExternalAllocation(document),
  );
  // ADMIN lập, gửi, hủy và hoàn tất phiếu này dù không đại diện kho.
  const adminRuns = externalAllocation && Boolean(user?.isAdmin);
  const actsAsSender = isSender || adminRuns;
  const items = document?.items ?? EMPTY_ITEMS;
  const itemMaterialIds = useMemo(
    () => [...new Set(items.map((item) => item.materialId))],
    [items],
  );
  const itemMaterialsQuery = useMaterialsByIdsQuery(
    itemMaterialIds,
    Boolean(document && canViewMaterials),
  );
  const modelImageUrlsByMaterialId = new Map<string, string | null>();
  const materialImageUrlsById = new Map<string, string | null>();
  for (const materialQuery of itemMaterialsQuery) {
    const material = materialQuery.data;
    if (!material) continue;
    const modelImageUrl =
      material.modelImages.find((image) => image.isCover)?.url ??
      material.modelImageUrl ??
      null;
    modelImageUrlsByMaterialId.set(material.id, modelImageUrl);
    materialImageUrlsById.set(
      material.id,
      material.images.find((image) => image.isCover)?.url ??
        (material.useModelImages ? modelImageUrl : null),
    );
  }
  const reviewRevision = `${document?.id ?? ''}:${document?.version ?? ''}`;
  const reviewResults =
    reviewDraft?.revision === reviewRevision
      ? reviewDraft.results
      : EMPTY_REVIEW;
  const effectiveReviewResults = items.map(
    (item) =>
      reviewResults.get(item.materialId) ?? {
        materialId: item.materialId,
        groupId: item.receiverGroupId || item.senderGroupId,
        condition: item.condition,
        note: item.note ?? '',
        received: item.receiverOutcome !== 'not_received',
        onwardRecipientPartyId: item.onwardRecipientPartyId ?? null,
      },
  );
  const onwardSummary = new Map<string, { recipient: string; count: number }>();
  for (const result of effectiveReviewResults) {
    if (!result.received) continue;
    const recipientId =
      result.onwardRecipientPartyId ?? document?.recipientParty.id ?? '';
    if (!recipientId || recipientId === document?.recipientParty.id) continue;
    const party = onwardOptionsQuery.data?.find(
      (option) => option.id === recipientId,
    );
    const current = onwardSummary.get(recipientId) ?? {
      recipient: party?.name ?? recipientId,
      count: 0,
    };
    current.count += 1;
    onwardSummary.set(recipientId, current);
  }
  const verifiedMaterialIds =
    verifiedDraft?.revision === reviewRevision
      ? verifiedDraft.ids
      : EMPTY_VERIFIED_IDS;
  const verifiedMaterialIdsRef = useRef(verifiedMaterialIds);
  verifiedMaterialIdsRef.current = verifiedMaterialIds;
  const updateReviewResult = (result: HandoverRecipientResult) => {
    setReviewDraft((current) => {
      const results = new Map(
        current?.revision === reviewRevision ? current.results : EMPTY_REVIEW,
      );
      results.set(result.materialId, result);
      return { revision: reviewRevision, results };
    });
  };
  const markMaterialsVerified = useCallback(
    (materialIds: readonly string[]) => {
      if (!materialIds.length) return;
      setVerifiedDraft((current) => {
        const ids = new Set(
          current?.revision === reviewRevision
            ? current.ids
            : EMPTY_VERIFIED_IDS,
        );
        materialIds.forEach((materialId) => ids.add(materialId));
        return { revision: reviewRevision, ids };
      });
      setReviewDraft((current) => {
        const results = new Map(
          current?.revision === reviewRevision ? current.results : EMPTY_REVIEW,
        );
        let changed = false;
        for (const materialId of materialIds) {
          const item = items.find((entry) => entry.materialId === materialId);
          if (!item) continue;
          const existing = results.get(materialId) ?? {
            materialId: item.materialId,
            groupId: item.receiverGroupId || item.senderGroupId,
            condition: item.condition,
            note: item.note ?? '',
            received: item.receiverOutcome !== 'not_received',
            onwardRecipientPartyId: item.onwardRecipientPartyId ?? null,
          };
          if (!existing.received) {
            results.set(materialId, { ...existing, received: true });
            changed = true;
          }
        }
        return changed ? { revision: reviewRevision, results } : current;
      });
    },
    [items, reviewRevision],
  );
  const handleReceiverScanInput = useCallback(
    async (input: ParsedMaterialScanInput): Promise<HandoverQrScanFeedback> => {
      const matched =
        input.kind === 'id'
          ? items.find((item) => item.materialId === input.materialId)
          : items.find(
              (item) =>
                item.materialCode.toLowerCase() === input.code.toLowerCase(),
            );

      if (!matched) {
        return {
          status: 'error',
          message:
            input.kind === 'code'
              ? intl.formatMessage(
                  { id: 'project.handover.qr.scanner.notInHandoverWithCode' },
                  { code: input.code },
                )
              : intl.formatMessage({
                  id: 'project.handover.qr.scanner.notInHandover',
                }),
          materialCode: input.kind === 'code' ? input.code : undefined,
        };
      }

      if (verifiedMaterialIdsRef.current.has(matched.materialId)) {
        return {
          status: 'duplicate',
          message: intl.formatMessage(
            { id: 'project.handover.qr.scanner.alreadyVerified' },
            { code: matched.materialCode },
          ),
          materialCode: matched.materialCode,
          materialName: matched.materialName,
        };
      }

      markMaterialsVerified([matched.materialId]);
      return {
        status: 'success',
        message: intl.formatMessage(
          { id: 'project.handover.qr.scanner.verified' },
          { code: matched.materialCode, name: matched.materialName },
        ),
        materialCode: matched.materialCode,
        materialName: matched.materialName,
      };
    },
    [intl, items, markMaterialsVerified],
  );
  const handleReceiverRemoteEvents = useCallback(
    (events: HandoverQrScanEvent[]) => {
      const newlyVerified: string[] = [];
      let lastVerifiedCode = '';
      for (const event of events) {
        if (!event.accepted) {
          continue;
        }
        if (!items.some((item) => item.materialId === event.materialId))
          continue;
        if (verifiedMaterialIdsRef.current.has(event.materialId)) {
          continue;
        }
        newlyVerified.push(event.materialId);
        lastVerifiedCode = event.materialCode ?? '';
      }
      if (!newlyVerified.length) return;
      markMaterialsVerified(newlyVerified);
      if (newlyVerified.length === 1 && lastVerifiedCode) {
        const matched = items.find(
          (item) => item.materialId === newlyVerified[0],
        );
        toast.success(
          intl.formatMessage(
            { id: 'project.handover.qr.scanner.verified' },
            {
              code: lastVerifiedCode,
              name: matched?.materialName ?? '',
            },
          ),
        );
      } else {
        toast.success(
          intl.formatMessage(
            { id: 'project.handover.qr.remote.syncedCount' },
            { count: newlyVerified.length },
          ),
        );
      }
    },
    [intl, items, markMaterialsVerified],
  );
  const verifiedMaterialIdsArray = useMemo(
    () => [...verifiedMaterialIds],
    [verifiedMaterialIds],
  );
  const receiverRemoteSession = useHandoverRemoteScanSession({
    mode: 'receiver_verify',
    handoverId: document?.id ?? null,
    context: {
      handoverCode: document?.code ?? null,
    },
    existingMaterialIds: verifiedMaterialIdsArray,
    onRemoteEvents: handleReceiverRemoteEvents,
  });
  const isWarehouseHandover = Boolean(document && document.mode !== 'standard');
  const hasOtherParty = Boolean(
    document &&
    (document.senderParty.type === 'other' ||
      document.senderParty.isHandoverCustom ||
      document.recipientParty.type === 'other' ||
      document.recipientParty.isHandoverCustom),
  );
  const isHandoverCreator = Boolean(userId && document?.createdBy === userId);
  const currentHistory = historyQuery.data ?? [];
  const lastEditIndex = currentHistory
    .map((entry) => entry.action)
    .lastIndexOf('updated');
  const currentHistoryAfterEdit =
    lastEditIndex >= 0
      ? currentHistory.slice(lastEditIndex + 1)
      : currentHistory;
  const warehouseApproved = currentHistoryAfterEdit.some(
    (entry) => entry.action === 'warehouse_approved',
  );
  const senderSigned = Boolean(
    document &&
    ((document.mode === 'warehouse_request' && warehouseApproved) ||
      (document.status === 'pending' &&
        document.mode !== 'warehouse_request') ||
      document.status === 'completed' ||
      document.status === 'rejected'),
  );
  const recipientSigned = Boolean(
    document &&
    ((document.status === 'completed' &&
      (document.mode !== 'standard' || document.recipientHasQrAccount) &&
      !externalAllocation) ||
      (document.mode === 'warehouse_request' &&
        (currentHistoryAfterEdit.some((entry) => entry.action === 'sent') ||
          document.status === 'pending' ||
          document.status === 'rejected'))),
  );
  const canEditOrSend = Boolean(
    canManage &&
    document?.status === 'draft' &&
    (document.mode === 'warehouse_request' ? isReceiver : actsAsSender),
  );
  const canEditPending = Boolean(
    canManage &&
    document?.status === 'pending' &&
    (document.mode === 'warehouse_request' ? isReceiver : actsAsSender),
  );
  const canCancel = Boolean(
    canManage &&
    document &&
    (isWarehouseHandover
      ? (document.mode === 'warehouse_request' &&
          document.status === 'draft' &&
          isReceiver) ||
        (document.mode === 'warehouse_allocation' &&
          document.status === 'draft' &&
          actsAsSender) ||
        (document.status === 'pending' &&
          actsAsSender &&
          (document.mode !== 'warehouse_request' || warehouseApproved))
      : isSender && ['draft', 'pending'].includes(document.status)),
  );
  const canConfirm = Boolean(
    canManage &&
    !externalAllocation &&
    document?.status === 'pending' &&
    (document.mode !== 'warehouse_request' || warehouseApproved) &&
    (hasOtherParty
      ? isHandoverCreator && (isSender || isReceiver)
      : isReceiver),
  );
  const canReject = Boolean(
    canManage &&
    !externalAllocation &&
    document?.status === 'pending' &&
    (document.mode === 'warehouse_request'
      ? warehouseApproved
        ? isReceiver
        : isSender
      : hasOtherParty
        ? isHandoverCreator && (isSender || isReceiver)
        : isReceiver),
  );
  const canCompleteOffline = Boolean(
    canManage &&
    document?.status === 'pending' &&
    (adminRuns ||
      (isSender &&
        document.mode === 'standard' &&
        document.recipientHasQrAccount === false &&
        !hasOtherParty &&
        !isReceiver)),
  );
  const canCreateReverse = Boolean(
    canManage &&
    isSender &&
    document?.mode === 'standard' &&
    document.status === 'completed' &&
    (document.recipientParty.type === 'other' ||
      document.recipientParty.isHandoverCustom) &&
    ['transfer', 'loan'].includes(document.type),
  );

  const runAction = useCallback(
    async (action: PageAction, note?: string) => {
      if (!document) return;
      const receiverResults =
        action === 'confirm'
          ? items.map(
              (item) =>
                reviewResults.get(item.materialId) ?? {
                  materialId: item.materialId,
                  groupId: item.receiverGroupId || item.senderGroupId,
                  condition: item.condition,
                  note: item.note ?? '',
                  received: item.receiverOutcome !== 'not_received',
                  onwardRecipientPartyId: item.onwardRecipientPartyId ?? null,
                },
            )
          : [];
      if (
        receiverResults.some(
          (item) =>
            item.received && item.condition === 'damaged' && !item.note.trim(),
        )
      ) {
        toast.error(
          intl.formatMessage({
            id: 'project.handover.review.damageNoteRequired',
          }),
        );
        return;
      }
      try {
        if (action === 'confirm') {
          await mutateHandoverAction({
            id: document.id,
            action,
            expectedVersion: document.version,
            note,
            itemResults: receiverResults.map(({ received, ...result }) => ({
              ...result,
              outcome: received
                ? ('received' as const)
                : ('not_received' as const),
              onwardRecipientPartyId:
                !received || document.type === 'loan'
                  ? null
                  : result.onwardRecipientPartyId,
            })),
          });
        } else if (document.mode === 'standard') {
          if (action === 'approve') return;
          await mutateHandoverAction({
            id: document.id,
            action,
            expectedVersion: document.version,
            note,
          });
        } else {
          await warehouseMutation.mutateAsync({
            id: document.id,
            action,
            expectedVersion: document.version,
            note,
          });
        }
        const key = `project.handover.toasts.${action === 'send' ? 'sent' : action === 'confirm' ? 'confirmed' : action === 'approve' ? 'warehouseApproved' : action === 'reject' ? 'rejected' : 'cancelled'}`;
        toast.success(intl.formatMessage({ id: key }));
        setReasonAction(null);
        setReason('');
        setConfirmOpen(false);
      } catch (error) {
        toast.error(getApiErrorMessage(error));
      }
    },
    [
      document,
      intl,
      mutateHandoverAction,
      items,
      reviewResults,
      warehouseMutation,
    ],
  );

  const completeOffline = useCallback(async () => {
    if (!document) return;
    try {
      await offlineMutation.mutateAsync({
        id: document.id,
        expectedVersion: document.version,
      });
      toast.success(
        intl.formatMessage({
          id: 'project.handover.toasts.confirmedOffline',
        }),
      );
      setOfflineConfirmOpen(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    }
  }, [document, intl, offlineMutation]);

  const openAttachment = async (fileId: string) => {
    const targetWindow = window.open('', '_blank');
    if (!targetWindow) {
      toast.error(
        intl.formatMessage({ id: 'project.handover.errors.popupBlocked' }),
      );
      return;
    }
    targetWindow.opener = null;
    try {
      targetWindow.location.href = await getEpsSignedFileUrl(fileId);
    } catch (error) {
      targetWindow.close();
      toast.error(getApiErrorMessage(error));
    }
  };

  const headerActions = useMemo(
    () =>
      document ? (
        <div className="flex flex-wrap gap-2">
          {pendingEditMode ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="md"
                disabled={isPendingEditSaving}
                onClick={onCancelPendingEdit}
              >
                {intl.formatMessage({
                  id: 'project.handover.actions.cancelEdit',
                })}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="md"
                loading={isPendingEditSaving}
                loadingText={intl.formatMessage({
                  id: 'project.handover.labels.saving',
                })}
                onClick={onSavePendingEdit}
              >
                {intl.formatMessage({
                  id: 'project.handover.actions.saveEdit',
                })}
              </Button>
            </>
          ) : (
            <>
              {canEditPending && onStartPendingEdit ? (
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={isActionPending}
                  onClick={onStartPendingEdit}
                >
                  <Pencil className="size-4" />
                  {intl.formatMessage({
                    id: 'project.handover.actions.editDocument',
                  })}
                </Button>
              ) : null}
              {canEditOrSend ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={() =>
                      navigate(ROUTES.PROJECT.HANDOVER_EDIT.replace(':id', id))
                    }
                  >
                    <Pencil className="size-4" />
                    {intl.formatMessage({
                      id: 'project.handover.actions.edit',
                    })}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    disabled={isActionPending}
                    onClick={() => void runAction('send')}
                  >
                    <CircleCheck className="size-4" />
                    {intl.formatMessage({
                      id: 'project.handover.actions.send',
                    })}
                  </Button>
                </>
              ) : null}
              {document.mode === 'warehouse_request' &&
              document.status === 'pending' &&
              !historyQuery.isPending &&
              !warehouseApproved &&
              canManage &&
              isSender ? (
                <>
                  <Button
                    type="button"
                    variant="destructive"
                    appearance="light"
                    size="md"
                    onClick={() => {
                      setReasonAction('reject');
                      setReason('');
                    }}
                  >
                    {intl.formatMessage({
                      id: 'project.handover.actions.reject',
                    })}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    disabled={isActionPending}
                    onClick={() => void runAction('approve')}
                  >
                    {intl.formatMessage({
                      id: 'project.handover.actions.approveWarehouse',
                    })}
                  </Button>
                </>
              ) : null}
              {!actionsOnly && canReject ? (
                <Button
                  type="button"
                  variant="destructive"
                  appearance="light"
                  size="md"
                  onClick={() => {
                    setReasonAction('reject');
                    setReason('');
                  }}
                >
                  {intl.formatMessage({
                    id: 'project.handover.actions.reject',
                  })}
                </Button>
              ) : null}
              {!actionsOnly && canConfirm ? (
                <>
                  <Button
                    type="button"
                    variant="primary"
                    size="md"
                    onClick={() => {
                      setReviewDraft(null);
                      setConfirmOpen(true);
                    }}
                  >
                    <CircleCheck className="size-4" />
                    {intl.formatMessage({
                      id: 'project.handover.actions.confirm',
                    })}
                  </Button>
                </>
              ) : null}
              {canCompleteOffline ? (
                <Button
                  type="button"
                  variant="primary"
                  size="md"
                  disabled={isActionPending}
                  onClick={() => setOfflineConfirmOpen(true)}
                >
                  <CircleCheck className="size-4" />
                  {intl.formatMessage({
                    id: 'project.handover.actions.completeOffline',
                  })}
                </Button>
              ) : null}
              {canCreateReverse ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() =>
                    navigate(
                      `${ROUTES.PROJECT.HANDOVER_CREATE}?reverseFrom=${document.id}`,
                    )
                  }
                >
                  <Boxes className="size-4" />
                  {intl.formatMessage({
                    id:
                      document.type === 'loan'
                        ? 'project.handover.actions.createReverseReturn'
                        : 'project.handover.actions.createReverseTransfer',
                  })}
                </Button>
              ) : null}
              {canCancel ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="md"
                  onClick={() => {
                    setReasonAction('cancel');
                    setReason('');
                  }}
                >
                  <X className="size-4" />
                  {intl.formatMessage({
                    id: 'project.handover.actions.cancel',
                  })}
                </Button>
              ) : null}
            </>
          )}
        </div>
      ) : null,
    [
      canCancel,
      canEditOrSend,
      canEditPending,
      actionsOnly,
      canConfirm,
      canReject,
      canManage,
      document,
      id,
      intl,
      isSender,
      isActionPending,
      canCompleteOffline,
      canCreateReverse,
      historyQuery.isPending,
      warehouseApproved,
      navigate,
      runAction,
      pendingEditMode,
      isPendingEditSaving,
      onStartPendingEdit,
      onCancelPendingEdit,
      onSavePendingEdit,
    ],
  );
  const approvalActions = useMemo(
    () =>
      canReject || canConfirm ? (
        <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-border pt-4">
          {canReject ? (
            <Button
              type="button"
              variant="destructive"
              appearance="light"
              size="md"
              onClick={() => {
                setReasonAction('reject');
                setReason('');
              }}
            >
              {intl.formatMessage({ id: 'project.handover.actions.reject' })}
            </Button>
          ) : null}
          {canConfirm ? (
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => setConfirmOpen(true)}
            >
              <CircleCheck className="size-4" />
              {intl.formatMessage({ id: 'project.handover.actions.confirm' })}
            </Button>
          ) : null}
        </div>
      ) : null,
    [canConfirm, canReject, intl],
  );
  useEffect(() => {
    if (actionsOnly && approvalActionsTargetRef) {
      setApprovalActionsTarget(approvalActionsTargetRef.current);
    }
  }, [actionsOnly, approvalActionsTargetRef]);
  const header = useMemo(
    () => ({
      title: document?.code
        ? intl.formatMessage(
            { id: 'project.handover.page.titleWithCode' },
            { code: document.code },
          )
        : intl.formatMessage({ id: 'project.handover.page.detailTitle' }),
      icon: PROJECT_FEATURE_ICONS.handovers,
      showBackButton: true,
      backLabel: intl.formatMessage({ id: 'project.handover.actions.back' }),
      onBack: () => navigateBackOrFallback(navigate, ROUTES.PROJECT.HANDOVERS),
      actions: headerActions,
    }),
    [document?.code, headerActions, intl, navigate],
  );
  useDetailEntryLayoutHeader(
    header,
    !actionsOnly || document?.status !== 'draft',
  );

  if (isPermissionsPending)
    return (
      <PageLoading label={intl.formatMessage({ id: 'common.state.loading' })} />
    );
  if (!canViewDocument)
    return (
      <div className="p-4">
        <ErrorState
          title={intl.formatMessage({
            id: 'project.handover.errors.noViewPermission',
          })}
          description={intl.formatMessage({
            id: 'project.handover.errors.contactAdmin',
          })}
        />
      </div>
    );
  if (query.isPending)
    return (
      <PageLoading label={intl.formatMessage({ id: 'common.state.loading' })} />
    );
  if (query.isError || !document)
    return (
      <div className="p-4">
        <ErrorState
          title={intl.formatMessage({
            id: 'project.handover.errors.loadDetailTitle',
          })}
          description={getApiErrorMessage(query.error)}
          onRetry={() => void query.refetch()}
        />
      </div>
    );

  const typeLabel = intl.formatMessage({
    id: `project.handover.type.${document.type}`,
  });
  const statusLabel = intl.formatMessage({
    id: `project.handover.status.${document.status}`,
  });
  const profile = (
    <Card>
      <CardContent className="flex flex-col items-center p-6 text-center">
        <div className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Boxes className="size-7" />
        </div>
        <h2 className="mt-4 text-xl font-semibold">{document.code}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{typeLabel}</p>
        <div className="mt-5 w-full border-t border-border pt-4 text-left text-sm">
          <p className="text-muted-foreground">Bên giao</p>
          <p className="font-medium">{document.senderParty.name}</p>
          <p className="mt-3 text-muted-foreground">Bên nhận</p>
          <p className="font-medium">{document.recipientParty.name}</p>
          {document.recipientHasQrAccount === false ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {intl.formatMessage({
                id: 'project.handover.labels.receiverWithoutQrAccount',
              })}
            </p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
  const information = (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>Thông tin phiếu</CardTitle>
          <span className="rounded-md bg-muted px-2 py-1 text-xs font-medium">
            {statusLabel}
          </span>
        </div>
      </CardHeader>
      <CardContent className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <Info label="Ngày dự kiến" value={document.plannedDate ?? ''} />
        <Info label="Hạn trả" value={document.dueDate ?? ''} />
        <Info
          label="Đại diện bên giao"
          value={document.senderRepresentative?.displayName ?? ''}
        />
        <Info
          label="Đại diện bên nhận"
          value={document.recipientRepresentative?.displayName ?? ''}
        />
        <Info
          label="Ngày lập"
          value={document.createdAt.toLocaleString('vi-VN')}
        />
        <Info label="Ghi chú" value={document.note ?? ''} />
        {document.originHandoverId ? (
          <Link
            className="text-primary hover:underline"
            to={ROUTES.PROJECT.HANDOVER_DETAIL.replace(
              ':id',
              document.originHandoverId,
            )}
          >
            {intl.formatMessage({ id: 'project.handover.review.openOrigin' })}
          </Link>
        ) : null}
      </CardContent>
    </Card>
  );
  const itemsContent = (
    <Card>
      <CardHeader>
        <CardTitle>
          {intl.formatMessage({ id: 'project.handover.tabs.items' })} ·{' '}
          {items.length}
        </CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th className="py-2">Thiết bị</th>
              <th className="py-2">Mẫu</th>
              <th className="py-2">Số sê-ri</th>
              <th className="py-2">Lúc giao</th>
              <th className="py-2">Khi nhận</th>
              <th className="py-2">
                {intl.formatMessage({ id: 'project.handover.fields.note' })}
              </th>
              {isWarehouseHandover ? (
                <th className="py-2">
                  {intl.formatMessage({
                    id: 'project.handover.fields.receiptOutcome',
                  })}
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-t border-border">
                <td className="py-3">
                  <span className="font-medium">{item.materialCode}</span>
                  <span className="block text-xs text-muted-foreground">
                    {item.materialName}
                  </span>
                </td>
                <td className="py-3">
                  {item.modelCode} · {item.modelName}
                </td>
                <td className="py-3">{item.serialNumber ?? ''}</td>
                <td className="py-3">
                  {intl.formatMessage({
                    id: `project.materials.condition.${item.senderCondition}`,
                  })}
                </td>
                <td className="py-3">
                  {intl.formatMessage({
                    id: `project.materials.condition.${item.condition}`,
                  })}
                </td>
                <td className="py-3">{item.note ?? ''}</td>
                {isWarehouseHandover ? (
                  <td className="py-3">
                    {intl.formatMessage({
                      id: `project.handover.receiptOutcome.${item.receiverOutcome}`,
                    })}
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {intl.formatMessage({ id: 'project.handover.empty.items' })}
          </p>
        ) : null}
        {document.onwardHandovers?.length ? (
          <div className="mt-5 border-t border-border pt-4">
            <p className="mb-2 text-sm font-medium">
              {intl.formatMessage({
                id: 'project.handover.review.onwardDrafts',
              })}
            </p>
            <ul className="space-y-2">
              {document.onwardHandovers.map((handover) => (
                <li
                  key={handover.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm"
                >
                  <span>
                    <span className="font-medium">{handover.code}</span>
                    <span className="ms-2 text-muted-foreground">
                      {intl.formatMessage({
                        id: `project.handover.status.${handover.status}`,
                      })}
                    </span>
                  </span>
                  <Link
                    className="text-primary hover:underline"
                    to={ROUTES.PROJECT.HANDOVER_DETAIL.replace(
                      ':id',
                      handover.id,
                    )}
                  >
                    {intl.formatMessage({
                      id: 'project.handover.review.openOnward',
                    })}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        {document.attachments.length ? (
          <div className="mt-5 border-t border-border pt-4">
            <p className="mb-2 text-sm font-medium">
              {intl.formatMessage({
                id: 'project.handover.fields.attachments',
              })}
            </p>
            <div className="space-y-1">
              {document.attachments.map((file) => (
                <div
                  key={file.fileId}
                  className="flex flex-wrap items-center justify-between gap-2 text-sm"
                >
                  <span>
                    {file.fileName}{' '}
                    <span className="text-muted-foreground">
                      ({Math.ceil(file.sizeBytes / 1024)} KB)
                    </span>
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => void openAttachment(file.fileId)}
                  >
                    {intl.formatMessage({
                      id: 'project.handover.actions.openAttachment',
                    })}
                  </Button>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
  const historyContent = (
    <Card>
      <CardHeader>
        <CardTitle>
          {intl.formatMessage({ id: 'project.handover.tabs.history' })}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {historyQuery.isError ? (
          <ErrorState
            title={intl.formatMessage({
              id: 'project.handover.errors.historyTitle',
            })}
            description={getApiErrorMessage(historyQuery.error)}
            onRetry={() => void historyQuery.refetch()}
          />
        ) : historyQuery.isPending ? (
          <div className="h-20 animate-pulse rounded bg-muted" />
        ) : (
          <>
            <ol className="space-y-4">
              {(historyQuery.data ?? []).map((entry) => (
                <li key={entry.id} className="flex gap-3">
                  <span className="mt-1 size-2 shrink-0 rounded-full bg-primary" />
                  <div>
                    <p className="text-sm font-medium">
                      {intl.formatMessage({
                        id: `project.handover.events.${entry.action}`,
                      })}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {entry.createdAt.toLocaleString('vi-VN')}
                      {entry.actorDisplayName
                        ? ` · ${entry.actorDisplayName}`
                        : ''}
                    </p>
                    {entry.note ? (
                      <p className="mt-1 text-sm">{entry.note}</p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
            {!historyQuery.data?.length ? (
              <p className="text-sm text-muted-foreground">
                {intl.formatMessage({ id: 'project.handover.empty.history' })}
              </p>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );

  return (
    <>
      <div
        className={
          actionsOnly ? 'hidden' : 'h-full min-h-0 overflow-y-auto p-4 lg:p-5'
        }
      >
        <Stepper
          value={activeStep}
          onValueChange={(step) => setActiveStep(step === 2 ? 2 : 1)}
          className="flex min-h-full flex-col gap-4"
        >
          <StepperNav className="shrink-0 justify-center py-4">
            <StepperItem step={1} fill={false}>
              <StepperTrigger>
                <StepperIndicator className="data-[state=inactive]:bg-border data-[state=active]:ring-2 data-[state=active]:ring-primary data-[state=active]:ring-offset-2 data-[state=active]:ring-offset-background">
                  1
                </StepperIndicator>
                <StepperTitle>
                  {intl.formatMessage({ id: 'project.handover.steps.items' })}
                </StepperTitle>
              </StepperTrigger>
              <StepperSeparator
                className={`mx-4 my-0 h-0 w-12 flex-none border-t border-dashed ${activeStep === 2 ? 'border-primary' : 'border-border'} bg-transparent`}
              />
            </StepperItem>
            <StepperItem step={2} fill={false}>
              <StepperTrigger>
                <StepperIndicator className="data-[state=inactive]:bg-border data-[state=active]:ring-2 data-[state=active]:ring-primary data-[state=active]:ring-offset-2 data-[state=active]:ring-offset-background">
                  2
                </StepperIndicator>
                <StepperTitle>
                  {intl.formatMessage({
                    id: 'project.handover.steps.confirmation',
                  })}
                </StepperTitle>
              </StepperTrigger>
            </StepperItem>
          </StepperNav>
          <StepperContent value={1} className="flex min-h-0 flex-1 flex-col">
            <HandoverDetailLayout
              profile={profile}
              information={information}
              itemsContent={itemsContent}
              historyContent={historyContent}
            />
          </StepperContent>
          <StepperContent value={2} className="flex min-h-0 flex-1 flex-col">
            <Card className="mx-auto w-full max-w-5xl">
              <CardHeader>
                <CardTitle>
                  {intl.formatMessage({
                    id: 'project.handover.steps.confirmation',
                  })}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-4 md:grid-cols-2">
                  {(
                    [
                      {
                        side: 'sender',
                        party: document.senderParty,
                        representative: document.senderRepresentative,
                      },
                      {
                        side: 'recipient',
                        party: document.recipientParty,
                        representative: document.recipientRepresentative,
                      },
                    ] as const
                  ).map(({ side, party, representative }) => {
                    const isSigned =
                      side === 'sender' ? senderSigned : recipientSigned;
                    return (
                      <div
                        key={side}
                        className="rounded-lg border border-border p-4"
                      >
                        <p className="text-sm font-semibold text-foreground">
                          {intl.formatMessage({
                            id: `project.handover.fields.${side}`,
                          })}
                        </p>
                        <p className="mt-2 text-sm font-semibold text-foreground">
                          {party.name}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {intl.formatMessage({
                            id: 'project.handover.fields.representative',
                          })}
                          : {representative?.displayName ?? '—'}
                        </p>
                        <div className="mt-4 space-y-2 border-t border-dashed border-border pt-3">
                          <HandoverSignatureInfoRow
                            label={intl.formatMessage({
                              id: 'project.handover.fields.status',
                            })}
                            value={intl.formatMessage({
                              id: isSigned
                                ? 'project.handover.table.signed'
                                : 'project.handover.table.pending',
                            })}
                            tone={isSigned ? 'success' : 'destructive'}
                            solidBadge
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between border-t border-border pt-4">
                  <p className="text-sm text-muted-foreground">
                    {intl.formatMessage(
                      { id: 'project.handover.steps.materialCount' },
                      { count: items.length },
                    )}
                  </p>
                  {canConfirm ? (
                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      onClick={() => setConfirmOpen(true)}
                    >
                      {intl.formatMessage({
                        id: 'project.handover.actions.confirm',
                      })}
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          </StepperContent>
        </Stepper>
        <Dialog
          open={reasonAction !== null}
          onOpenChange={(open) =>
            !open && !isActionPending && setReasonAction(null)
          }
        >
          <DialogContent className="flex max-w-lg flex-col gap-0 overflow-hidden p-0">
            <DialogHeader className="shrink-0 space-y-1.5 px-6 py-5 pe-14 text-start">
              <DialogTitle>
                {intl.formatMessage({
                  id:
                    reasonAction === 'reject'
                      ? 'project.handover.dialogs.rejectTitle'
                      : 'project.handover.dialogs.cancelTitle',
                })}
              </DialogTitle>
            </DialogHeader>
            <DialogBody className="min-h-0 flex-1 overflow-y-auto px-6 pb-2">
              <Textarea
                aria-label={intl.formatMessage({
                  id: 'project.handover.fields.reason',
                })}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                rows={4}
              />
            </DialogBody>
            <DialogFooter className="shrink-0 px-6 py-4">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setReasonAction(null)}
              >
                Đóng
              </Button>
              <Button
                type="button"
                variant="destructive"
                loading={isActionPending}
                loadingText={intl.formatMessage({
                  id: 'project.handover.labels.processing',
                })}
                disabled={!reason.trim()}
                onClick={() =>
                  reasonAction && void runAction(reasonAction, reason.trim())
                }
              >
                {reasonAction === 'reject'
                  ? intl.formatMessage({
                      id: 'project.handover.actions.reject',
                    })
                  : intl.formatMessage({
                      id: 'project.handover.actions.cancel',
                    })}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog
          open={confirmOpen}
          onOpenChange={(open) =>
            !open && !isActionPending && setConfirmOpen(false)
          }
        >
          <DialogContent className="flex max-w-3xl flex-col gap-0 overflow-hidden p-0">
            <DialogHeader className="shrink-0 space-y-1.5 px-6 py-5 pe-14 text-start">
              <DialogTitle>
                {intl.formatMessage({
                  id: 'project.handover.dialogs.confirmTitle',
                })}
              </DialogTitle>
            </DialogHeader>
            <DialogBody className="min-h-0 flex-1 overflow-y-auto px-6 pb-2">
              {actionsOnly && recipientReviewTarget ? (
                <p className="text-sm text-muted-foreground">
                  {intl.formatMessage(
                    { id: 'project.handover.review.confirmDescription' },
                    { code: document.code },
                  )}
                </p>
              ) : (
                <div className="max-h-[55vh] overflow-y-auto">
                  <HandoverRecipientReview
                    items={items}
                    results={reviewResults}
                    editable={!isActionPending}
                    warehouse={isWarehouseHandover}
                    type={document.type}
                    originalRecipientPartyId={document.recipientParty.id}
                    originalRecipientLabel={document.recipientParty.name}
                    modelImageUrlsByMaterialId={modelImageUrlsByMaterialId}
                    materialImageUrlsById={materialImageUrlsById}
                    verifiedMaterialIds={verifiedMaterialIds}
                    onScanQr={() => setReceiverQrOpen(true)}
                    onScanWithPhone={receiverRemoteSession.openRemoteScan}
                    remoteScanActive={receiverRemoteSession.isSessionActive}
                    remoteScanCount={receiverRemoteSession.acceptedCount}
                    onEndRemoteScan={receiverRemoteSession.endRemoteScan}
                    recipientOptions={(onwardOptionsQuery.data ?? []).map(
                      (party) => ({
                        id: party.id,
                        label: party.name,
                      }),
                    )}
                    onChange={updateReviewResult}
                  />
                </div>
              )}
              <div className="space-y-1 rounded-md border border-border px-3 py-2 text-sm">
                <p>
                  {intl.formatMessage(
                    { id: 'project.handover.review.confirmSummary' },
                    {
                      keptCount: intl.formatNumber(
                        effectiveReviewResults.filter(
                          (result) =>
                            result.received &&
                            (!result.onwardRecipientPartyId ||
                              result.onwardRecipientPartyId ===
                                document.recipientParty.id),
                        ).length,
                      ),
                      notReceivedCount: intl.formatNumber(
                        effectiveReviewResults.filter(
                          (result) => !result.received,
                        ).length,
                      ),
                    },
                  )}
                </p>
                {[...onwardSummary.entries()].map(([recipientId, group]) => (
                  <p key={recipientId}>
                    {intl.formatMessage(
                      { id: 'project.handover.review.onwardSummary' },
                      {
                        count: intl.formatNumber(group.count),
                        recipient: group.recipient,
                      },
                    )}
                  </p>
                ))}
                {verifiedMaterialIds.size > 0 &&
                items.some(
                  (item) => !verifiedMaterialIds.has(item.materialId),
                ) ? (
                  <p className="text-amber-700 dark:text-amber-300">
                    {intl.formatMessage(
                      { id: 'project.handover.qr.review.unverifiedNotice' },
                      {
                        count: items.filter(
                          (item) => !verifiedMaterialIds.has(item.materialId),
                        ).length,
                      },
                    )}
                  </p>
                ) : null}
              </div>
            </DialogBody>
            <DialogFooter className="shrink-0 px-6 py-4">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setConfirmOpen(false)}
              >
                Đóng
              </Button>
              <Button
                type="button"
                variant="primary"
                loading={isActionPending}
                loadingText={intl.formatMessage({
                  id: 'project.handover.labels.confirming',
                })}
                onClick={() => void runAction('confirm')}
              >
                {intl.formatMessage({ id: 'project.handover.actions.confirm' })}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <ConfirmDialog
          open={offlineConfirmOpen}
          onOpenChange={setOfflineConfirmOpen}
          title={intl.formatMessage({
            id: 'project.handover.dialogs.completeOfflineTitle',
          })}
          description={intl.formatMessage(
            { id: 'project.handover.dialogs.completeOfflineDescription' },
            { code: document.code },
          )}
          confirmLabel={intl.formatMessage({
            id: 'project.handover.actions.completeOffline',
          })}
          isConfirming={offlineMutation.isPending}
          onConfirm={() => void completeOffline()}
        />
      </div>
      {actionsOnly && !pendingEditMode && approvalActionsTarget
        ? createPortal(approvalActions, approvalActionsTarget)
        : null}
      {recipientReviewTarget
        ? createPortal(
            <HandoverRecipientReview
              items={items}
              results={reviewResults}
              editable={canConfirm && !pendingEditMode && !isActionPending}
              warehouse={isWarehouseHandover}
              type={document?.type ?? 'transfer'}
              originalRecipientPartyId={document?.recipientParty.id ?? null}
              originalRecipientLabel={document?.recipientParty.name ?? ''}
              modelImageUrlsByMaterialId={modelImageUrlsByMaterialId}
              materialImageUrlsById={materialImageUrlsById}
              verifiedMaterialIds={verifiedMaterialIds}
              onScanQr={
                canConfirm && !pendingEditMode && !isActionPending
                  ? () => setReceiverQrOpen(true)
                  : undefined
              }
              onScanWithPhone={
                canConfirm && !pendingEditMode && !isActionPending
                  ? receiverRemoteSession.openRemoteScan
                  : undefined
              }
              remoteScanActive={receiverRemoteSession.isSessionActive}
              remoteScanCount={receiverRemoteSession.acceptedCount}
              onEndRemoteScan={receiverRemoteSession.endRemoteScan}
              recipientOptions={(onwardOptionsQuery.data ?? []).map(
                (party) => ({
                  id: party.id,
                  label: party.name,
                }),
              )}
              onChange={updateReviewResult}
            />,
            recipientReviewTarget,
          )
        : null}
      {document && canConfirm ? (
        <>
          <HandoverQrScannerDialog
            open={receiverQrOpen}
            onOpenChange={setReceiverQrOpen}
            title={intl.formatMessage({
              id: 'project.handover.qr.dialogs.receiverDirectTitle',
            })}
            headerNotice={
              <p className="text-xs font-medium text-muted-foreground">
                {intl.formatMessage(
                  { id: 'project.handover.qr.review.progress' },
                  {
                    verified: items.filter((item) =>
                      verifiedMaterialIds.has(item.materialId),
                    ).length,
                    total: items.length,
                  },
                )}
              </p>
            }
            onScanInput={handleReceiverScanInput}
          />
          <HandoverRemoteScanDialog
            open={receiverRemoteSession.dialogOpen}
            onOpenChange={receiverRemoteSession.setDialogOpen}
            title={intl.formatMessage({
              id: 'project.handover.qr.dialogs.receiverRemoteTitle',
            })}
            session={receiverRemoteSession.session}
            creating={receiverRemoteSession.creating}
            createError={receiverRemoteSession.createError}
            syncedEvents={receiverRemoteSession.syncedEvents}
            onRetryCreate={receiverRemoteSession.retryCreateSession}
            onEndSession={receiverRemoteSession.endRemoteScan}
          />
        </>
      ) : null}
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold">{value}</p>
    </div>
  );
}
