import { useIntl } from 'react-intl';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

export interface UnsavedChangesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  isConfirming?: boolean;
  title?: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

export function UnsavedChangesDialog({
  open,
  onOpenChange,
  onConfirm,
  isConfirming = false,
  title,
  description,
  confirmLabel,
  cancelLabel,
}: UnsavedChangesDialogProps) {
  const intl = useIntl();

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        title ?? intl.formatMessage({ id: 'common.dialogs.unsavedLeaveTitle' })
      }
      description={
        description ??
        intl.formatMessage({ id: 'common.dialogs.unsavedLeaveDescription' })
      }
      confirmLabel={
        confirmLabel ??
        intl.formatMessage({ id: 'common.dialogs.unsavedLeaveConfirm' })
      }
      cancelLabel={
        cancelLabel ??
        intl.formatMessage({ id: 'common.dialogs.unsavedLeaveCancel' })
      }
      confirmVariant="destructive"
      isConfirming={isConfirming}
      onConfirm={onConfirm}
    />
  );
}
