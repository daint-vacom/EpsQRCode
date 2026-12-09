'use client';

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

// Define CardContext
type CardContextType = {
  variant: 'default' | 'accent';
  sectionBorders: CardSectionBorders;
};

type CardSectionBorders = 'none' | 'default';

const CardContext = React.createContext<CardContextType>({
  variant: 'default',
  sectionBorders: 'none',
});

// Hook to use CardContext
const useCardContext = () => {
  const context = React.useContext(CardContext);
  if (!context) {
    throw new Error('useCardContext must be used within a Card component');
  }
  return context;
};

// Variants
const cardVariants = cva(
  'flex flex-col items-stretch rounded-[var(--radius-admin-card)] text-card-foreground',
  {
    variants: {
      variant: {
        default: 'border border-border bg-card',
        accent: 'bg-muted p-1',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

const cardHeaderVariants = cva(
  'flex min-h-[var(--admin-card-header-min-height)] flex-wrap items-center justify-between gap-[var(--admin-card-content-gap)] px-[var(--admin-card-padding)] py-[var(--admin-card-header-padding-y)]',
  {
    variants: {
      variant: {
        default: '',
        accent: '',
      },
      sectionBorders: {
        none: '',
        default: 'border-b border-border',
      },
    },
    defaultVariants: {
      variant: 'default',
      sectionBorders: 'none',
    },
  },
);

const cardContentVariants = cva(
  'grow p-[var(--admin-card-padding)] pt-[var(--admin-card-content-padding-top,var(--admin-card-padding))]',
  {
    variants: {
      variant: {
        default: '',
        accent:
          'rounded-t-[var(--radius-admin-card)] bg-card [&:last-child]:rounded-b-[var(--radius-admin-card)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

const cardTableVariants = cva('grid grow', {
  variants: {
    variant: {
      default: '',
      accent: 'rounded-[var(--radius-admin-card)] bg-card',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

const cardFooterVariants = cva(
  'flex min-h-[var(--admin-card-header-min-height)] items-center px-[var(--admin-card-padding)] py-[var(--admin-card-header-padding-y)]',
  {
    variants: {
      variant: {
        default: '',
        accent: 'mt-[2px] rounded-b-[var(--radius-admin-card)] bg-card',
      },
      sectionBorders: {
        none: '',
        default: 'border-t border-border',
      },
    },
    defaultVariants: {
      variant: 'default',
      sectionBorders: 'none',
    },
  },
);

// Card Component
function Card({
  className,
  variant = 'default',
  sectionBorders = 'none',
  ...props
}: React.HTMLAttributes<HTMLDivElement> &
  VariantProps<typeof cardVariants> & {
    sectionBorders?: CardSectionBorders;
  }) {
  return (
    <CardContext.Provider
      value={{
        variant: variant || 'default',
        sectionBorders: sectionBorders || 'none',
      }}
    >
      <div
        data-slot="card"
        className={cn(cardVariants({ variant }), className)}
        {...props}
      />
    </CardContext.Provider>
  );
}

// CardHeader Component
function CardHeader({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const { variant, sectionBorders } = useCardContext();
  return (
    <div
      data-slot="card-header"
      data-section-borders={sectionBorders}
      className={cn(cardHeaderVariants({ variant, sectionBorders }), className)}
      {...props}
    />
  );
}

// CardContent Component
function CardContent({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const { variant } = useCardContext();
  return (
    <div
      data-slot="card-content"
      className={cn(cardContentVariants({ variant }), className)}
      {...props}
    />
  );
}

// CardTable Component
function CardTable({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const { variant } = useCardContext();
  return (
    <div
      data-slot="card-table"
      className={cn(cardTableVariants({ variant }), className)}
      {...props}
    />
  );
}

// CardFooter Component
function CardFooter({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const { variant, sectionBorders } = useCardContext();
  return (
    <div
      data-slot="card-footer"
      className={cn(cardFooterVariants({ variant, sectionBorders }), className)}
      {...props}
    />
  );
}

// Other Components
function CardHeading({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="card-heading"
      className={cn('space-y-1', className)}
      {...props}
    />
  );
}

function CardToolbar({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="card-toolbar"
      className={cn('flex items-center gap-2.5', className)}
      {...props}
    />
  );
}

function CardTitle({
  className,
  ...props
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      data-slot="card-title"
      className={cn(
        'text-section-title font-semibold tracking-tight',
        className,
      )}
      {...props}
    />
  );
}

function CardDescription({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="card-description"
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  );
}

// Exports
export {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardHeading,
  CardTable,
  CardTitle,
  CardToolbar,
};
