import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-none font-mono text-[13px] font-medium tracking-tight transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:pointer-events-none disabled:border-transparent disabled:bg-canvas-card disabled:text-ink-subtle',
  {
    variants: {
      variant: {
        primary: 'bg-ink text-canvas hover:bg-ink/90',
        accent: 'bg-accent text-accent-fg hover:bg-accent/90',
        secondary:
          'bg-transparent text-ink border border-line hover:bg-ink/[0.04] hover:border-line-strong',
        outline:
          'border border-line-strong bg-transparent text-ink hover:bg-ink/[0.04]',
        ghost: 'text-ink-muted hover:text-ink hover:bg-ink/[0.04]',
        link: 'text-ink underline underline-offset-4 decoration-line hover:decoration-line-strong',
      },
      size: {
        default: 'h-10 px-5',
        sm: 'h-9 px-3.5',
        lg: 'h-11 px-7 text-[15px]',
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
