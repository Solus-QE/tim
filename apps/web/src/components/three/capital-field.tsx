'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';

const FieldCanvas = dynamic(() => import('./field-canvas'), { ssr: false });

/**
 * The capital field: gated loader for the WebGL layer. Mounts nothing under
 * prefers-reduced-motion or without WebGL (the page's static decor stands
 * alone), and waits for idle so the canvas never competes with LCP. The
 * pathname prop lets the scroll director rebuild its scene triggers on
 * client navigations within the marketing layout.
 */
export function CapitalField() {
  const pathname = usePathname();
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!supportsWebGL()) return;

    let idleId: number | undefined;
    let timerId: number | undefined;
    const go = () => setReady(true);
    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(go, { timeout: 1200 });
    } else {
      timerId = window.setTimeout(go, 350);
    }
    return () => {
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, []);

  if (!ready) return null;
  return <FieldCanvas pathname={pathname} />;
}

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}
