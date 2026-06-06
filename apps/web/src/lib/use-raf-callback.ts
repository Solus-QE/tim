import { useCallback, useEffect, useRef } from 'react';

/**
 * Coalesce rapid calls into at most one invocation per animation frame, always
 * with the latest arguments. Pointer-move events fire several times per frame
 * on a fast mouse; without this each one would queue its own React render and
 * the cursor would trail behind. `schedule` is what you call on every event;
 * `cancel` drops a pending frame (pointer leave / unmount). The wrapped
 * callback can change between renders without re-subscribing or losing a frame.
 */
export function useRafCallback<A extends unknown[]>(
  callback: (...args: A) => void,
): { schedule: (...args: A) => void; cancel: () => void } {
  const cbRef = useRef(callback);
  cbRef.current = callback;
  const frame = useRef<number | null>(null);
  const latest = useRef<A | null>(null);

  const cancel = useCallback(() => {
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
  }, []);

  const schedule = useCallback((...args: A) => {
    latest.current = args;
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      if (latest.current) cbRef.current(...latest.current);
    });
  }, []);

  useEffect(() => cancel, [cancel]);

  return { schedule, cancel };
}
