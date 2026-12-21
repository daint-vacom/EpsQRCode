import { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

type PendingAction =
  { kind: 'href'; href: string } | { kind: 'callback'; run: () => void };

export interface UseUnsavedChangesGuardOptions {
  hasUnsavedChanges: boolean;
  isBusy?: boolean;
}

export function useUnsavedChangesGuard({
  hasUnsavedChanges,
  isBusy = false,
}: UseUnsavedChangesGuardOptions) {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(
    null,
  );

  const requestNavigation = useCallback(
    (target: string | (() => void)) => {
      if (hasUnsavedChanges) {
        setPendingAction(
          typeof target === 'string'
            ? { kind: 'href', href: target }
            : { kind: 'callback', run: target },
        );
        setOpen(true);
        return;
      }

      if (typeof target === 'string') {
        navigate(target);
      } else {
        target();
      }
    },
    [hasUnsavedChanges, navigate],
  );

  const onOpenChange = useCallback((nextOpen: boolean) => {
    setOpen(nextOpen);
    if (!nextOpen) {
      setPendingAction(null);
    }
  }, []);

  const onConfirm = useCallback(() => {
    const action = pendingAction;
    setPendingAction(null);
    setOpen(false);
    if (!action) return;

    if (action.kind === 'callback') {
      action.run();
      return;
    }

    const destination = new URL(action.href, window.location.href);
    if (destination.origin === window.location.origin) {
      navigate(
        `${destination.pathname}${destination.search}${destination.hash}`,
      );
      return;
    }
    window.location.assign(destination.href);
  }, [navigate, pendingAction]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const handleLinkNavigation = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const target = event.target;
      if (!(target instanceof Element)) return;
      const link = target.closest('a[href]');
      if (
        !(link instanceof HTMLAnchorElement) ||
        (link.target && link.target !== '_self') ||
        link.hasAttribute('download')
      ) {
        return;
      }
      const destination = new URL(link.href, window.location.href);
      if (
        destination.href === window.location.href ||
        (destination.origin === window.location.origin &&
          destination.pathname === location.pathname &&
          destination.search === location.search)
      ) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      setPendingAction({ kind: 'href', href: destination.href });
      setOpen(true);
    };
    window.document.addEventListener('click', handleLinkNavigation, true);
    return () =>
      window.document.removeEventListener('click', handleLinkNavigation, true);
  }, [hasUnsavedChanges, location.pathname, location.search]);

  return {
    requestNavigation,
    unsavedDialogProps: {
      open,
      onOpenChange,
      isConfirming: isBusy,
      onConfirm,
    },
  };
}
