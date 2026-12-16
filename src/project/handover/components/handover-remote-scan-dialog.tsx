import type { ReactNode } from 'react';
import { getHandoverQrScanUrl } from '@/project/materials/utils/material-qr';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Power,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useIntl } from 'react-intl';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import type {
  HandoverQrScanEvent,
  HandoverQrScanSession,
} from '../api/handover-qr-scan.api';
import { HandoverRemoteScanDialogShell } from './handover-remote-scan-dialog-shell.generated';

export function HandoverRemoteScanDialog({
  open,
  onOpenChange,
  title,
  session,
  creating,
  createError,
  syncedEvents,
  onRetryCreate,
  onEndSession,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  session: HandoverQrScanSession | null;
  creating: boolean;
  createError: string | null;
  syncedEvents: HandoverQrScanEvent[];
  onRetryCreate: () => void;
  onEndSession: () => void;
}) {
  const intl = useIntl();

  const pairingUrl = session ? getHandoverQrScanUrl(session.token) : '';
  const acceptedCount = syncedEvents.filter((event) => event.accepted).length;

  const handleCopyLink = async () => {
    if (!pairingUrl) return;
    try {
      await navigator.clipboard.writeText(pairingUrl);
      toast.success(
        intl.formatMessage({ id: 'project.handover.qr.remote.linkCopied' }),
      );
    } catch {
      toast.error(
        intl.formatMessage({ id: 'project.handover.qr.remote.copyError' }),
      );
    }
  };

  return (
    <HandoverRemoteScanDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      footer={
        session?.status === 'active' ? (
          <Button
            type="button"
            variant="destructive"
            appearance="light"
            onClick={onEndSession}
          >
            <Power className="size-4" />
            {intl.formatMessage({
              id: 'project.handover.qr.actions.endRemoteSession',
            })}
          </Button>
        ) : undefined
      }
    >
      {creating ? (
        <div className="flex flex-col items-center justify-center gap-3 py-10">
          <Smartphone className="size-8 animate-pulse text-primary" />
          <p className="text-sm text-muted-foreground">
            {intl.formatMessage({ id: 'project.handover.qr.remote.creating' })}
          </p>
        </div>
      ) : createError ? (
        <ErrorState
          title={intl.formatMessage({
            id: 'project.handover.qr.remote.errorTitle',
          })}
          description={createError}
          onRetry={onRetryCreate}
        />
      ) : session ? (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {intl.formatMessage({
              id: 'project.handover.qr.remote.instructions',
            })}
          </p>

          <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-muted/40 p-4">
            <div className="rounded-xl border border-border bg-white p-3">
              <QRCodeSVG
                value={pairingUrl}
                size={196}
                marginSize={1}
                level="M"
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <Badge
                variant={
                  session.status === 'active'
                    ? 'info'
                    : session.status === 'expired'
                      ? 'warning'
                      : 'secondary'
                }
                appearance="light"
              >
                {intl.formatMessage({
                  id:
                    session.status === 'active'
                      ? 'project.handover.qr.remote.statusActive'
                      : session.status === 'expired'
                        ? 'project.handover.qr.remote.statusExpired'
                        : 'project.handover.qr.remote.statusClosed',
                })}
              </Badge>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleCopyLink()}
              >
                <Copy className="size-3.5" />
                {intl.formatMessage({
                  id: 'project.handover.qr.actions.copyPairingLink',
                })}
              </Button>
            </div>
          </div>

          <div className="space-y-2 border-t border-border pt-3">
            <p className="text-xs font-medium text-muted-foreground">
              {intl.formatMessage(
                { id: 'project.handover.qr.remote.syncedCount' },
                { count: acceptedCount },
              )}
            </p>
            {syncedEvents.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {intl.formatMessage({
                  id: 'project.handover.qr.scanner.emptyRecent',
                })}
              </p>
            ) : (
              <ul className="max-h-44 space-y-1.5 overflow-y-auto">
                {syncedEvents.map((event) => {
                  const isDuplicate = event.status === 'duplicate';
                  return (
                    <li
                      key={event.seq}
                      className="flex items-center justify-between gap-2 rounded-md border border-border px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {event.accepted ? (
                          <CheckCircle2 className="size-3.5 shrink-0 text-emerald-600" />
                        ) : isDuplicate ? (
                          <AlertTriangle className="size-3.5 shrink-0 text-amber-600" />
                        ) : (
                          <XCircle className="size-3.5 shrink-0 text-destructive" />
                        )}
                        <span className="min-w-0 truncate">
                          {event.message ||
                            [event.materialCode, event.materialName]
                              .filter(Boolean)
                              .join(' — ') ||
                            event.materialId}
                        </span>
                      </div>
                      <Badge
                        variant={
                          event.accepted
                            ? 'success'
                            : isDuplicate
                              ? 'warning'
                              : 'destructive'
                        }
                        appearance="light"
                      >
                        {event.materialCode ||
                          (event.accepted
                            ? 'OK'
                            : isDuplicate
                              ? 'Trùng'
                              : 'Lỗi')}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </HandoverRemoteScanDialogShell>
  );
}
