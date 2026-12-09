import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

// Define input size variants
const inputVariants = cva(
  `
    flex w-full bg-background focus-visible:bg-background border border-input shadow-xs shadow-black/5 transition-[color,border-color,box-shadow,background-color] duration-200 ease-out text-foreground placeholder:text-muted-foreground/80
    focus-visible:ring-ring/30  focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px]     
    disabled:cursor-not-allowed disabled:opacity-60 
    [&[readonly]]:bg-muted/80 [&[readonly]]:cursor-not-allowed
    file:h-full [&[type=file]]:py-0 file:border-solid file:border-input file:bg-transparent 
    file:font-medium file:not-italic file:text-foreground file:p-0 file:border-0 file:border-e
    aria-invalid:border-destructive/60 aria-invalid:ring-destructive/10 dark:aria-invalid:border-destructive dark:aria-invalid:ring-destructive/20
  `,
  {
    variants: {
      background: {
        field: 'bg-background',
        background: 'bg-background',
      },
      variant: {
        lg: 'h-[var(--admin-control-height-lg,2.5rem)] px-4 text-sm rounded-md file:pe-4 file:me-4',
        md: 'h-[var(--admin-control-height-md,2.125rem)] px-3 text-[0.8125rem] leading-(--text-sm--line-height) rounded-md file:pe-3 file:me-3',
        sm: 'h-[var(--admin-control-height-sm,1.75rem)] px-2.5 text-xs rounded-md file:pe-2.5 file:me-2.5',
        header:
          'h-[var(--admin-control-height-md,2.125rem)] rounded-md border-current/25 bg-transparent px-3 text-[0.8125rem] text-inherit shadow-none focus-visible:!bg-transparent focus-visible:border-current/50 focus-visible:ring-current/20 file:pe-3 file:me-3',
        ghost:
          'h-[var(--admin-control-height-md,2.125rem)] rounded-md border-transparent bg-transparent px-2.5 text-[0.8125rem] leading-(--text-sm--line-height) shadow-none hover:bg-accent/60 focus-visible:bg-background file:pe-2.5 file:me-2.5',
        'ghost-underline':
          'h-[var(--admin-control-height-md,2.125rem)] rounded-none border-0 border-b border-input bg-transparent px-0 text-[0.8125rem] leading-(--text-sm--line-height) shadow-none hover:bg-transparent focus-visible:border-b-2 focus-visible:border-b-primary focus-visible:bg-transparent focus-visible:ring-0 aria-invalid:border-b-destructive aria-invalid:ring-0 file:pe-2.5 file:me-2.5',
      },
    },
    defaultVariants: {
      background: 'field',
      variant: 'md',
    },
  },
);

const inputAddonVariants = cva(
  'flex items-center shrink-0 justify-center bg-muted border border-input shadow-xs shadow-[rgba(0,0,0,0.05)] text-secondary-foreground [&_svg]:text-secondary-foreground/60',
  {
    variants: {
      variant: {
        sm: 'rounded-md h-[var(--admin-control-height-sm,1.75rem)] min-w-[var(--admin-control-height-sm,1.75rem)] text-xs px-2.5 [&_svg:not([class*=size-])]:size-3.5',
        md: 'rounded-md h-[var(--admin-control-height-md,2.125rem)] min-w-[var(--admin-control-height-md,2.125rem)] px-3 text-[0.8125rem] leading-(--text-sm--line-height) [&_svg:not([class*=size-])]:size-4.5',
        lg: 'rounded-md h-[var(--admin-control-height-lg,2.5rem)] min-w-[var(--admin-control-height-lg,2.5rem)] px-4 text-sm [&_svg:not([class*=size-])]:size-4.5',
      },
      mode: {
        default: '',
        icon: 'px-0 justify-center',
      },
    },
    defaultVariants: {
      variant: 'md',
      mode: 'default',
    },
  },
);

const inputGroupVariants = cva(
  `
    flex items-stretch
    [&_[data-slot=input]]:grow
    [&_[data-slot=input-addon]:has(+[data-slot=input])]:rounded-e-none [&_[data-slot=input-addon]:has(+[data-slot=input])]:border-e-0
    [&_[data-slot=input-addon]:has(+[data-slot=datefield])]:rounded-e-none [&_[data-slot=input-addon]:has(+[data-slot=datefield])]:border-e-0 
    [&_[data-slot=input]+[data-slot=input-addon]]:rounded-s-none [&_[data-slot=input]+[data-slot=input-addon]]:border-s-0
    [&_[data-slot=input-addon]:has(+[data-slot=button])]:rounded-e-none
    [&_[data-slot=input]+[data-slot=button]]:rounded-s-none
    [&_[data-slot=button]+[data-slot=input]]:rounded-s-none
    [&_[data-slot=input-addon]+[data-slot=input]]:rounded-s-none
    [&_[data-slot=input-addon]+[data-slot=datefield]]:[&_[data-slot=input]]:rounded-s-none
    [&_[data-slot=datefield]:has(+[data-slot=input-addon])]:[&_[data-slot=input]]:rounded-e-none
    [&_[data-slot=input]:has(+[data-slot=button])]:rounded-e-none
    [&_[data-slot=input]:has(+[data-slot=input-addon])]:rounded-e-none
    [&_[data-slot=datefield]]:grow
    [&_[data-slot=datefield]+[data-slot=input-addon]]:rounded-s-none [&_[data-slot=datefield]+[data-slot=input-addon]]:border-s-0
  `,
  {
    variants: {},
    defaultVariants: {},
  },
);

const inputWrapperVariants = cva(
  `
    flex items-center gap-1.5
    has-[:focus-visible]:ring-ring/30
    has-[:focus-visible]:border-ring
    has-[:focus-visible]:outline-none
    has-[:focus-visible]:ring-[3px]
    has-[:focus-visible]:bg-background

    [&_[data-slot=datefield]]:grow 
    [&_[data-slot=input]]:data-focus-within:ring-transparent  
    [&_[data-slot=input]]:data-focus-within:ring-0 
    [&_[data-slot=input]]:data-focus-within:border-0 
    [&_[data-slot=input]]:flex 
    [&_[data-slot=input]]:w-full 
    [&_[data-slot=input]]:outline-none 
    [&_[data-slot=input]]:transition-colors 
    [&_[data-slot=input]]:text-foreground
    [&_[data-slot=input]]:placeholder:text-muted-foreground 
    [&_[data-slot=input]]:border-0 
    [&_[data-slot=input]]:bg-transparent 
    [&_[data-slot=input]]:p-0
    [&_[data-slot=input]]:shadow-none 
    [&_[data-slot=input]]:focus-visible:ring-0 
    [&_[data-slot=input]]:h-auto 
    [&_[data-slot=input]]:disabled:cursor-not-allowed
    [&_[data-slot=input]]:disabled:opacity-50    

    [&_svg]:text-muted-foreground 
    [&_svg]:shrink-0
  `,
  {
    variants: {
      variant: {
        sm: 'gap-1.25 [&_svg:not([class*=size-])]:size-3.5',
        md: 'gap-1.5 [&_svg:not([class*=size-])]:size-4',
        lg: 'gap-1.5 [&_svg:not([class*=size-])]:size-4',
        header:
          'gap-1.5 border-current/25 bg-transparent text-inherit shadow-none has-[:focus-visible]:!bg-transparent has-[:focus-visible]:border-current/50 has-[:focus-visible]:ring-current/20 [&_svg:not([class*=size-])]:size-4 [&_svg]:text-current/60 [&_[data-slot=input]]:!text-inherit [&_[data-slot=input]]:placeholder:text-current/55 [&_[data-slot=input]]:focus-visible:!bg-transparent',
      },
    },
    defaultVariants: {
      variant: 'md',
    },
  },
);

function Input({
  className,
  type,
  variant,
  background,
  warning = false,
  ...props
}: React.ComponentProps<'input'> &
  VariantProps<typeof inputVariants> & { warning?: boolean }) {
  return (
    <input
      data-slot="input"
      type={type}
      className={cn(
        inputVariants({ variant, background }),
        warning &&
          'border-[var(--color-warning-accent,var(--color-yellow-500))] focus-visible:border-[var(--color-warning-accent,var(--color-yellow-500))] focus-visible:ring-[var(--color-warning-accent,var(--color-yellow-500))]/30',
        className,
      )}
      {...props}
    />
  );
}

function InputAddon({
  className,
  variant,
  mode,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof inputAddonVariants>) {
  return (
    <div
      data-slot="input-addon"
      className={cn(inputAddonVariants({ variant, mode }), className)}
      {...props}
    />
  );
}

function InputGroup({
  className,
  ...props
}: React.ComponentProps<'div'> & VariantProps<typeof inputGroupVariants>) {
  return (
    <div
      data-slot="input-group"
      className={cn(inputGroupVariants(), className)}
      {...props}
    />
  );
}

function InputWrapper({
  className,
  variant,
  background,
  ...props
}: React.ComponentProps<'div'> &
  VariantProps<typeof inputWrapperVariants> & {
    background?: 'field' | 'background';
  }) {
  return (
    <div
      data-slot="input-wrapper"
      className={cn(
        inputVariants({ variant, background }),
        inputWrapperVariants({ variant }),
        className,
      )}
      {...props}
    />
  );
}

export {
  Input,
  InputAddon,
  InputGroup,
  InputWrapper,
  inputVariants,
  inputAddonVariants,
};
