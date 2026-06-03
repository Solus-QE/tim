import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-sm font-sans text-sm font-semibold tracking-tight transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/50 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        // Solid-ink workhorse — near-black on paper (cream on black in dark).
        primary: 'bg-ink text-canvas hover:bg-ink/85',
        // No more gradient CTA — collapses to the solid-ink workhorse.
        gradient: 'bg-ink text-canvas hover:bg-ink/85',
        // The single accent, as a fill (navy).
        accent: 'bg-brand text-brand-fg hover:bg-brand/90',
        // Bordered, paper background.
        secondary:
          'border border-line-strong bg-transparent text-ink hover:bg-ink/[0.04]',
        outline:
          'border border-ink/35 bg-transparent text-ink hover:bg-ink/[0.05] hover:border-ink/60',
        ghost: 'text-ink-muted hover:text-ink hover:bg-ink/[0.05]',
        link: 'text-brand underline underline-offset-[3px] decoration-1 decoration-brand/50 hover:decoration-brand',
      },
      size: {
        default: 'h-11 px-6',
        sm: 'h-9 px-4 text-[13px]',
        lg: 'h-12 px-7 text-[15px]',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: { variant: 'primary', size: 'default' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
