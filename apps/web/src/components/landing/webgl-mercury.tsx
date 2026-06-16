'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/*
 * The monopo "organic 3D render" for real: a full-screen WebGL fragment shader
 * painting a flowing, LIT liquid-metal surface in the muted mercury palette
 * (deep forest + olive green, amber/gold, warm copper, oxblood) on a near-black
 * frame. The motion base is a domain-warped fBm — noise whose coordinates are
 * themselves displaced by noise — read as a churning liquid. What makes it look
 * THREE-DIMENSIONAL rather than flat noise is a real lighting model: the fBm
 * value is treated as a HEIGHT FIELD, a surface normal is reconstructed from its
 * screen-space gradient (finite differences), and the surface is lit with a
 * slowly orbiting directional light + a fixed key, a Blinn-Phong specular that
 * blooms near-white, and a fresnel rim. Highlights rake across the ridges as the
 * light drifts; the form parallaxes toward the pointer. The base stays near-black
 * so the dark frame and type legibility survive — only the lit form climbs bright.
 *
 * Cheap and safe: one full-screen quad, devicePixelRatio capped, the RAF loop
 * paused whenever the field is off-screen (IntersectionObserver) or the tab is
 * hidden. Under prefers-reduced-motion it draws a single static frame and stops.
 * If WebGL is unavailable the component reports failure via onUnsupported so the
 * caller can keep its CSS fallback visible. Decorative only (aria-hidden).
 */

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;
uniform float uIntensity;
uniform float uSeed;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
// Few-octave fBm -> large, SMOOTH folds (satin / soft liquid, not sharp marble).
// Three octaves: the field is soft enough that a fourth adds detail the blur and
// lighting wash out anyway, so we drop it to cut per-pixel cost (silk() calls fbm
// up to nine times per fragment for the height + normal samples).
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}

// A smooth flowing "silk" height field: a gentle LOW-frequency domain warp so the
// folds read big and creamy (monopo's hero is soft-focus satin, not sharp noise),
// slowly advected by time.
float silk(vec2 p, float t) {
  vec2 q = vec2(fbm(p + vec2(0.0, t * 0.6)), fbm(p + vec2(4.7, -t * 0.5)));
  return fbm(p + 1.2 * q + vec2(t * 0.25, t * 0.1));
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes.xy;
  float aspect = uRes.x / uRes.y;

  // Aspect-correct, centered space. Gentle pointer parallax separates the planes.
  vec2 P = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
  P += uPointer * 0.05;

  float t = uTime * 0.02;            // slow, luxurious drift

  // ---- Smooth satin / liquid backdrop ---------------------------------------
  // Low domain scale => big soft folds across the frame (creamy, not marbled).
  vec2 p = P * 1.85 + uSeed;
  float h = silk(p, t);

  // Soft surface normal. A large z keeps the relief gentle, so the shading reads
  // creamy and out-of-focus rather than crunchy.
  float e = 0.05;
  float hx = silk(p + vec2(e, 0.0), t);
  float hy = silk(p + vec2(0.0, e), t);
  vec3 n = normalize(vec3(-(hx - h) / e, -(hy - h) / e, 2.6));

  // Half-lambert wrap light: no hard speculars, just a soft rolling sheen.
  vec3 L = normalize(vec3(cos(t * 0.8) * 0.5, 0.45, 0.78));
  float diff = clamp(dot(n, L) * 0.5 + 0.5, 0.0, 1.0);

  // Creamy olive-green -> amber/gold palette, driven by height + light.
  vec3 deep  = vec3(0.014, 0.020, 0.015);
  vec3 green = vec3(0.090, 0.155, 0.090);
  vec3 olive = vec3(0.34, 0.36, 0.17);
  vec3 amber = vec3(0.76, 0.55, 0.25);
  vec3 gold  = vec3(0.97, 0.76, 0.40);

  float tone = clamp(h * 0.72 + diff * 0.66 - 0.12, 0.0, 1.30);
  vec3 col = deep;
  col = mix(col, green, smoothstep(0.08, 0.46, tone));
  col = mix(col, olive, smoothstep(0.40, 0.78, tone));
  col = mix(col, amber, smoothstep(0.64, 0.98, tone));
  col = mix(col, gold,  smoothstep(0.90, 1.18, tone) * 0.85);

  // ---- Focal sphere (the monopo orb) ----------------------------------------
  // A large dark glossy ball, center-right, dark in the body with a warm amber
  // rim. Computed unconditionally (the mask is zero outside the disc).
  vec2 sc = vec2(0.36, 0.02);
  float sr = 0.74;
  vec2 sp = (P - sc) / sr;
  float sd = length(sp);
  float sphere = smoothstep(1.0, 0.9, sd);              // soft anti-aliased edge
  float sdc = min(sd, 1.0);
  float z = sqrt(max(0.0, 1.0 - sdc * sdc));
  vec3 sn = normalize(vec3(sp, z + 0.0001));
  vec3 sL = normalize(vec3(-0.5, 0.32, 0.5));
  float sdiff = clamp(dot(sn, sL) * 0.5 + 0.5, 0.0, 1.0);
  float rim = pow(1.0 - clamp(z, 0.0, 1.0), 1.9);
  vec3 sCol = mix(vec3(0.010, 0.014, 0.010), vec3(0.045, 0.055, 0.032), sdiff);
  sCol += mix(amber, gold, rim) * rim * 1.15;           // luminous amber -> gold rim
  sCol += gold * pow(sdiff, 10.0) * 0.20;               // one tight glassy sheen
  col = mix(col, sCol, sphere);

  // ---- Soft-focus finishing -------------------------------------------------
  // Gentle bloom so the lit silk and rim glow like a defocused render.
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col += amber * smoothstep(0.5, 1.05, lum) * 0.06;

  // Vignette into deep black at the edges (the monopo frame is mostly dark).
  float vig = smoothstep(1.35, 0.30, length(P));
  col *= mix(0.26, 1.0, vig);

  // Intensity dims further for quieter frames (callers pass down to 0.45).
  col *= mix(0.55, 1.0, clamp(uIntensity, 0.0, 1.0));

  // Whisper of dither to break banding on the smooth gradients.
  col += (hash(gl_FragCoord.xy + uTime) - 0.5) * 0.012;

  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    // Decorative component: a one-line warn is fine and saves a debugging round
    // trip if the GLSL ever stops compiling on some driver.
    // eslint-disable-next-line no-console
    console.warn('[mercury] shader compile failed:', gl.getShaderInfoLog(sh));
    gl.deleteShader(sh);
    return null;
  }
  return sh;
}

export function WebGLMercury({
  className,
  intensity = 1,
  seed = 0,
  onReady,
  onUnsupported,
}: {
  className?: string;
  intensity?: number;
  seed?: number;
  onReady?: () => void;
  onUnsupported?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl =
      (canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }) as
        | WebGLRenderingContext
        | null) ??
      (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
    if (!gl) {
      onUnsupported?.();
      return;
    }

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) {
      onUnsupported?.();
      return;
    }
    const prog = gl.createProgram();
    if (!prog) {
      onUnsupported?.();
      return;
    }
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      // eslint-disable-next-line no-console
      console.warn('[mercury] program link failed:', gl.getProgramInfoLog(prog));
      onUnsupported?.();
      return;
    }
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const aPos = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'uRes');
    const uTime = gl.getUniformLocation(prog, 'uTime');
    const uPointer = gl.getUniformLocation(prog, 'uPointer');
    const uIntensity = gl.getUniformLocation(prog, 'uIntensity');
    const uSeed = gl.getUniformLocation(prog, 'uSeed');
    gl.uniform1f(uIntensity, intensity);
    gl.uniform1f(uSeed, seed);

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    const resize = () => {
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Pointer parallax, lerped toward the live cursor.
    const target = { x: 0, y: 0 };
    const cur = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      target.x = (e.clientX / window.innerWidth) * 2 - 1;
      target.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    if (!reduce) window.addEventListener('pointermove', onMove, { passive: true });

    let onScreen = true;
    const io = new IntersectionObserver(
      (entries) => {
        onScreen = entries.some((en) => en.isIntersecting);
        if (onScreen && !reduce) start();
      },
      { rootMargin: '120px' },
    );
    io.observe(canvas);

    let raf = 0;
    let running = false;
    const draw = (tMs: number) => {
      cur.x += (target.x - cur.x) * 0.04;
      cur.y += (target.y - cur.y) * 0.04;
      gl.uniform1f(uTime, tMs * 0.001);
      gl.uniform2f(uPointer, cur.x, cur.y);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = (tMs: number) => {
      if (!running) return;
      if (onScreen && !document.hidden) draw(tMs);
      raf = requestAnimationFrame(loop);
    };
    const start = () => {
      if (running || reduce) return;
      running = true;
      raf = requestAnimationFrame(loop);
    };

    setReady(true);
    onReady?.();
    if (reduce) {
      draw(0);
    } else {
      start();
    }

    const onVis = () => {
      if (document.hidden) {
        running = false;
        cancelAnimationFrame(raf);
      } else if (onScreen) {
        start();
      }
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('visibilitychange', onVis);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.deleteBuffer(buf);
    };
    // intensity/seed are read once on mount; remounting the field for new values
    // is handled by the key/props of the caller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={cn(
        'absolute inset-0 h-full w-full transition-opacity duration-700',
        ready ? 'opacity-100' : 'opacity-0',
        className,
      )}
    />
  );
}
