import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { ParsedMaterialScanInput } from '@/project/materials/utils/material-qr';
import {
  HandoverQrCameraScanner,
  type HandoverQrRecentScanItem,
  type HandoverQrScanFeedback,
} from './handover-qr-camera-scanner';
import { HandoverQrScannerDialogShell } from './handover-qr-scanner-dialog-shell.generated';

export function HandoverQrScannerDialog({
  open,
  onOpenChange,
  title,
  headerNotice,
  onScanInput,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  headerNotice?: ReactNode;
  onScanInput: (
    input: ParsedMaterialScanInput,
  ) => Promise<HandoverQrScanFeedback>;
}) {
  const [recentScans, setRecentScans] = useState<HandoverQrRecentScanItem[]>(
    [],
  );

  useEffect(() => {
    if (!open) {
      setRecentScans([]);
    }
  }, [open]);

  const handleScan = useCallback(
    async (input: ParsedMaterialScanInput) => {
      const feedback = await onScanInput(input);
      setRecentScans((current) => [
        {
          ...feedback,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          createdAt: new Date(),
        },
        ...current.slice(0, 19),
      ]);
      return feedback;
    },
    [onScanInput],
  );

  return (
    <HandoverQrScannerDialogShell
      open={open}
      onOpenChange={onOpenChange}
      title={title}
    >
      <HandoverQrCameraScanner
        active={open}
        onScanInput={handleScan}
        recentScans={recentScans}
        headerNotice={headerNotice}
      />
    </HandoverQrScannerDialogShell>
  );
}
