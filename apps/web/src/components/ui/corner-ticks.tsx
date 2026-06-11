import { cn } from '@/lib/utils';

const CORNERS = [
  'left-0 top-0 -translate-x-1/2 -translate-y-1/2',
  'right-0 top-0 translate-x-1/2 -translate-y-1/2',
  'left-0 bottom-0 -translate-x-1/2 translate-y-1/2',
  'right-0 bottom-0 translate-x-1/2 translate-y-1/2',
] as const;

/**
 * Registration marks: four hairline crosshairs centered on the corners of a
 * framed element, like crop marks on a press sheet. The host element needs
 * `relative` (plus `group` if the hover accent is wanted) and the marks must
 * sit OUTSIDE any overflow-hidden frame, so wrap clipped cards rather than
 * placing this inside them. Purely decorative.
 */
export function CornerTicks({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-0 z-10 text-line-strong transition-colors duration-300 group-hover:text-accent',
        className,
      )}
    >
      {CORNERS.map((pos) => (
        <span key={pos} className={cn('absolute h-2 w-2', pos)}>
          <svg viewBox="0 0 8 8" className="h-full w-full" fill="none">
            <path d="M4 0v8M0 4h8" stroke="currentColor" strokeWidth="1" />
          </svg>
        </span>
      ))}
    </span>
  );
}
