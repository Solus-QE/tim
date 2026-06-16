'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { WebGLMercury } from './webgl-mercury';

/**
 * The monopo "organic 3D render". The primary layer is a real WebGL shader
 * (WebGLMercury) painting a domain-warped liquid-metal field that drifts and
 * parallaxes toward the pointer. Beneath it sits a pure-CSS lobe field (six
 * heavily-blurred screen-blended gradients) that renders instantly, carries
 * no-JS / no-WebGL visitors, and is hidden once the shader is live. The blur and
 * screen blend already read as flowing liquid, so the fallback skips the costly
 * SVG feDisplacementMap that used to warp it (a viewport-sized displacement map
 * is one of the most expensive filters and painted on every first load before the
 * shader took over). A radial scrim and film grain sit on top for cinematic
 * tooth. Decorative only (aria-hidden). `intensity` dims the colour for quieter
 * frames; `seed` offsets the field so repeated frames are distinct renders.
 */
export function MercuryField({
  className,
  intensity = 1,
  seed = 7,
}: {
  className?: string;
  intensity?: number;
  seed?: number;
}) {
  const [shaderLive, setShaderLive] = useState(false);
  const [failed, setFailed] = useState(false);
  // Hide the CSS lobes once the shader is live (it is covered by the opaque
  // canvas anyway, so we also stop its work).
  const showLobes = failed || !shaderLive;

  return (
    <div
      aria-hidden
      className={cn('pointer-events-none absolute inset-0 overflow-hidden bg-black', className)}
    >
      {/* CSS fallback: instant paint, no-JS / no-WebGL colour. */}
      <div
        className={cn(
          'absolute inset-0 transition-opacity duration-700',
          showLobes ? 'opacity-100' : 'opacity-0',
        )}
      >
        <div
          className="mercury-warp absolute left-1/2 top-1/2 h-[132vmin] w-[132vmin] -translate-x-1/2 -translate-y-1/2"
          style={{ opacity: intensity }}
        >
          <div className="mercury-blob mercury-e" />
          <div className="mercury-blob mercury-a" />
          <div className="mercury-blob mercury-c" />
          <div className="mercury-blob mercury-d" />
          <div className="mercury-blob mercury-b" />
          <div className="mercury-blob mercury-f" />
          <div className="mercury-sheen" />
        </div>
      </div>

      {/* Real GPU liquid render on top. */}
      <WebGLMercury
        intensity={intensity}
        seed={seed}
        onReady={() => setShaderLive(true)}
        onUnsupported={() => setFailed(true)}
      />

      {/* Sink the form into black space at the FAR edges only, plus cinematic
          grain. Center stays fully transparent so the lit form reads at full
          luminance; we only darken the outer frame. */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_72%_66%_at_50%_46%,transparent_0%,transparent_52%,rgba(0,0,0,0.28)_82%,#000_100%)]" />
      <div className="grain absolute inset-0" />
    </div>
  );
}
