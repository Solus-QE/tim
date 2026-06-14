'use client';

/**
 * The capital field's scene graph: glow-sprite nodes, hairline links, and
 * ember flow streams, all driven by FieldSim and the scroll director. THREE
 * objects are built imperatively (useMemo + <primitive>) rather than via
 * three-intrinsic JSX, keeping the type and lint surface plain React.
 *
 * Colors come from the CSS --field-* tokens (the same trick InteractiveDots
 * uses), so the field re-skins itself when the theme class flips: additive
 * light emission on obsidian, normal-blended drafting ink on light.
 */

import * as React from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { FieldSim, type PointerState } from './field-sim';
import { clusterCenters, mulberry32, type Extents, type Weights } from './field-states';
import { useScrollDirector } from './use-scroll-director';
import { CHAIN_TAMPER_EVENT, type ChainTamperDetail } from '@/lib/field-events';
import {
  NODE_VERTEX,
  NODE_FRAGMENT,
  LINK_VERTEX,
  LINK_FRAGMENT,
  FLOW_VERTEX,
  FLOW_FRAGMENT,
} from './shaders';

const FLOW_CURVES = 10;
const FLOW_HEADS = 84;
const FLOW_GHOSTS = 4;

const scratchVec = new THREE.Vector3();

export function FieldScene({
  pathname,
  nodeCount,
}: {
  pathname: string;
  nodeCount: number;
}) {
  const { viewport } = useThree();
  const weightsRef = React.useRef<Weights>({
    hero: 1,
    mechanism: 0,
    product: 0,
    proof: 0,
    cta: 0,
  });
  useScrollDirector(weightsRef, pathname);

  const field = React.useMemo(() => createField(nodeCount), [nodeCount]);
  React.useEffect(() => () => field.dispose(), [field]);

  // Viewport (world units at z=0) -> formation extents and flow curves.
  React.useEffect(() => {
    field.setExtents({ w: viewport.width / 2, h: viewport.height / 2 });
  }, [field, viewport.width, viewport.height]);

  React.useEffect(() => {
    field.nodeMat.uniforms.uPixelRatio!.value = viewport.dpr;
    field.flowMat.uniforms.uPixelRatio!.value = viewport.dpr;
  }, [field, viewport.dpr]);

  // Re-read token colors when the theme class flips.
  React.useEffect(() => {
    field.readTheme();
    const watcher = new MutationObserver(() => field.readTheme());
    watcher.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });
    return () => watcher.disconnect();
  }, [field]);

  // Chain fracture, driven by the landing page's tamper demo. `target`
  // follows the toggle, `current` eases toward it each frame, and the
  // mechanism weight gates the visible amount, so scrolling away from the
  // chain dissolves the break without any extra bookkeeping.
  const fractureRef = React.useRef({ target: 0, current: 0, at: 0.25 });
  React.useEffect(() => {
    const onTamper = (e: Event) => {
      const detail = (e as CustomEvent<ChainTamperDetail>).detail;
      if (!detail) return;
      fractureRef.current.target = detail.tampered ? 1 : 0;
      fractureRef.current.at = detail.count > 0 ? detail.index / detail.count : 0.25;
    };
    window.addEventListener(CHAIN_TAMPER_EVENT, onTamper);
    return () => window.removeEventListener(CHAIN_TAMPER_EVENT, onTamper);
  }, []);

  // Pointer in NDC; unprojected to the z=0 plane each frame.
  const pointerNdc = React.useRef({ x: 0, y: 0, active: false });
  React.useEffect(() => {
    const onMove = (e: PointerEvent) => {
      pointerNdc.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerNdc.current.y = -(e.clientY / window.innerHeight) * 2 + 1;
      pointerNdc.current.active = true;
    };
    const onLeave = () => {
      pointerNdc.current.active = false;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('blur', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('blur', onLeave);
    };
  }, []);

  const pointerWorld = React.useRef(new THREE.Vector3());

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 1 / 30);
    const t = state.clock.elapsedTime;
    const w = weightsRef.current;
    const ext: Extents = {
      w: state.viewport.width / 2,
      h: state.viewport.height / 2,
    };

    // Pointer NDC -> the z=0 plane the field lives on.
    const ndc = pointerNdc.current;
    let pointerActive = false;
    if (ndc.active) {
      const v = scratchVec.set(ndc.x, ndc.y, 0.5).unproject(state.camera);
      const dir = v.sub(state.camera.position).normalize();
      if (Math.abs(dir.z) > 1e-4) {
        const k = -state.camera.position.z / dir.z;
        if (k > 0) {
          pointerWorld.current.set(
            state.camera.position.x + dir.x * k,
            state.camera.position.y + dir.y * k,
            0,
          );
          pointerActive = true;
        }
      }
    }
    const pointer: PointerState = {
      x: pointerWorld.current.x,
      y: pointerWorld.current.y,
      active: pointerActive,
    };

    // Fracture eases toward the tamper toggle; the mechanism weight gates it.
    const fr = fractureRef.current;
    fr.current += (fr.target - fr.current) * Math.min(1, dt * 2.5);
    const fractureAmt = fr.current * w.mechanism;

    // Nodes.
    field.sim.step(dt, t, w, pointer, fractureAmt, fr.at);
    field.posAttr.needsUpdate = true;

    // Links: the chain scene wants them bold, the recede scene faint.
    const linkGain = 0.55 + w.mechanism * 1.1 - w.product * 0.45;
    let linkCount = 0;
    if (linkGain > 0.05) {
      linkCount = field.sim.links(
        field.linkPositions,
        field.linkAlphas,
        field.linkBreaks,
        field.maxLinks,
        Math.min(ext.w, ext.h) * 0.21,
        pointer,
        fractureAmt,
        fr.at,
      );
    }
    field.linkGeo.setDrawRange(0, linkCount * 2);
    field.linkPosAttr.needsUpdate = true;
    field.linkAlphaAttr.needsUpdate = true;
    field.linkBreakAttr.needsUpdate = true;
    field.linkMat.uniforms.uGain!.value =
      field.tuning.linkAlpha * Math.max(0.12, linkGain);

    // Flow streams: visible while capital converges and orbits.
    const flowGain = Math.min(1, w.proof + w.cta * 0.55);
    field.stepFlows(dt, flowGain);

    // Node uniforms.
    const nu = field.nodeMat.uniforms;
    nu.uTime!.value = t;
    nu.uDim!.value = w.product;
    nu.uFracture!.value = fractureAmt;
    nu.uFractureAt!.value = fr.at;
    (nu.uPointer!.value as THREE.Vector3).copy(pointerWorld.current);
    nu.uPointerActive!.value +=
      ((pointerActive ? 1 : 0) - (nu.uPointerActive!.value as number)) *
      Math.min(1, dt * 6);

    // Camera: scene dolly plus a soft pointer parallax.
    const cam = state.camera;
    const camZ = 22 + w.product * 5 - w.mechanism * 1.5 - w.cta * 1.0;
    cam.position.z += (camZ - cam.position.z) * Math.min(1, dt * 2.2);
    cam.position.x += (ndc.x * 0.9 - cam.position.x) * Math.min(1, dt * 1.6);
    cam.position.y += (ndc.y * 0.55 - cam.position.y) * Math.min(1, dt * 1.6);
    cam.lookAt(0, 0, 0);
  });

  return <primitive object={field.group} />;
}

/* ── assembly ─────────────────────────────────────────────────────────── */

interface FlowHead {
  curve: number;
  t: number;
  speed: number;
  phase: number;
}

function createField(count: number) {
  const sim = new FieldSim(count, { w: 16, h: 9 });

  // Nodes: one Points cloud, population-tinted in the shader.
  const nodeGeo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(sim.positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  nodeGeo.setAttribute('position', posAttr);
  nodeGeo.setAttribute(
    'aKind',
    new THREE.BufferAttribute(Float32Array.from(sim.kinds), 1),
  );
  nodeGeo.setAttribute(
    'aSeed',
    new THREE.BufferAttribute(Float32Array.from(sim.seeds), 1),
  );
  // Chain position (i / (n-1)): identical to the mechanism formation's
  // layout, so the fracture shader knows which side of the forged block
  // each node falls on.
  const chainPos = new Float32Array(count);
  for (let i = 0; i < count; i++) chainPos[i] = count > 1 ? i / (count - 1) : 0;
  nodeGeo.setAttribute('aChainPos', new THREE.BufferAttribute(chainPos, 1));
  const nodeMat = new THREE.ShaderMaterial({
    vertexShader: NODE_VERTEX,
    fragmentShader: NODE_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uSize: { value: 3.4 },
      uDim: { value: 0 },
      uPointer: { value: new THREE.Vector3() },
      uPointerActive: { value: 0 },
      uFracture: { value: 0 },
      uFractureAt: { value: 0.25 },
      uInvestor: { value: new THREE.Color('#4db8ff') },
      uTrader: { value: new THREE.Color('#ff5e1f') },
      uNode: { value: new THREE.Color('#f0e3de') },
      uDanger: { value: new THREE.Color('#f4756a') },
    },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const nodes = new THREE.Points(nodeGeo, nodeMat);
  nodes.frustumCulled = false;

  // Links: hairline segments, per-vertex alpha, capped buffer.
  const maxLinks = count * 3;
  const linkPositions = new Float32Array(maxLinks * 6);
  const linkAlphas = new Float32Array(maxLinks * 2);
  const linkGeo = new THREE.BufferGeometry();
  const linkPosAttr = new THREE.BufferAttribute(linkPositions, 3);
  linkPosAttr.setUsage(THREE.DynamicDrawUsage);
  linkGeo.setAttribute('position', linkPosAttr);
  const linkAlphaAttr = new THREE.BufferAttribute(linkAlphas, 1);
  linkAlphaAttr.setUsage(THREE.DynamicDrawUsage);
  linkGeo.setAttribute('aAlpha', linkAlphaAttr);
  const linkBreaks = new Float32Array(maxLinks * 2);
  const linkBreakAttr = new THREE.BufferAttribute(linkBreaks, 1);
  linkBreakAttr.setUsage(THREE.DynamicDrawUsage);
  linkGeo.setAttribute('aBreak', linkBreakAttr);
  linkGeo.setDrawRange(0, 0);
  const linkMat = new THREE.ShaderMaterial({
    vertexShader: LINK_VERTEX,
    fragmentShader: LINK_FRAGMENT,
    uniforms: {
      uColor: { value: new THREE.Color('#f0e3de') },
      uDanger: { value: new THREE.Color('#f4756a') },
      uGain: { value: 0.16 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const links = new THREE.LineSegments(linkGeo, linkMat);
  links.frustumCulled = false;

  // Flows: stream heads with fading ghost trails along bezier bridges.
  const flowCount = FLOW_HEADS * FLOW_GHOSTS;
  const flowPositions = new Float32Array(flowCount * 3);
  const flowAlphas = new Float32Array(flowCount);
  const flowSizes = new Float32Array(flowCount);
  const flowGeo = new THREE.BufferGeometry();
  const flowPosAttr = new THREE.BufferAttribute(flowPositions, 3);
  flowPosAttr.setUsage(THREE.DynamicDrawUsage);
  flowGeo.setAttribute('position', flowPosAttr);
  const flowAlphaAttr = new THREE.BufferAttribute(flowAlphas, 1);
  flowAlphaAttr.setUsage(THREE.DynamicDrawUsage);
  flowGeo.setAttribute('aAlpha', flowAlphaAttr);
  for (let i = 0; i < flowCount; i++) {
    flowSizes[i] = 3.6 * (1 - (i % FLOW_GHOSTS) * 0.18);
  }
  flowGeo.setAttribute('aSize', new THREE.BufferAttribute(flowSizes, 1));
  flowGeo.setDrawRange(0, 0);
  const flowMat = new THREE.ShaderMaterial({
    vertexShader: FLOW_VERTEX,
    fragmentShader: FLOW_FRAGMENT,
    uniforms: {
      uColor: { value: new THREE.Color('#ff5e1f') },
      uPixelRatio: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const flows = new THREE.Points(flowGeo, flowMat);
  flows.frustumCulled = false;

  const group = new THREE.Group();
  group.add(nodes, links, flows);

  const headRng = mulberry32(0xf70a);
  const heads: FlowHead[] = [];
  for (let i = 0; i < FLOW_HEADS; i++) {
    heads.push({
      curve: i % FLOW_CURVES,
      t: headRng(),
      speed: 0.045 + headRng() * 0.075,
      phase: headRng() * Math.PI * 2,
    });
  }

  let curves: THREE.QuadraticBezierCurve3[] = [];
  const setExtents = (ext: Extents) => {
    sim.setExtents(ext);
    const centers = clusterCenters(ext);
    const curveRng = mulberry32(0xa11c);
    curves = [];
    for (let i = 0; i < FLOW_CURVES; i++) {
      const arc = (i % 2 === 0 ? 1 : -1) * ext.h * (0.35 + curveRng() * 0.4);
      curves.push(
        new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(centers.investor, (curveRng() - 0.5) * ext.h * 0.5, -1),
          new THREE.Vector3(0, arc, -2),
          new THREE.Vector3(centers.trader, (curveRng() - 0.5) * ext.h * 0.5, -1),
        ),
      );
    }
  };
  setExtents({ w: 16, h: 9 });

  const stepFlows = (dt: number, gain: number) => {
    if (gain < 0.01) {
      flowGeo.setDrawRange(0, 0);
      return;
    }
    let p = 0;
    for (const head of heads) {
      head.t += dt * head.speed;
      if (head.t > 1) head.t -= 1;
      const curve = curves[head.curve]!;
      const pulse = 0.55 + 0.45 * Math.sin(head.t * 28 + head.phase);
      for (let g = 0; g < FLOW_GHOSTS; g++) {
        const tt = head.t - g * 0.016;
        curve.getPoint(tt < 0 ? tt + 1 : tt, scratchVec);
        flowPositions[p * 3] = scratchVec.x;
        flowPositions[p * 3 + 1] = scratchVec.y;
        flowPositions[p * 3 + 2] = scratchVec.z;
        flowAlphas[p] = (1 - g * 0.21) * pulse * gain;
        p++;
      }
    }
    flowGeo.setDrawRange(0, p);
    flowPosAttr.needsUpdate = true;
    flowAlphaAttr.needsUpdate = true;
  };

  const tuning = { linkAlpha: 0.16 };

  /** Pull --field-* tokens off <html> and re-skin the materials. */
  const readTheme = () => {
    const styles = getComputedStyle(document.documentElement);
    const channel = (name: string, fallback: string): THREE.Color => {
      const v = styles.getPropertyValue(name).trim().split(/\s+/).map(Number);
      return v.length === 3 && v.every(Number.isFinite)
        ? new THREE.Color(v[0]! / 255, v[1]! / 255, v[2]! / 255)
        : new THREE.Color(fallback);
    };
    (nodeMat.uniforms.uInvestor!.value as THREE.Color).copy(
      channel('--field-investor', '#4db8ff'),
    );
    (nodeMat.uniforms.uTrader!.value as THREE.Color).copy(
      channel('--field-trader', '#ff5e1f'),
    );
    (nodeMat.uniforms.uNode!.value as THREE.Color).copy(
      channel('--field-node', '#f0e3de'),
    );
    (linkMat.uniforms.uColor!.value as THREE.Color).copy(
      channel('--field-link', '#f0e3de'),
    );
    (flowMat.uniforms.uColor!.value as THREE.Color).copy(
      channel('--field-trader', '#ff5e1f'),
    );
    const danger = channel('--field-danger', '#f4756a');
    (nodeMat.uniforms.uDanger!.value as THREE.Color).copy(danger);
    (linkMat.uniforms.uDanger!.value as THREE.Color).copy(danger);
    const alpha = parseFloat(styles.getPropertyValue('--field-link-alpha'));
    tuning.linkAlpha = Number.isFinite(alpha) ? alpha : 0.16;

    // Obsidian glows; light draws in ink (additive over white is invisible).
    const dark = document.documentElement.classList.contains('dark');
    const blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    for (const mat of [nodeMat, linkMat, flowMat]) {
      if (mat.blending !== blending) {
        mat.blending = blending;
        mat.needsUpdate = true;
      }
    }
  };

  const dispose = () => {
    nodeGeo.dispose();
    linkGeo.dispose();
    flowGeo.dispose();
    nodeMat.dispose();
    linkMat.dispose();
    flowMat.dispose();
  };

  return {
    group,
    sim,
    maxLinks,
    posAttr,
    linkGeo,
    linkPosAttr,
    linkAlphaAttr,
    linkBreakAttr,
    linkPositions,
    linkAlphas,
    linkBreaks,
    nodeMat,
    linkMat,
    flowMat,
    tuning,
    setExtents,
    stepFlows,
    readTheme,
    dispose,
  };
}
