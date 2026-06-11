'use client';

import * as React from 'react';
import { Canvas } from '@react-three/fiber';
import { FieldScene } from './field-scene';

/**
 * The R3F shell around the capital field. Loaded only via next/dynamic
 * (ssr:false) from capital-field.tsx, so three never lands in the server
 * bundle or the initial chunk. `flat` keeps tone mapping off: token colors
 * pass through exactly as authored.
 */
export default function FieldCanvas({ pathname }: { pathname: string }) {
  const [active, setActive] = React.useState(true);

  React.useEffect(() => {
    const onVisibility = () => setActive(!document.hidden);
    onVisibility();
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const perf = React.useMemo(readPerfProfile, []);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0">
      <Canvas
        flat
        frameloop={active ? 'always' : 'never'}
        dpr={perf.dpr}
        camera={{ position: [0, 0, 22], fov: 50, near: 0.1, far: 140 }}
        gl={{ antialias: false, alpha: true, powerPreference: 'high-performance' }}
      >
        <FieldScene pathname={pathname} nodeCount={perf.nodes} />
      </Canvas>
    </div>
  );
}

/** Adaptive budget: the field must stay fluid on low-power hardware. */
function readPerfProfile(): { nodes: number; dpr: [number, number] } {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const mem = nav.deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency || 4;
  if (mem <= 2 || cores <= 4) return { nodes: 150, dpr: [1, 1.25] };
  if (mem <= 4) return { nodes: 230, dpr: [1, 1.5] };
  return { nodes: 330, dpr: [1, 2] };
}
