import type { NavigateFunction } from 'react-router-dom';

/**
 * Navigate back like the browser Back button when there is in-app history.
 * Falls back to `fallbackPath` (replace) when the page was opened directly.
 */
export function navigateBackOrFallback(
  navigate: NavigateFunction,
  fallbackPath: string,
): void {
  const historyState =
    typeof window !== 'undefined'
      ? (window.history.state as { idx?: unknown } | null)
      : null;

  if (typeof historyState?.idx === 'number' && historyState.idx > 0) {
    navigate(-1);
    return;
  }

  navigate(fallbackPath, { replace: true });
}
