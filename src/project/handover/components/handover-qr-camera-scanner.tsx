import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  parseMaterialQrPayload,
  parseMaterialScanInput,
} from '@/project/materials/utils/material-qr';
import type { ParsedMaterialScanInput } from '@/project/materials/utils/material-qr';
import { BrowserQRCodeReader } from '@zxing/browser';
import type { IScannerControls } from '@zxing/browser';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  QrCode,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { useIntl } from 'react-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export type HandoverQrScanFeedbackStatus = 'success' | 'duplicate' | 'error';

export interface HandoverQrScanFeedback {
  status: HandoverQrScanFeedbackStatus;
  message: string;
  materialCode?: string | null;
  materialName?: string | null;
}

export interface HandoverQrRecentScanItem extends HandoverQrScanFeedback {
  id: string;
  createdAt: Date;
}

const SCAN_COOLDOWN_MS = 2500;

function playScanTone(status: HandoverQrScanFeedbackStatus) {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(status === 'error' ? [90, 50, 90] : 65);
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = status === 'error' ? 'sawtooth' : 'sine';
    osc.frequency.value =
      status === 'success' ? 880 : status === 'duplicate' ? 660 : 240;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
    osc.onended = () => {
      void ctx.close().catch(() => undefined);
    };
  } catch {
    // Ignore audio/vibration restriction errors on mobile browsers.
  }
}

function stopVideoStream(video: HTMLVideoElement | null) {
  const stream = video?.srcObject;
  if (stream instanceof MediaStream) {
    stream.getTracks().forEach((track) => track.stop());
  }
  if (video) {
    video.srcObject = null;
  }
}

export function HandoverQrCameraScanner({
  active,
  onScanInput,
  recentScans,
  headerNotice,
  lastFeedback,
}: {
  active: boolean;
  onScanInput: (
    input: ParsedMaterialScanInput,
  ) => Promise<HandoverQrScanFeedback>;
  recentScans: HandoverQrRecentScanItem[];
  headerNotice?: ReactNode;
  lastFeedback?: HandoverQrScanFeedback | null;
}) {
  const intl = useIntl();
  const manualInputId = useId();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const onScanInputRef = useRef(onScanInput);
  onScanInputRef.current = onScanInput;

  const cooldownByRawRef = useRef<Map<string, number>>(new Map());
  const processingRef = useRef(false);

  const [cameraState, setCameraState] = useState<
    'idle' | 'starting' | 'ready' | 'error'
  >('idle');
  const [cameraErrorMessage, setCameraErrorMessage] = useState<string>('');
  const [retryNonce, setRetryNonce] = useState(0);
  const [manualValue, setManualValue] = useState('');
  const [manualSubmitting, setManualSubmitting] = useState(false);
  const [inlineFeedback, setInlineFeedback] =
    useState<HandoverQrScanFeedback | null>(null);

  const effectiveFeedback = inlineFeedback ?? lastFeedback ?? null;

  const handleDecodedRaw = useCallback(
    async (rawText: string, source: 'camera' | 'manual') => {
      const trimmed = rawText.trim();
      if (!trimmed || processingRef.current) return;

      if (source === 'camera') {
        const now = Date.now();
        const lastAt = cooldownByRawRef.current.get(trimmed) ?? 0;
        if (now - lastAt < SCAN_COOLDOWN_MS) return;
        cooldownByRawRef.current.set(trimmed, now);
      }

      const parsed =
        source === 'camera'
          ? parseMaterialQrPayload(trimmed)
          : parseMaterialScanInput(trimmed);

      if (!parsed) {
        const feedback: HandoverQrScanFeedback = {
          status: 'error',
          message: intl.formatMessage({
            id: 'project.handover.qr.scanner.invalidQr',
          }),
        };
        setInlineFeedback(feedback);
        playScanTone('error');
        return;
      }

      processingRef.current = true;
      if (source === 'manual') setManualSubmitting(true);
      try {
        const feedback = await onScanInputRef.current(parsed);
        setInlineFeedback(feedback);
        playScanTone(feedback.status);
        if (source === 'manual' && feedback.status !== 'error') {
          setManualValue('');
        }
      } finally {
        processingRef.current = false;
        if (source === 'manual') setManualSubmitting(false);
      }
    },
    [intl],
  );

  useEffect(() => {
    if (!active) {
      controlsRef.current?.stop();
      controlsRef.current = null;
      stopVideoStream(videoRef.current);
      setCameraState('idle');
      return;
    }

    const videoEl = videoRef.current;
    if (!videoEl) return;

    const isLocalhost =
      typeof window !== 'undefined' &&
      ['localhost', '127.0.0.1'].includes(window.location.hostname);
    if (
      typeof window !== 'undefined' &&
      !window.isSecureContext &&
      !isLocalhost
    ) {
      setCameraState('error');
      setCameraErrorMessage(
        intl.formatMessage({
          id: 'project.handover.qr.scanner.insecureContext',
        }),
      );
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setCameraState('error');
      setCameraErrorMessage(
        intl.formatMessage({
          id: 'project.handover.qr.scanner.cameraPermissionDenied',
        }),
      );
      return;
    }

    let cancelled = false;
    setCameraState('starting');
    setCameraErrorMessage('');
    const reader = new BrowserQRCodeReader(undefined, {
      delayBetweenScanAttempts: 180,
      delayBetweenScanSuccess: 500,
    });

    void reader
      .decodeFromConstraints(
        {
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
          },
        },
        videoEl,
        (result) => {
          if (cancelled || !result) return;
          void handleDecodedRaw(result.getText(), 'camera');
        },
      )
      .then((controls) => {
        if (cancelled) {
          controls.stop();
          stopVideoStream(videoEl);
          return;
        }
        controlsRef.current = controls;
        setCameraState('ready');
      })
      .catch(() => {
        if (cancelled) return;
        stopVideoStream(videoEl);
        setCameraState('error');
        setCameraErrorMessage(
          intl.formatMessage({
            id: 'project.handover.qr.scanner.cameraPermissionDenied',
          }),
        );
      });

    return () => {
      cancelled = true;
      controlsRef.current?.stop();
      controlsRef.current = null;
      stopVideoStream(videoEl);
    };
  }, [active, handleDecodedRaw, intl, retryNonce]);

  const handleManualSubmit = (event: FormEvent) => {
    event.preventDefault();
    void handleDecodedRaw(manualValue, 'manual');
  };

  return (
    <div className="space-y-4">
      {headerNotice}

      <div className="relative overflow-hidden rounded-xl border border-border bg-black">
        <video
          ref={videoRef}
          muted
          playsInline
          autoPlay
          className={
            cameraState === 'error'
              ? 'hidden'
              : 'aspect-[4/3] w-full object-cover sm:aspect-video'
          }
        />

        {cameraState === 'ready' ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="size-48 rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)] sm:size-56" />
          </div>
        ) : null}

        {cameraState === 'starting' ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/75 text-white">
            <Camera className="size-6 animate-pulse" />
            <p className="text-sm">
              {intl.formatMessage({
                id: 'project.handover.qr.scanner.starting',
              })}
            </p>
          </div>
        ) : null}

        {cameraState === 'error' ? (
          <div className="bg-background p-4">
            <ErrorState
              title={intl.formatMessage({
                id: 'project.handover.qr.scanner.cameraErrorTitle',
              })}
              description={cameraErrorMessage}
              onRetry={() => setRetryNonce((current) => current + 1)}
              retryLabel={intl.formatMessage({
                id: 'project.handover.qr.actions.retryCamera',
              })}
            />
          </div>
        ) : null}
      </div>

      {cameraState !== 'error' ? (
        <p className="text-xs text-muted-foreground">
          {intl.formatMessage({ id: 'project.handover.qr.scanner.hint' })}
        </p>
      ) : null}

      {effectiveFeedback ? (
        <div
          role="status"
          className={
            effectiveFeedback.status === 'success'
              ? 'flex items-start gap-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-700 dark:text-emerald-300'
              : effectiveFeedback.status === 'duplicate'
                ? 'flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-sm text-amber-800 dark:text-amber-300'
                : 'flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive'
          }
        >
          {effectiveFeedback.status === 'success' ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          ) : effectiveFeedback.status === 'duplicate' ? (
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          ) : (
            <XCircle className="mt-0.5 size-4 shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-medium">{effectiveFeedback.message}</p>
            {effectiveFeedback.materialCode ||
            effectiveFeedback.materialName ? (
              <p className="text-xs opacity-85">
                {[
                  effectiveFeedback.materialCode,
                  effectiveFeedback.materialName,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      <form onSubmit={handleManualSubmit} className="space-y-1.5">
        <Label htmlFor={manualInputId} variant="primary">
          {intl.formatMessage({
            id: 'project.handover.qr.scanner.manualLabel',
          })}
        </Label>
        <div className="flex items-center gap-2">
          <Input
            id={manualInputId}
            value={manualValue}
            onChange={(event) => setManualValue(event.target.value)}
            autoComplete="off"
          />
          <Button
            type="submit"
            variant="secondary"
            disabled={!manualValue.trim() || manualSubmitting}
            loading={manualSubmitting}
          >
            <QrCode className="size-4" />
            {intl.formatMessage({
              id: 'project.handover.qr.actions.manualSubmit',
            })}
          </Button>
          {cameraState === 'ready' ? (
            <Button
              type="button"
              variant="outline"
              mode="icon"
              aria-label={intl.formatMessage({
                id: 'project.handover.qr.actions.retryCamera',
              })}
              onClick={() => setRetryNonce((current) => current + 1)}
            >
              <RefreshCw className="size-4" />
            </Button>
          ) : null}
        </div>
      </form>

      <div className="space-y-2 border-t border-border pt-3">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {intl.formatMessage({
              id: 'project.handover.qr.scanner.recentTitle',
            })}
          </p>
          <span className="text-xs tabular-nums text-muted-foreground">
            {recentScans.length}
          </span>
        </div>
        {recentScans.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {intl.formatMessage({
              id: 'project.handover.qr.scanner.emptyRecent',
            })}
          </p>
        ) : (
          <ul className="max-h-40 space-y-1.5 overflow-y-auto">
            {recentScans.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-2 rounded-md border border-border px-2.5 py-1.5 text-xs"
              >
                <span className="min-w-0 truncate">{entry.message}</span>
                <Badge
                  variant={
                    entry.status === 'success'
                      ? 'success'
                      : entry.status === 'duplicate'
                        ? 'warning'
                        : 'destructive'
                  }
                  appearance="light"
                >
                  {entry.materialCode ||
                    (entry.status === 'success'
                      ? 'OK'
                      : entry.status === 'duplicate'
                        ? 'Trùng'
                        : 'Lỗi')}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
