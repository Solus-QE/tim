import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  // Press physics live on the base so every pill in the app shares the same
  // touch: a one-pixel hover lift on filled/bordered variants, a quick scale
  // dip on press. transition-transform keeps both buttery; reduced motion
  // collapses them globally.
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-sans text-sm font-semibold tracking-tight transition-[color,background-color,border-color,transform,box-shadow] duration-200 active:scale-[0.97] active:duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        // The orange workhorse pill. White-on-orange is held to button-size
        // semibold text only; orange TEXT elsewhere uses accent-muted.
        primary:
          'bg-accent text-brand-fg hover:-translate-y-px hover:bg-accent-hover active:translate-y-0',
        // Legacy keys collapse to the workhorse pill.
        gradient:
          'bg-accent text-brand-fg hover:-translate-y-px hover:bg-accent-hover active:translate-y-0',
        accent:
          'bg-accent text-brand-fg hover:-translate-y-px hover:bg-accent-hover active:translate-y-0',
        // Neutral bordered pill on the surrounding surface.
        secondary:
          'border border-line-strong bg-transparent text-ink hover:-translate-y-px hover:bg-ink/[0.06] active:translate-y-0',
        outline:
          'border border-ink/30 bg-transparent text-ink hover:-translate-y-px hover:bg-ink/[0.06] hover:border-ink/50 active:translate-y-0',
        ghost: 'text-ink-muted hover:text-ink hover:bg-ink/[0.06]',
        link: 'rounded-none text-accent-muted underline underline-offset-[3px] decoration-1 decoration-accent/50 hover:decoration-accent-muted active:scale-100',
      },
      size: {
        default: 'h-11 px-6',
        sm: 'h-9 px-5 text-[13px]',
        lg: 'h-12 px-8 text-[15px]',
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
