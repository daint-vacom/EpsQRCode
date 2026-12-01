import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

interface TruncatedTextTooltipProps {
  children: ReactNode;
  className?: string;
  fallbackText?: string;
  enabled?: boolean;
}

export function TruncatedTextTooltip({
  children,
  className,
  fallbackText,
  enabled = true,
}: TruncatedTextTooltipProps) {
  const contentRef = useRef<HTMLSpanElement>(null);
  const [tooltipText, setTooltipText] = useState<string>();

  const updateTooltip = useCallback(() => {
    const content = contentRef.current;
    if (!content || !enabled) {
      setTooltipText(undefined);
      return;
    }

    const descendants = Array.from(content.querySelectorAll<HTMLElement>('*'));
    const elements = [content, ...descendants];
    const hasExistingTooltip = descendants.some(
      (element) =>
        element.hasAttribute('title') ||
        element.dataset.slot === 'tooltip-trigger',
    );
    const isTruncated = elements.some(
      (element) =>
        element.scrollWidth > element.clientWidth + 1 ||
        element.scrollHeight > element.clientHeight + 1,
    );
    const fullText =
      content.innerText?.trim() || content.textContent?.trim() || fallbackText;
    const nextTooltip =
      isTruncated && !hasExistingTooltip && fullText ? fullText : undefined;

    setTooltipText((current) =>
      current === nextTooltip ? current : nextTooltip,
    );
  }, [enabled, fallbackText]);

  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content || !enabled) {
      updateTooltip();
      return;
    }

    const getDescendants = () =>
      Array.from(content.querySelectorAll<HTMLElement>('*'));

    const resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(updateTooltip);
    const observeDescendants = () => {
      getDescendants().forEach((element) => resizeObserver?.observe(element));
    };

    updateTooltip();
    resizeObserver?.observe(content);
    observeDescendants();

    const mutationObserver = new MutationObserver(() => {
      observeDescendants();
      updateTooltip();
    });
    mutationObserver.observe(content, {
      childList: true,
      characterData: true,
      subtree: true,
    });

    return () => {
      resizeObserver?.disconnect();
      mutationObserver.disconnect();
    };
  }, [children, enabled, updateTooltip]);

  return (
    <span ref={contentRef} className={className} title={tooltipText}>
      {children}
    </span>
  );
}
