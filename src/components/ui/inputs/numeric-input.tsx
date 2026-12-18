import { useEffect, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import type { VariantProps } from 'class-variance-authority';
import { Minus, Plus } from 'lucide-react';
import { NumericFormat } from 'react-number-format';
import type {
  NumberFormatValues,
  NumericFormatProps,
} from 'react-number-format';
import { cn } from '@/lib/utils';
import { useNumberFormat } from '@/providers/number-format-provider';
import { Button } from '@/components/ui/button';
import { inputVariants } from '@/components/ui/input';

/**
 * Usage:
 * <NumericInput
 *   value={amount}
 *   onValueChange={(value) => setAmount(value)}
 *   placeholder="Nhập số tiền"
 * />
 *
 * Benchmarked WAI-ARIA spinbutton stepper variant (no shared outer border):
 * - Independent `-` and `+` outline icon buttons with press-and-hold repeat
 * - Ghost centered numeric input with full keyboard support:
 *   ArrowUp/ArrowDown (±step), PageUp/PageDown (±10×step), Home/End (min/max),
 *   and +/- keys when allowNegative is false.
 */
export interface NumericInputProps
  extends
    Omit<
      NumericFormatProps,
      | 'allowNegative'
      | 'decimalScale'
      | 'decimalSeparator'
      | 'max'
      | 'min'
      | 'onValueChange'
      | 'step'
      | 'thousandSeparator'
      | 'type'
      | 'value'
    >,
    VariantProps<typeof inputVariants> {
  value?: number | string | null;
  onValueChange?: (value: number | undefined) => void;
  appearance?: 'default' | 'stepper';
  min?: number;
  max?: number;
  step?: number;
  largeStep?: number;
  decrementLabel?: string;
  incrementLabel?: string;
  allowNegative?: boolean;
  decimalScale?: number;
  thousandSeparator?: string;
  decimalSeparator?: string;
  warning?: boolean;
}

const STEPPER_BUTTON_SIZE: Record<
  NonNullable<VariantProps<typeof inputVariants>['variant']>,
  'sm' | 'md' | 'lg'
> = {
  sm: 'sm',
  md: 'md',
  lg: 'lg',
  header: 'md',
  ghost: 'md',
  'ghost-underline': 'md',
};

const STEPPER_INPUT_SIZE_CLASS: Record<
  NonNullable<VariantProps<typeof inputVariants>['variant']>,
  string
> = {
  sm: 'h-[var(--admin-control-height-sm,1.75rem)] w-11 px-1.5 text-xs',
  md: 'h-[var(--admin-control-height-md,2.125rem)] w-14 px-2 text-[0.8125rem] leading-(--text-sm--line-height)',
  lg: 'h-[var(--admin-control-height-lg,2.5rem)] w-16 px-2.5 text-sm',
  header:
    'h-[var(--admin-control-height-md,2.125rem)] w-14 px-2 text-[0.8125rem] leading-(--text-sm--line-height)',
  ghost:
    'h-[var(--admin-control-height-md,2.125rem)] w-14 px-2 text-[0.8125rem] leading-(--text-sm--line-height)',
  'ghost-underline':
    'h-[var(--admin-control-height-md,2.125rem)] w-14 px-2 text-[0.8125rem] leading-(--text-sm--line-height)',
};

function toFiniteNumber(
  value: number | string | null | undefined,
): number | undefined {
  if (typeof value === 'number')
    return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function clampNumericValue(
  value: number,
  min?: number,
  max?: number,
  decimalScale?: number,
): number {
  let clamped = value;
  if (min !== undefined && clamped < min) clamped = min;
  if (max !== undefined && clamped > max) clamped = max;
  if (decimalScale !== undefined && decimalScale >= 0) {
    const factor = 10 ** decimalScale;
    clamped = Math.round(clamped * factor) / factor;
  } else {
    clamped = Math.round(clamped * 1e10) / 1e10;
  }
  return clamped;
}

export function NumericInput({
  className,
  variant = 'md',
  appearance = 'default',
  value,
  onValueChange,
  min,
  max,
  step = 1,
  largeStep,
  decrementLabel = 'Giảm',
  incrementLabel = 'Tăng',
  allowNegative = false,
  decimalScale,
  thousandSeparator,
  decimalSeparator,
  warning = false,
  disabled,
  readOnly,
  onBlur,
  onFocus,
  onKeyDown,
  ...props
}: NumericInputProps) {
  const { inputSeparators } = useNumberFormat();
  const currentNumber = toFiniteNumber(value);
  const currentNumberRef = useRef(currentNumber);
  currentNumberRef.current = currentNumber;

  const holdTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const handledByPointerRef = useRef(false);

  const stopHold = () => {
    if (holdTimeoutRef.current !== null) {
      globalThis.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      globalThis.clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  };

  useEffect(() => stopHold, []);

  const handleValueChange = (values: NumberFormatValues) => {
    onValueChange?.(values.value === '' ? undefined : values.floatValue);
  };

  if (appearance === 'stepper') {
    const resolvedVariant = variant ?? 'md';
    const buttonSize = STEPPER_BUTTON_SIZE[resolvedVariant];
    const effectiveMin = allowNegative ? min : Math.max(0, min ?? 0);
    const stepDelta = Number.isFinite(step) && step > 0 ? step : 1;
    const pageStepDelta =
      largeStep !== undefined && Number.isFinite(largeStep) && largeStep > 0
        ? largeStep
        : stepDelta * 10;
    const isLocked = Boolean(disabled || readOnly);
    const canDecrement =
      !isLocked &&
      (currentNumber === undefined ||
        effectiveMin === undefined ||
        currentNumber > effectiveMin);
    const canIncrement =
      !isLocked &&
      (max === undefined || currentNumber === undefined || currentNumber < max);

    const applyStep = (direction: -1 | 1, delta = stepDelta) => {
      if (isLocked) return;
      const base = currentNumberRef.current ?? effectiveMin ?? 0;
      const next = clampNumericValue(
        base + direction * delta,
        effectiveMin,
        max,
        decimalScale,
      );
      currentNumberRef.current = next;
      onValueChange?.(next);
    };

    const startHold = (direction: -1 | 1) => {
      if (direction === -1 && !canDecrement) return;
      if (direction === 1 && !canIncrement) return;
      stopHold();
      handledByPointerRef.current = true;
      applyStep(direction);
      holdTimeoutRef.current = globalThis.setTimeout(() => {
        holdIntervalRef.current = globalThis.setInterval(() => {
          applyStep(direction);
        }, 80);
      }, 400);
    };

    const handleButtonClick = (direction: -1 | 1) => {
      if (handledByPointerRef.current) {
        handledByPointerRef.current = false;
        return;
      }
      applyStep(direction);
    };

    const handleSpinKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
      onKeyDown?.(event);
      if (event.defaultPrevented || isLocked) return;

      switch (event.key) {
        case 'ArrowUp':
          event.preventDefault();
          applyStep(1);
          return;
        case 'ArrowDown':
          event.preventDefault();
          applyStep(-1);
          return;
        case 'PageUp':
          event.preventDefault();
          applyStep(1, pageStepDelta);
          return;
        case 'PageDown':
          event.preventDefault();
          applyStep(-1, pageStepDelta);
          return;
        case 'Home':
          if (effectiveMin !== undefined) {
            event.preventDefault();
            currentNumberRef.current = effectiveMin;
            onValueChange?.(effectiveMin);
          }
          return;
        case 'End':
          if (max !== undefined) {
            event.preventDefault();
            currentNumberRef.current = max;
            onValueChange?.(max);
          }
          return;
        case '+':
        case '=':
          if (!allowNegative) {
            event.preventDefault();
            applyStep(1);
          }
          return;
        case '-':
          if (!allowNegative) {
            event.preventDefault();
            applyStep(-1);
          }
          return;
      }
    };

    return (
      <div
        data-slot="numeric-stepper"
        className={cn('inline-flex items-center gap-1', className)}
      >
        <Button
          type="button"
          variant="ghost"
          mode="icon"
          size={buttonSize}
          tabIndex={-1}
          disabled={!canDecrement}
          aria-label={decrementLabel}
          title={`${decrementLabel} (↓)`}
          onPointerDown={(event) => {
            event.preventDefault();
            startHold(-1);
          }}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onClick={() => handleButtonClick(-1)}
        >
          <Minus aria-hidden="true" />
        </Button>

        <NumericFormat
          data-slot="input"
          role="spinbutton"
          aria-valuemin={effectiveMin}
          aria-valuemax={max}
          aria-valuenow={currentNumber}
          inputMode={decimalScale === 0 ? 'numeric' : 'decimal'}
          value={value ?? ''}
          valueIsNumericString={typeof value === 'string'}
          allowNegative={allowNegative}
          decimalScale={decimalScale}
          thousandSeparator={
            thousandSeparator ?? inputSeparators.thousandSeparator
          }
          decimalSeparator={
            decimalSeparator ?? inputSeparators.decimalSeparator
          }
          disabled={disabled}
          readOnly={readOnly}
          onValueChange={handleValueChange}
          onKeyDown={handleSpinKeyDown}
          onFocus={(event) => {
            event.currentTarget.select();
            onFocus?.(event);
          }}
          onBlur={(event) => {
            if (currentNumber !== undefined) {
              const clamped = clampNumericValue(
                currentNumber,
                effectiveMin,
                max,
                decimalScale,
              );
              if (clamped !== currentNumber) {
                onValueChange?.(clamped);
              }
            }
            onBlur?.(event);
          }}
          className={cn(
            inputVariants({ variant: 'ghost' }),
            STEPPER_INPUT_SIZE_CLASS[resolvedVariant],
            'text-center font-medium tabular-nums focus-visible:border-ring',
            warning &&
              'border-[var(--color-warning-accent,var(--color-yellow-500))] focus-visible:border-[var(--color-warning-accent,var(--color-yellow-500))] focus-visible:ring-[var(--color-warning-accent,var(--color-yellow-500))]/30',
          )}
          {...props}
        />

        <Button
          type="button"
          variant="ghost"
          mode="icon"
          size={buttonSize}
          tabIndex={-1}
          disabled={!canIncrement}
          aria-label={incrementLabel}
          title={`${incrementLabel} (↑)`}
          onPointerDown={(event) => {
            event.preventDefault();
            startHold(1);
          }}
          onPointerUp={stopHold}
          onPointerLeave={stopHold}
          onPointerCancel={stopHold}
          onClick={() => handleButtonClick(1)}
        >
          <Plus aria-hidden="true" />
        </Button>
      </div>
    );
  }

  return (
    <NumericFormat
      data-slot="input"
      value={value ?? ''}
      valueIsNumericString={typeof value === 'string'}
      allowNegative={allowNegative}
      decimalScale={decimalScale}
      thousandSeparator={thousandSeparator ?? inputSeparators.thousandSeparator}
      decimalSeparator={decimalSeparator ?? inputSeparators.decimalSeparator}
      disabled={disabled}
      readOnly={readOnly}
      min={min}
      max={max}
      step={step}
      onValueChange={handleValueChange}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      className={cn(
        inputVariants({ variant }),
        'text-right tabular-nums',
        warning &&
          'border-[var(--color-warning-accent,var(--color-yellow-500))] focus-visible:border-[var(--color-warning-accent,var(--color-yellow-500))] focus-visible:ring-[var(--color-warning-accent,var(--color-yellow-500))]/30',
        className,
      )}
      {...props}
    />
  );
}
