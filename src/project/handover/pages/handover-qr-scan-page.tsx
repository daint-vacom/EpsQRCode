import { useCallback, useEffect, useMemo, useState } from 'react';
import { ROUTES } from '@/constants/routes';
import type { ParsedMaterialScanInput } from '@/project/materials/utils/material-qr';
import { QrCode } from 'lucide-react';
import { useIntl } from 'react-intl';
import { useNavigate, useParams } from 'react-router-dom';
import { PROJECT_FEATURE_ICONS } from '@/config/project-feature-icons';
import { getApiErrorMessage } from '@/lib/errors';
import { navigateBackOrFallback } from '@/lib/navigation';
import { useUser } from '@/providers/user-provider';
import { useWorkspace } from '@/providers/workspace-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { PageLoading } from '@/components/ui/loading';
import { useDetailEntryLayoutHeader } from '@/components/layouts/detail-entry-layout';
import {
  loadHandoverQrScanSessionByToken,
  submitHandoverQrScanEvent,
} from '../api/handover-qr-scan.api';
import type { HandoverQrScanSessionDetail } from '../api/handover-qr-scan.api';
import {
  HandoverQrCameraScanner,
  type HandoverQrRecentScanItem,
  type HandoverQrScanFeedback,
} from '../components/handover-qr-camera-scanner';
import { HANDOVER_PERMISSION_CODES } from '../model/handover-permissions';

export function HandoverQrScanPage() {
  const intl = useIntl();
  const navigate = useNavigate();
  const { token = '' } = useParams<{ token: string }>();
  const { hasPermission } = useUser();
  const { isPermissionsPending } = useWorkspace();

  const canManage = hasPermission(HANDOVER_PERMISSION_CODES.manage);

  const [session, setSession] = useState<HandoverQrScanSessionDetail | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [recentScans, setRecentScans] = useState<HandoverQrRecentScanItem[]>(
    [],
  );
  const [reloadNonce, setReloadNonce] = useState(0);

  const header = useMemo(
    () => ({
      title: session?.handoverCode
        ? intl.formatMessage(
            { id: 'project.handover.page.titleWithCode' },
            { code: session.handoverCode },
          )
        : intl.formatMessage({ id: 'project.handover.qr.companion.pageTitle' }),
      icon: PROJECT_FEATURE_ICONS.handovers,
      showBackButton: true,
      backLabel: intl.formatMessage({ id: 'project.handover.actions.back' }),
      onBack: () => navigateBackOrFallback(navigate, ROUTES.PROJECT.HANDOVERS),
    }),
    [intl, navigate, session?.handoverCode],
  );

  useDetailEntryLayoutHeader(header, true);

  useEffect(() => {
    if (isPermissionsPending) return;
    if (!canManage) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    void loadHandoverQrScanSessionByToken(token)
      .then((detail) => {
        if (cancelled) return;
        setSession(detail);
        setRecentScans(
          detail.recentEvents.map((event) => ({
            id: `seq-${event.seq}`,
            status:
              event.status === 'duplicate'
                ? 'duplicate'
                : event.accepted
                  ? 'success'
                  : 'error',
            message: event.message ?? event.materialCode ?? event.materialId,
            materialCode: event.materialCode,
            materialName: event.materialName,
            createdAt: event.createdAt,
          })),
        );
      })
      .catch((error) => {
        if (!cancelled) {
          setLoadError(getApiErrorMessage(error));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [canManage, isPermissionsPending, reloadNonce, token]);

  const handleScanInput = useCallback(
    async (input: ParsedMaterialScanInput): Promise<HandoverQrScanFeedback> => {
      try {
        const result = await submitHandoverQrScanEvent({
          token,
          ...(input.kind === 'id'
            ? { materialId: input.materialId }
            : { materialCode: input.code }),
        });

        if (result.sessionStatus !== 'active') {
          setSession((current) =>
            current ? { ...current, status: result.sessionStatus } : current,
          );
        }

        const status =
          result.status === 'duplicate'
            ? 'duplicate'
            : result.accepted
              ? 'success'
              : 'error';
        const feedback: HandoverQrScanFeedback = {
          status,
          message:
            result.message ??
            (result.accepted
              ? (result.materialCode ?? '')
              : intl.formatMessage({
                  id: 'project.handover.qr.scanner.invalidQr',
                })),
          materialCode: result.materialCode,
          materialName: result.materialName,
        };

        setRecentScans((current) => [
          {
            ...feedback,
            id: result.seq
              ? `seq-${result.seq}`
              : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            createdAt: new Date(),
          },
          ...current.slice(0, 19),
        ]);

        return feedback;
      } catch (error) {
        const feedback: HandoverQrScanFeedback = {
          status: 'error',
          message: getApiErrorMessage(error),
        };
        setRecentScans((current) => [
          {
            ...feedback,
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            createdAt: new Date(),
          },
          ...current.slice(0, 19),
        ]);
        return feedback;
      }
    },
    [intl, token],
  );

  if (isPermissionsPending || loading) {
    return (
      <PageLoading label={intl.formatMessage({ id: 'common.state.loading' })} />
    );
  }

  if (!canManage) {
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
  }

  if (loadError || !session) {
    return (
      <div className="p-4">
        <ErrorState
          title={intl.formatMessage({
            id: 'project.handover.qr.companion.loadErrorTitle',
          })}
          description={loadError ?? undefined}
          onRetry={() => setReloadNonce((current) => current + 1)}
        />
      </div>
    );
  }

  const handoverDisplay =
    session.handoverCode ||
    session.context.handoverCode ||
    intl.formatMessage({ id: 'project.handover.qr.companion.newHandover' });

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <QrCode className="size-4 text-primary" />
              <span>{handoverDisplay}</span>
            </CardTitle>
            <Badge
              variant={session.status === 'active' ? 'info' : 'secondary'}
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
          </div>
          <p className="text-xs text-muted-foreground">
            {intl.formatMessage({
              id:
                session.mode === 'sender_add'
                  ? 'project.handover.qr.companion.senderMode'
                  : 'project.handover.qr.companion.receiverMode',
            })}
          </p>
        </CardHeader>
        <CardContent>
          {session.status !== 'active' ? (
            <div className="space-y-4">
              <ErrorState
                title={intl.formatMessage({
                  id:
                    session.status === 'expired'
                      ? 'project.handover.qr.remote.statusExpired'
                      : 'project.handover.qr.remote.statusClosed',
                })}
                description={intl.formatMessage({
                  id: 'project.handover.qr.companion.sessionEnded',
                })}
              />
              <div className="flex justify-center">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => navigate(ROUTES.PROJECT.HANDOVERS)}
                >
                  {intl.formatMessage({
                    id: 'project.handover.qr.actions.backToHandovers',
                  })}
                </Button>
              </div>
            </div>
          ) : (
            <HandoverQrCameraScanner
              active
              onScanInput={handleScanInput}
              recentScans={recentScans}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
