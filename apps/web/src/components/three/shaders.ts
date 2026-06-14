/**
 * GLSL for the capital field, exported as strings so no bundler loader
 * config is needed. Node sprites are soft discs: additive light emission on
 * obsidian; the scene swaps the materials to normal blending on the light
 * theme, where the same shaders render as drafting ink. ShaderMaterial
 * prepends the precision and built-in uniforms/attributes.
 */

export const NODE_VERTEX = /* glsl */ `
  attribute float aKind;
  attribute float aSeed;
  attribute float aChainPos;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSize;
  uniform vec3 uPointer;
  uniform float uPointerActive;
  uniform float uFracture;
  uniform float uFractureAt;
  varying float vKind;
  varying float vGlow;
  varying float vFade;
  varying float vBreak;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float twinkle = 0.78 + 0.34 * sin(uTime * (0.5 + fract(aSeed * 7.0) * 0.6) + aSeed * 6.2831);
    float pd = distance(position.xy, uPointer.xy);
    float glow = uPointerActive * smoothstep(6.0, 0.0, pd);
    vKind = aKind;
    vGlow = glow;
    vFade = twinkle;
    vBreak = uFracture * step(uFractureAt, aChainPos);
    float size = uSize * uPixelRatio * twinkle * (1.0 + glow * 1.7);
    gl_PointSize = size * (24.0 / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;

export const NODE_FRAGMENT = /* glsl */ `
  uniform vec3 uInvestor;
  uniform vec3 uTrader;
  uniform vec3 uNode;
  uniform vec3 uDanger;
  uniform float uDim;
  varying float vKind;
  varying float vGlow;
  varying float vFade;
  varying float vBreak;

  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float d = length(q) * 2.0;
    float core = smoothstep(0.42, 0.0, d);
    float halo = exp(-d * 2.6);
    vec3 kindCol = mix(uInvestor, uTrader, vKind);
    vec3 col = mix(kindCol, uNode, 0.3) + vGlow * 0.45;
    col = mix(col, uDanger, vBreak * 0.85);
    float a = (core * 0.85 + halo * 0.35) * vFade * (1.0 - uDim * 0.72);
    a *= 1.0 - 0.3 * vBreak;
    if (a < 0.004) discard;
    gl_FragColor = vec4(col * (0.8 + core * 0.9 + vGlow * 0.8), a);
  }
`;

export const LINK_VERTEX = /* glsl */ `
  attribute float aAlpha;
  attribute float aBreak;
  varying float vAlpha;
  varying float vBreak;

  void main() {
    vAlpha = aAlpha;
    vBreak = aBreak;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const LINK_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uDanger;
  uniform float uGain;
  varying float vAlpha;
  varying float vBreak;

  void main() {
    vec3 col = mix(uColor, uDanger, vBreak);
    float a = vAlpha * uGain * (1.0 - 0.35 * vBreak);
    if (a < 0.004) discard;
    gl_FragColor = vec4(col, a);
  }
`;

export const FLOW_VERTEX = /* glsl */ `
  attribute float aAlpha;
  attribute float aSize;
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uPixelRatio * (24.0 / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;

export const FLOW_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    vec2 q = gl_PointCoord - 0.5;
    float d = length(q) * 2.0;
    float core = smoothstep(0.5, 0.0, d);
    float a = core * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor * (0.9 + core), a);
  }
`;
