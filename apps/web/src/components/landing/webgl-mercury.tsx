'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/*
 * The monopo "organic 3D render" for real: a full-screen WebGL fragment shader
 * painting a flowing liquid-metal field in the muted mercury palette (deep
 * forest + olive green, amber/gold, warm copper, oxblood) on black. The form is
 * a domain-warped fBm — noise whose coordinates are themselves displaced by
 * noise — which reads as a slowly churning liquid, not a stack of gradient
 * blobs. It drifts on its own clock and parallaxes toward the pointer, giving
 * the dark frame depth as the cursor moves (the same trick monopo.vn runs on its
 * WebGL2 canvas + Locomotive parallax).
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
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 6; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes.xy;
  float aspect = uRes.x / uRes.y;
  vec2 p = uv;
  p.x *= aspect;
  p *= 1.5;
  p += uSeed;
  p += uPointer * 0.20;

  float t = uTime * 0.05;

  // Domain warp: two layers of fBm displacement for a churning liquid.
  vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, -t)));
  vec2 r = vec2(
    fbm(p + 1.9 * q + vec2(1.7, 9.2) + 0.15 * t),
    fbm(p + 1.9 * q + vec2(8.3, 2.8) - 0.12 * t)
  );
  float f = fbm(p + 2.0 * r);

  // Mercury palette: monopo's dark register — a near-black field with only
  // FAINT, muted wisps of forest/olive green, dim amber light, and copper as a
  // rare minority accent. The darkness is the composition; the colour is a
  // whisper, never a hot lava field.
  vec3 base = vec3(0.012, 0.018, 0.015);
  vec3 forest = vec3(0.05, 0.14, 0.085);
  vec3 olive = vec3(0.24, 0.32, 0.15);
  vec3 amber = vec3(0.62, 0.44, 0.19);
  vec3 copper = vec3(0.40, 0.16, 0.09);
  float m1 = smoothstep(0.22, 0.74, f);
  float m2 = smoothstep(0.56, 0.98, f);
  float m3 = smoothstep(0.68, 1.06, length(r));
  float m4 = smoothstep(0.94, 1.30, q.x + length(r) * 0.4);
  vec3 col = base;
  col = mix(col, forest, m1);
  col = mix(col, olive, m2 * 0.78);
  col = mix(col, amber, m3 * 0.52);
  col = mix(col, copper, m4 * 0.6);

  // Faint specular where the warp folds tightly.
  float spec = pow(clamp(length(r) - 0.56, 0.0, 1.0), 2.5);
  col += vec3(0.9, 0.78, 0.5) * spec * 0.22;

  // Deep vignette into black (monopo's frame is mostly black space).
  vec2 d = uv - 0.5;
  d.x *= aspect;
  col *= smoothstep(0.92, 0.10, length(d));
  col *= 0.74 * uIntensity;

  // Whisper of grain to break banding.
  col += (hash(gl_FragCoord.xy + uTime) - 0.5) * 0.022;

  gl_FragColor = vec4(col, 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type);
  if (!sh) return null;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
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
