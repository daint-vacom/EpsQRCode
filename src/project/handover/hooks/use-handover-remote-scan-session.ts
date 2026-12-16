import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getApiErrorMessage } from '@/lib/errors';
import {
  closeHandoverQrScanSession,
  createHandoverQrScanSession,
  pollHandoverQrScanEvents,
  syncHandoverQrScanMaterials,
} from '../api/handover-qr-scan.api';
import type {
  HandoverQrScanEvent,
  HandoverQrScanMode,
  HandoverQrScanSession,
  HandoverQrScanSessionDetail,
} from '../api/handover-qr-scan.api';

const POLL_INTERVAL_MS = 1500;

export function useHandoverRemoteScanSession({
  mode,
  handoverId,
  context,
  existingMaterialIds,
  onRemoteEvents,
}: {
  mode: HandoverQrScanMode;
  handoverId?: string | null;
  context?: HandoverQrScanSessionDetail['context'];
  existingMaterialIds: readonly string[];
  onRemoteEvents: (events: HandoverQrScanEvent[]) => void;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [session, setSession] = useState<HandoverQrScanSession | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [syncedEvents, setSyncedEvents] = useState<HandoverQrScanEvent[]>([]);

  const lastSeqRef = useRef(0);
  const sessionRef = useRef<HandoverQrScanSession | null>(null);
  sessionRef.current = session;
  const onRemoteEventsRef = useRef(onRemoteEvents);
  onRemoteEventsRef.current = onRemoteEvents;
  const contextRef = useRef(context);
  contextRef.current = context;
  const existingIdsRef = useRef(existingMaterialIds);
  existingIdsRef.current = existingMaterialIds;
  const syncedSignatureRef = useRef('');

  const startSession = useCallback(async () => {
    setCreating(true);
    setCreateError(null);
    setSyncedEvents([]);
    lastSeqRef.current = 0;

    const initialIds = [...new Set(existingIdsRef.current)];
    syncedSignatureRef.current = [...initialIds].sort().join(',');

    try {
      const created = await createHandoverQrScanSession({
        handoverId: handoverId ?? null,
        mode,
        context: {
          ...contextRef.current,
          existingMaterialIds: initialIds,
        },
      });
      setSession(created);
    } catch (error) {
      setCreateError(getApiErrorMessage(error));
    } finally {
      setCreating(false);
    }
  }, [handoverId, mode]);

  const openRemoteScan = useCallback(() => {
    setDialogOpen(true);
    const current = sessionRef.current;
    if (!current || current.status !== 'active') {
      void startSession();
    }
  }, [startSession]);

  const endRemoteScan = useCallback(() => {
    const current = sessionRef.current;
    setDialogOpen(false);
    setSession((prev) => (prev ? { ...prev, status: 'closed' } : null));
    if (current && current.status === 'active') {
      void closeHandoverQrScanSession(current.sessionId).catch(() => undefined);
    }
  }, []);

  const existingSignature = useMemo(
    () => [...new Set(existingMaterialIds)].sort().join(','),
    [existingMaterialIds],
  );

  // Keep server duplicate-detection list synced with current PC table/review items.
  useEffect(() => {
    if (!session || session.status !== 'active') return;
    if (syncedSignatureRef.current === existingSignature) return;
    syncedSignatureRef.current = existingSignature;
    void syncHandoverQrScanMaterials(
      session.sessionId,
      existingMaterialIds,
    ).catch(() => undefined);
  }, [existingMaterialIds, existingSignature, session]);

  // Continuous background polling while session is active (even if dialog is minimized/closed).
  useEffect(() => {
    if (!session || session.status !== 'active') return;

    let cancelled = false;
    let timerId: number | undefined;
    let activeController: AbortController | null = null;

    const pollOnce = async () => {
      if (cancelled) return;
      activeController = new AbortController();
      try {
        const result = await pollHandoverQrScanEvents(
          session.sessionId,
          lastSeqRef.current,
          activeController.signal,
        );
        if (cancelled) return;

        if (result.events.length > 0) {
          lastSeqRef.current = result.events[result.events.length - 1].seq;
          setSyncedEvents((current) => [
            ...[...result.events].reverse(),
            ...current.slice(0, 29),
          ]);
          onRemoteEventsRef.current(result.events);
        }

        if (result.status !== 'active') {
          setSession((current) =>
            current ? { ...current, status: result.status } : current,
          );
          return;
        }
      } catch (error) {
        if (
          cancelled ||
          (error instanceof DOMException && error.name === 'AbortError')
        ) {
          return;
        }
      }

      if (!cancelled) {
        timerId = window.setTimeout(() => {
          void pollOnce();
        }, POLL_INTERVAL_MS);
      }
    };

    timerId = window.setTimeout(() => {
      void pollOnce();
    }, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
      activeController?.abort();
    };
  }, [session]);

  // Close active session only when the owning handover screen unmounts.
  useEffect(() => {
    return () => {
      const current = sessionRef.current;
      if (current && current.status === 'active') {
        void closeHandoverQrScanSession(current.sessionId).catch(
          () => undefined,
        );
      }
    };
  }, []);

  const acceptedCount = useMemo(
    () => syncedEvents.filter((event) => event.accepted).length,
    [syncedEvents],
  );

  return {
    dialogOpen,
    setDialogOpen,
    session,
    creating,
    createError,
    syncedEvents,
    acceptedCount,
    isSessionActive: session?.status === 'active',
    openRemoteScan,
    retryCreateSession: startSession,
    endRemoteScan,
  };
}
