import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-sans text-sm font-semibold tracking-tight transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/40 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        // Monochrome workhorse pill: white-on-dark by default, dark-on-light
        // when a light band/theme is active (it follows the ink/canvas tokens),
        // matching V7's white "Book a demo" CTA.
        primary: 'bg-ink text-canvas hover:bg-ink/90',
        // Legacy gradient key collapses to the workhorse pill.
        gradient: 'bg-ink text-canvas hover:bg-ink/90',
        // The single accent, as a fill.
        accent: 'bg-brand text-brand-fg hover:bg-brand/90',
        // Subtle bordered pill on the surrounding surface.
        secondary:
          'border border-line-strong bg-transparent text-ink hover:bg-ink/[0.06]',
        outline:
          'border border-ink/30 bg-transparent text-ink hover:bg-ink/[0.06] hover:border-ink/50',
        ghost: 'text-ink-muted hover:text-ink hover:bg-ink/[0.06]',
        link: 'rounded-none text-brand underline underline-offset-[3px] decoration-1 decoration-brand/50 hover:decoration-brand',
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
