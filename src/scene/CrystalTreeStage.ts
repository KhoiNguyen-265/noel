import * as THREE from 'three';
import { TimelineState, clamp, easeInOutCubic, easeOutCubic, smoothstep } from '../config/timeline';
import {
  createAnamorphicFlareTexture,
  createJadeCrystalMaterial,
  createSculptedQuartzGeometry,
} from './CrystalMaterial';

/**
 * Curved tapered glossy crystal-leaf twig geometry (8 triangles).
 * Oriented TANGENTIALLY & slightly outward across the entire cone surface so shiny horizontal/angled
 * specular leaves gleam evenly across the FRONT face as well as the edges (verified via 3x REF zoom!).
 */
function createGlossyCrystalTwigGeometry(): THREE.BufferGeometry {
  const vSteps = [0.0, 0.25, 0.55, 0.82, 1.0];
  const halfWidths = [0.0, 0.44, 0.50, 0.26, 0.0];
  const archZ = [0.0, 0.035, 0.045, 0.015, -0.04];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  positions.push(0, vSteps[0], archZ[0]);
  uvs.push(0.5, 0.0);

  for (let r = 1; r <= 3; r++) {
    const v = vSteps[r];
    const hw = halfWidths[r];
    const az = archZ[r];
    const ridge = hw * 0.20;
    positions.push(-hw, v, az);
    uvs.push(0.0, v);
    positions.push(0, v, az + ridge);
    uvs.push(0.5, v);
    positions.push(hw, v, az);
    uvs.push(1.0, v);
  }

  positions.push(0, vSteps[4], archZ[4]);
  uvs.push(0.5, 1.0);

  indices.push(0, 2, 1, 0, 3, 2);
  indices.push(1, 2, 5, 1, 5, 4, 2, 3, 6, 2, 6, 5);
  indices.push(4, 5, 8, 4, 8, 7, 5, 6, 9, 5, 9, 8);
  indices.push(7, 8, 10, 8, 9, 10);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// LAYER 1 (MAIN VOLUME): 52,000 CONTINUOUS STRATIFIED JADE STARDUST FOLIAGE!
// Exact cone surface-area CDF + golden-angle azimuth eliminates BOTH top blowout
// (Band 0-1) AND discrete-branch clumping ("phần thưa phần dày"), delivering
// uniform velvety IT Club Xanh Ngọc luminosity from razor spire to rounded skirt!
// ============================================================================
const FOLIAGE_CLOUD_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uBurstToTree;
  uniform float uGatherFactor;
  uniform float uIsGather;
  uniform float uWScatter;
  uniform float uPresence;
  uniform float uCharge;

  attribute vec3 aBurstPos;
  attribute vec3 aTreePos;
  attribute vec3 aScatterPos;
  attribute float aSize;
  attribute float aPhase;
  attribute float aShade;
  attribute float aHeightNorm;
  attribute float aIsMist; // 0 = dense bright lush tree body, 1 = airy outer dust mist / snowy base

  varying float vShade;
  varying float vAlpha;
  varying float vCharge;
  varying float vHeightNorm;
  varying float vIsMist;

  void main() {
    float randLag = fract(sin(aPhase * 12.9898) * 43758.5453) * 0.28;
    vec3 pos = aTreePos;
    float swirl = 0.0;
    float alphaEnv = 1.0;

    if (uIsGather > 0.5) {
      float gLocal = smoothstep(aHeightNorm * 0.28 + randLag * 0.72, 0.60 + aHeightNorm * 0.40 + randLag * 0.42, uGatherFactor * 1.12);
      pos = mix(aScatterPos, aTreePos, gLocal);
      // Matches shatter endpoint swirl (1.85) & alpha (0.48) IDENTICALLY at t=11.25s -> ZERO frame jolt!
      swirl = (1.0 - gLocal) * 1.85;
      alphaEnv = 0.48 + 0.52 * gLocal;
    } else if (uWScatter > 0.0001) {
      // Single C-infinity continuous radial outward blast along particle's natural direction (ZERO reversal, ZERO brake/snap!)
      float pLocal = clamp((uWScatter * 1.16 - randLag * 0.42) / (1.0 - randLag * 0.26), 0.0, 1.0);
      float pSmooth = pLocal * pLocal * (3.0 - 2.0 * pLocal);
      pos = mix(aTreePos, aScatterPos, pSmooth);
      // Gentle buoyant lift on upper crown mid-flight, returning cleanly to 0 at both endpoints
      pos.y += sin(pSmooth * 3.14159265) * 0.42 * smoothstep(0.45, 1.0, aHeightNorm);
      swirl = uWScatter * 1.85;
      alphaEnv = 1.0 - smoothstep(0.18, 0.88, uWScatter) * 0.52;
    } else {
      float fLocal = smoothstep(aHeightNorm * 0.26 + randLag * 0.78, 0.60 + aHeightNorm * 0.40 + randLag * 0.40, uBurstToTree * 1.12);
      vec3 sphereMid = normalize(aBurstPos + vec3(0.001)) * (1.45 + 0.72 * aShade);
      vec3 p01 = mix(aBurstPos, sphereMid, smoothstep(0.0, 0.52, fLocal));
      pos = mix(p01, aTreePos, smoothstep(0.26, 1.0, fLocal));
      swirl = (1.0 - fLocal) * 2.15;
      alphaEnv = 0.48 + 0.52 * fLocal;
    }

    if (swirl > 0.001) {
      float s = sin(swirl);
      float c = cos(swirl);
      pos.xz = mat2(c, -s, s, c) * pos.xz;
    }

    pos.y += sin(uTime * 1.8 + aPhase) * 0.012 * (1.0 - uWScatter);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float tw = 0.76 + 0.24 * sin(uTime * 3.4 + aPhase);
    float scatterShrink = 1.0 - uWScatter * 0.34;
    gl_PointSize = aSize * tw * scatterShrink * uPixelRatio * (13.2 / max(1.0, -mvPos.z));

    vShade = aShade;
    vCharge = uCharge;
    vHeightNorm = aHeightNorm;
    vIsMist = aIsMist;
    vAlpha = uPresence * alphaEnv * tw;
  }
`;

const FOLIAGE_CLOUD_FRAGMENT = /* glsl */ `
  varying float vShade;
  varying float vAlpha;
  varying float vCharge;
  varying float vHeightNorm;
  varying float vIsMist;

  void main() {
    if (vAlpha < 0.01) discard;
    vec2 cxy = 2.0 * gl_PointCoord - 1.0;
    float r2 = dot(cxy, cxy);
    if (r2 > 1.0) discard;
    float edge = smoothstep(1.0, 0.14, r2);
    float core = exp(-r2 * 4.2) * edge;
    float crisp = smoothstep(0.76, 0.12, sqrt(r2)) * edge;

    // vIsMist == 2.0: continuous velvety emerald-jade underglow from base to spire (rich chroma, balanced stack!)
    if (vIsMist > 1.5) {
      float puff = exp(-r2 * 2.05) * edge;
      vec3 innerJade = mix(vec3(0.010, 0.31, 0.30), vec3(0.034, 0.54, 0.51), vShade);
      float heightEq = mix(0.84, 1.24, smoothstep(0.25, 0.92, vHeightNorm));
      innerJade *= heightEq * (1.0 + vCharge * 0.16);
      gl_FragColor = vec4(innerJade, clamp(puff * vAlpha * 0.35, 0.0, 0.40));
      return;
    }

    float mask = mix(crisp * 0.52 + core * 0.66, core, vIsMist);

    // JEWEL-LIKE IT CLUB XANH NGỌC SPECTRUM: low-R saturated G/B keeps deep vibrant turquoise
    // uniformly at ~165-178 maxRGB across ALL 10 bands (NEVER washing out to white in lower-mid!)
    vec3 deepJade    = vec3(0.012, 0.33, 0.32);
    vec3 richJade    = vec3(0.032, 0.59, 0.55);
    vec3 vibrantMint = vec3(0.10, 0.82, 0.78);
    vec3 frostTip    = vec3(0.80, 1.00, 0.98);

    vec3 col = mix(deepJade, richJade, smoothstep(0.0, 0.52, vShade));
    col = mix(col, vibrantMint, smoothstep(0.50, 0.90, vShade));
    col = mix(col, frostTip, smoothstep(0.90, 1.0, vShade) * 0.38 + core * 0.07);

    // Gentle vertical luminance equalizer: compensates thinner optical path near apex so B0-B8 match identically!
    float heightEq = mix(0.92, 1.15, smoothstep(0.22, 0.90, vHeightNorm));
    col *= heightEq * (1.0 + vCharge * 0.20);

    float baseOpacity = vIsMist > 0.5 ? 0.58 : 0.86;
    gl_FragColor = vec4(col, clamp(mask * vAlpha * baseOpacity, 0.0, 0.90));
  }
`;

// ============================================================================
// LAYER 2: 115 REAL 3D GLOSSY TRANSLUCENT CRYSTAL-GLASS ORNAMENT BAUBLES!
// Directly verified in 3x zoom of REF: glossy spheres with bright top-left specular crescent
// & luminous glowing jade-glass body nestled across the tree boughs!
// ============================================================================
const BAUBLE_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uBurstToTree;
  uniform float uGatherFactor;
  uniform float uIsGather;
  uniform float uWScatter;
  uniform float uPresence;

  attribute vec3 aTreePos;
  attribute vec3 aBurstPos;
  attribute vec3 aScatterPos;
  attribute float aRadius;
  attribute float aHeightNorm;
  attribute float aPhase;

  varying vec3 vNormalV;
  varying vec3 vViewDir;
  varying float vAlpha;

  void main() {
    float randLag = fract(sin(aPhase * 12.9898) * 43758.5453) * 0.25;
    vec3 center = aTreePos;
    float swirl = 0.0;
    float scaleEnv = 1.0;

    if (uIsGather > 0.5) {
      float gLocal = smoothstep(aHeightNorm * 0.28 + randLag * 0.6, 0.62 + aHeightNorm * 0.38, uGatherFactor * 1.1);
      center = mix(aScatterPos, aTreePos, gLocal);
      swirl = (1.0 - gLocal) * 1.85;
      scaleEnv = smoothstep(0.25, 0.75, gLocal);
    } else if (uWScatter > 0.0001) {
      center = mix(aTreePos, aScatterPos, uWScatter);
      swirl = uWScatter * 1.85;
      scaleEnv = 1.0 - smoothstep(0.25, 0.68, uWScatter);
    } else {
      float fLocal = smoothstep(aHeightNorm * 0.26 + randLag * 0.6, 0.60 + aHeightNorm * 0.40, uBurstToTree * 1.1);
      center = mix(aBurstPos, aTreePos, fLocal);
      swirl = (1.0 - fLocal) * 2.1;
      scaleEnv = smoothstep(0.32, 0.85, fLocal);
    }

    if (swirl > 0.001) {
      float cs = cos(swirl);
      float sn = sin(swirl);
      center.xz = mat2(cs, -sn, sn, cs) * center.xz;
    }

    vec3 pos = center + position * aRadius * max(0.0001, scaleEnv);
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    vNormalV = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    vAlpha = uPresence * scaleEnv;
  }
`;

const BAUBLE_FRAGMENT = /* glsl */ `
  varying vec3 vNormalV;
  varying vec3 vViewDir;
  varying float vAlpha;

  void main() {
    if (vAlpha < 0.01) discard;
    vec3 N = normalize(vNormalV);
    vec3 V = normalize(vViewDir);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.2);

    // Top-left studio key specular crescent (exact signature gleam on the round REF ornaments!)
    vec3 L1 = normalize(vec3(-0.48, 0.68, 0.78));
    vec3 H1 = normalize(L1 + V);
    float spec = pow(max(dot(N, H1), 0.0), 26.0);
    float softLight = max(dot(N, L1), 0.0);

    vec3 glassDeep = vec3(0.015, 0.34, 0.34);
    vec3 glassGlow = vec3(0.24, 0.88, 0.84);
    vec3 col = mix(glassDeep, glassGlow, softLight * 0.64 + fresnel * 0.56);
    col += vec3(1.12, 1.18, 1.18) * (spec * 1.85 + fresnel * 0.52);

    float alpha = clamp((0.48 + fresnel * 0.34 + spec * 0.54) * vAlpha, 0.0, 0.98);
    gl_FragColor = vec4(col, alpha);
  }
`;

// ============================================================================
// LAYER 3: 880 GLOSSY TANGENTIAL/HORIZONTAL CRYSTAL-NEEDLE TWIGS!
// Gleam evenly across the FRONT face & outer edges (white-hot core + mint rim,
// matching the shiny horizontal crystal strokes visible in 3x REF zoom!)
// ============================================================================
const TWIG_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uBurstToTree;
  uniform float uGatherFactor;
  uniform float uIsGather;
  uniform float uWScatter;
  uniform float uPresence;
  uniform float uCharge;

  attribute vec3 aTreePos;
  attribute vec4 aTreeQuat;
  attribute vec3 aTreeScale;
  attribute vec3 aBurstPos;
  attribute vec3 aScatterPos;
  attribute float aHeightNorm;
  attribute float aShade;
  attribute float aPhase;

  varying vec2 vUv;
  varying float vShade;
  varying float vAlpha;
  varying float vGlow;
  varying float vHeightNorm;

  vec3 rotateByQuat(vec3 v, vec4 q) {
    vec3 t = 2.0 * cross(q.xyz, v);
    return v + q.w * t + cross(q.xyz, t);
  }

  vec4 axisAngleQuat(vec3 axis, float angle) {
    float ha = angle * 0.5;
    return vec4(axis * sin(ha), cos(ha));
  }

  vec4 mulQuat(vec4 q1, vec4 q2) {
    return vec4(
      q1.w * q2.xyz + q2.w * q1.xyz + cross(q1.xyz, q2.xyz),
      q1.w * q2.w - dot(q1.xyz, q2.xyz)
    );
  }

  void main() {
    vUv = uv;
    vShade = aShade;
    vHeightNorm = aHeightNorm;

    float randLag = fract(sin(aPhase * 12.9898) * 43758.5453) * 0.26;
    vec3 worldCenter = aTreePos;
    float swirlAngle = 0.0;
    float spinAmount = 0.0;
    float sizeFactor = 1.0;

    if (uIsGather > 0.5) {
      float gLocal = smoothstep(aHeightNorm * 0.28 + randLag * 0.72, 0.62 + aHeightNorm * 0.38 + randLag * 0.40, uGatherFactor * 1.12);
      worldCenter = mix(aScatterPos, aTreePos, gLocal);
      swirlAngle = (1.0 - gLocal) * 1.85;
      spinAmount = (1.0 - gLocal);
      sizeFactor = smoothstep(0.14, 0.46, uGatherFactor) * (0.72 + 0.28 * gLocal);
    } else if (uWScatter > 0.0001) {
      float pLocal = clamp((uWScatter * 1.16 - randLag * 0.40) / (1.0 - randLag * 0.25), 0.0, 1.0);
      float pSmooth = pLocal * pLocal * (3.0 - 2.0 * pLocal);
      worldCenter = mix(aTreePos, aScatterPos, pSmooth);
      worldCenter.y += sin(pSmooth * 3.14159265) * 0.42 * smoothstep(0.45, 1.0, aHeightNorm);
      swirlAngle = uWScatter * 1.85;
      spinAmount = smoothstep(0.04, 0.55, uWScatter);
      sizeFactor = (1.0 + sin(min(1.0, uWScatter * 3.0) * 3.14159) * 0.10) * (1.0 - smoothstep(0.32, 0.68, uWScatter));
    } else {
      float fLocal = smoothstep(aHeightNorm * 0.26 + randLag * 0.82, 0.62 + aHeightNorm * 0.38 + randLag * 0.40, uBurstToTree * 1.12);
      vec3 sphereMid = normalize(aBurstPos + vec3(0.001)) * (1.42 + 0.78 * aShade);
      vec3 p01 = mix(aBurstPos, sphereMid, smoothstep(0.0, 0.55, fLocal));
      worldCenter = mix(p01, aTreePos, smoothstep(0.28, 1.0, fLocal));
      swirlAngle = (1.0 - fLocal) * 2.35;
      spinAmount = (1.0 - fLocal);
      sizeFactor = smoothstep(0.04, 0.26, uBurstToTree) * (0.74 + 0.26 * fLocal);
    }

    if (swirlAngle > 0.001) {
      float cs = cos(swirlAngle);
      float sn = sin(swirlAngle);
      worldCenter.xz = mat2(cs, -sn, sn, cs) * worldCenter.xz;
    }

    vec3 localV = position * aTreeScale * max(0.0001, sizeFactor);
    vec4 q = aTreeQuat;
    if (spinAmount > 0.002) {
      vec3 spinAxis = normalize(vec3(sin(aPhase * 1.7), cos(aPhase * 2.3), sin(aPhase * 3.1)));
      vec4 spinQ = axisAngleQuat(spinAxis, (uTime * 1.8 + aPhase) * spinAmount);
      q = normalize(mulQuat(spinQ, q));
    }
    if (swirlAngle > 0.001) {
      vec4 yRot = axisAngleQuat(vec3(0.0, 1.0, 0.0), swirlAngle);
      q = normalize(mulQuat(yRot, q));
    }

    vec3 finalPos = worldCenter + rotateByQuat(localV, q);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(finalPos, 1.0);

    float tw = 0.78 + 0.22 * sin(uTime * 3.0 + aPhase);
    vGlow = clamp(uCharge * 0.25, 0.0, 0.32);
    vAlpha = uPresence * smoothstep(0.01, 0.15, sizeFactor) * tw;
  }
`;

const TWIG_FRAGMENT = /* glsl */ `
  varying vec2 vUv;
  varying float vShade;
  varying float vAlpha;
  varying float vGlow;
  varying float vHeightNorm;

  void main() {
    if (vAlpha < 0.01) discard;
    float across = abs(vUv.x - 0.5) * 2.0;
    float along  = vUv.y;

    // Selective specular crystal-leaf gleam: ~70% satin emerald-jade + ~30% bright diamond-white needles!
    float spine = pow(clamp(1.0 - across, 0.0, 1.0), 1.65);
    float endFade = smoothstep(0.0, 0.20, along) * (1.0 - smoothstep(0.82, 1.0, along));
    // Compensates twig area^2 taper so additive sparkle energy per screen pixel is IDENTICAL top-to-bottom!
    float heightEq = mix(0.66, 1.12, smoothstep(0.12, 0.84, vHeightNorm));
    float specSelect = smoothstep(0.66, 0.94, vShade);

    vec3 edgeJade  = vec3(0.04, 0.78, 0.73);
    vec3 coreWhite = mix(vec3(0.86, 1.00, 0.99), vec3(1.22, 1.28, 1.28), specSelect);
    vec3 col = mix(edgeJade, coreWhite, clamp(spine * (0.58 + 0.42 * specSelect) + vGlow * 0.35, 0.0, 1.0));

    float a = endFade * (1.0 - smoothstep(0.74, 1.0, across)) * (0.18 + (0.38 + 0.30 * specSelect) * spine) * heightEq;
    gl_FragColor = vec4(col, clamp(a * vAlpha, 0.0, 0.72));
  }
`;

// ============================================================================
// LAYER 4: 260 Crisp White Star Fairy-Lights + 64 Large Zero-G Bokeh Orbs +
//          3,200 Luminous Snowy Base Bed + 10,000 Fine Additive Diamond Glitter!
// ============================================================================
const SPARKLE_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uBurstToTree;
  uniform float uGatherFactor;
  uniform float uIsGather;
  uniform float uWScatter;
  uniform float uPresence;
  uniform float uCharge;

  attribute vec3 aBurstPos;
  attribute vec3 aTreePos;
  attribute vec3 aScatterPos;
  attribute float aSize;
  attribute float aPhase;
  attribute float aKind; // 0 = diamond glitter / snowy base, 1 = 4-point white star fairy light, 2 = large scatter bokeh orb
  attribute float aHeightNorm;

  varying float vAlpha;
  varying float vKind;
  varying float vTwinkle;
  varying float vHeightNorm;

  void main() {
    float randLag = fract(sin(aPhase * 12.9898) * 43758.5453) * 0.26;
    vec3 pos = aTreePos;
    float swirl = 0.0;
    float alphaEnv = 1.0;

    if (aKind > 1.5) {
      float burstBokeh = (1.0 - smoothstep(0.10, 0.55, uBurstToTree)) * (1.0 - uIsGather);
      float scatterBokeh = smoothstep(0.18, 0.52, uWScatter);
      float bokehVis = max(burstBokeh * 0.55, scatterBokeh);
      pos = uWScatter > 0.01 ? aScatterPos : aBurstPos;
      pos.y += sin(uTime * 0.9 + aPhase) * 0.08;
      pos.x += cos(uTime * 0.7 + aPhase) * 0.08;
      swirl = uWScatter * 0.45;
      alphaEnv = bokehVis;
    } else if (uIsGather > 0.5) {
      float gLocal = smoothstep(aHeightNorm * 0.28 + randLag * 0.7, 0.60 + aHeightNorm * 0.40, uGatherFactor * 1.12);
      pos = mix(aScatterPos, aTreePos, gLocal);
      // Matches shatter swirl (1.85) identically at t=11.25s -> ZERO teleport!
      swirl = (1.0 - gLocal) * 1.85;
      alphaEnv = aKind > 0.5 ? smoothstep(0.55, 0.95, gLocal) : 1.0;
    } else if (uWScatter > 0.0001) {
      float pLocal = clamp((uWScatter * 1.16 - randLag * 0.40) / (1.0 - randLag * 0.25), 0.0, 1.0);
      float pSmooth = pLocal * pLocal * (3.0 - 2.0 * pLocal);
      pos = mix(aTreePos, aScatterPos, pSmooth);
      swirl = uWScatter * 1.85;
      alphaEnv = aKind > 0.5 ? (1.0 - smoothstep(0.15, 0.55, uWScatter)) : 1.0;
    } else {
      float fLocal = smoothstep(aHeightNorm * 0.26 + randLag * 0.75, 0.60 + aHeightNorm * 0.40, uBurstToTree * 1.12);
      pos = mix(aBurstPos, aTreePos, fLocal);
      swirl = (1.0 - fLocal) * 2.15;
      alphaEnv = aKind > 0.5 ? smoothstep(0.50, 0.95, fLocal) : 1.0;
    }

    if (swirl > 0.001) {
      float s = sin(swirl);
      float c = cos(swirl);
      pos.xz = mat2(c, -s, s, c) * pos.xz;
    }

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float tw = aKind > 1.5
      ? (0.76 + 0.24 * sin(uTime * 2.2 + aPhase))
      : (0.55 + 0.45 * sin(uTime * (aKind > 0.5 ? 2.8 : 4.8) + aPhase));

    gl_PointSize = aSize * tw * uPixelRatio * (13.2 / max(1.0, -mvPos.z));
    vKind = aKind;
    vTwinkle = tw;
    vHeightNorm = aHeightNorm;
    vAlpha = uPresence * alphaEnv * (1.0 + uCharge * 0.22);
  }
`;

const SPARKLE_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  varying float vKind;
  varying float vTwinkle;
  varying float vHeightNorm;

  void main() {
    if (vAlpha < 0.01) discard;
    vec2 cxy = 2.0 * gl_PointCoord - 1.0;
    float r2 = dot(cxy, cxy);
    if (r2 > 1.0) discard;
    float edge = smoothstep(1.0, 0.12, r2);

    if (vKind > 1.5) {
      float core = exp(-r2 * 5.2) * edge;
      float softDisc = exp(-r2 * 1.9) * edge;
      vec3 col = mix(vec3(0.24, 0.94, 0.88), vec3(1.0, 1.0, 1.0), clamp(core * 1.1, 0.0, 1.0));
      gl_FragColor = vec4(col, (core * 0.95 + softDisc * 0.34) * vAlpha);
    } else if (vKind > 0.5) {
      float crossStar = (exp(-abs(cxy.x) * 8.8) * exp(-abs(cxy.y) * 2.0)
                       + exp(-abs(cxy.y) * 8.8) * exp(-abs(cxy.x) * 2.0)) * 0.58;
      float core = exp(-r2 * 7.0);
      float mask = (crossStar + core * 1.24) * edge;
      float heightEq = mix(0.88, 1.12, smoothstep(0.15, 0.88, vHeightNorm));
      vec3 col = mix(vec3(0.42, 0.98, 0.95), vec3(1.25, 1.32, 1.32), clamp(core * 0.96 + crossStar * 0.62, 0.0, 1.0));
      gl_FragColor = vec4(col, mask * vAlpha * heightEq * 0.94);
    } else {
      float g = exp(-r2 * 6.5) * edge;
      float heightEq = mix(0.68, 1.08, smoothstep(0.15, 0.85, vHeightNorm));
      vec3 col = mix(vec3(0.06, 0.78, 0.74), vec3(0.92, 1.0, 0.99), g * 0.66);
      gl_FragColor = vec4(col, g * vAlpha * heightEq * 0.24 * vTwinkle);
    }
  }
`;

// ============================================================================
// LAYER E: RAZOR-SLEEK OPEN TAPERED COMET-ARC ORBITAL SHOCKWAVE RINGS!
// ============================================================================
const TAPERED_ARC_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const TAPERED_ARC_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform float uTime;
  uniform float uThickness;
  uniform float uPhaseOffset;
  uniform float uArcSpan;
  uniform vec3 uColor;
  varying vec2 vUv;

  void main() {
    if (uOpacity < 0.005) discard;
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    float a = atan(p.y, p.x);

    float angNorm = fract((a + uPhaseOffset) / 6.2831853);
    float arcProfile = smoothstep(0.0, 0.36, angNorm) * (1.0 - smoothstep(uArcSpan - 0.08, uArcSpan, angNorm));
    float arcIntensity = 0.08 + 0.92 * arcProfile;

    float d = abs(r - 0.82);
    float core = exp(-pow(d / uThickness, 2.0));
    float aura = exp(-pow(d / (uThickness * 3.6), 2.0)) * 0.34;

    float intensity = (core * 0.96 + aura) * arcIntensity * uOpacity;
    if (intensity < 0.005) discard;

    vec3 col = mix(uColor, vec3(0.98, 1.0, 1.0), clamp(core * 0.90, 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(intensity, 0.0, 0.92));
  }
`;

interface ShatterCrystalData {
  treePos: THREE.Vector3;
  scatterPos: THREE.Vector3;
  rotAxis: THREE.Vector3;
  rotSpeed: number;
  scatterScale: THREE.Vector3;
}

function createSculptedCrystalStar(mat: THREE.ShaderMaterial): THREE.Group {
  const grp = new THREE.Group();
  // Faceted hexagonal jewel core + 6 ultra-slender crystal rays + 6 pinpoint tip pearls (exact REF crop_apex_v7!)
  const jewelCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.088, 0), mat);
  jewelCore.scale.set(1.0, 1.05, 0.72);
  grp.add(jewelCore);

  const mainSpike = createSculptedQuartzGeometry(1, 0.025, 0.27);
  const subSpike = createSculptedQuartzGeometry(2, 0.017, 0.14);
  const tipMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tipGeo = new THREE.SphereGeometry(0.016, 8, 6);

  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const m = new THREE.Mesh(mainSpike, mat);
    m.rotation.z = a;
    m.position.set(-Math.sin(a) * 0.10, Math.cos(a) * 0.10, 0);
    grp.add(m);

    // Delicate glowing starlight bead right at the sharp tip of each primary ray (REF top-left!)
    const tip = new THREE.Mesh(tipGeo, tipMat);
    tip.position.set(-Math.sin(a) * 0.36, Math.cos(a) * 0.36, 0);
    grp.add(tip);

    const a2 = a + Math.PI / 6;
    const s = new THREE.Mesh(subSpike, mat);
    s.rotation.z = a2;
    s.rotation.x = 0.20;
    s.position.set(-Math.sin(a2) * 0.065, Math.cos(a2) * 0.065, 0);
    grp.add(s);
  }

  const flareMat = new THREE.SpriteMaterial({
    map: createAnamorphicFlareTexture(),
    color: '#e4ffff',
    transparent: true,
    opacity: 0.54,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flare = new THREE.Sprite(flareMat);
  flare.scale.set(0.70, 0.48, 1);
  grp.add(flare);
  grp.userData.flareMat = flareMat;
  grp.userData.tipMat = tipMat;

  return grp;
}

export class CrystalTreeStage {
  private group: THREE.Group;

  private occluderCone: THREE.Mesh;

  private foliagePoints: THREE.Points;
  private foliageMat: THREE.ShaderMaterial;

  private baubleMesh: THREE.InstancedMesh;
  private baubleMat: THREE.ShaderMaterial;

  private twigMesh: THREE.InstancedMesh;
  private twigMat: THREE.ShaderMaterial;

  private sparklePoints: THREE.Points;
  private sparkleMat: THREE.ShaderMaterial;

  private crystalMesh: THREE.InstancedMesh;
  private crystalMat: THREE.ShaderMaterial;
  private crystalData: ShatterCrystalData[] = [];
  private readonly crystalCount = 42;
  private readonly dummy = new THREE.Object3D();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();

  private ringMeshes: THREE.Mesh[] = [];
  private ringMats: THREE.ShaderMaterial[] = [];

  private igniteFlare: THREE.Sprite;
  private igniteFlareMat: THREE.SpriteMaterial;

  private energyLines: THREE.LineSegments;
  private energyLineMat: THREE.LineBasicMaterial;
  private energyPosAttr: THREE.BufferAttribute;
  private energyLineDirs: { dir: THREE.Vector3; r0: number; len: number }[] = [];

  private starGroup: THREE.Group;
  private starCrystalMat: THREE.ShaderMaterial;

  constructor(parent: THREE.Group) {
    this.group = new THREE.Group();
    parent.add(this.group);

    const treeBottomY = -2.44;
    const treeHeight = 4.98;
    const maxRadius = 2.12;

    // 0. Invisible Soft Depth-Occluder Inner Cone (hides rear turns of silk ribbon naturally!)
    const occGeo = new THREE.ConeGeometry(maxRadius * 0.58, treeHeight * 0.88, 28, 1, true);
    const occMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
    });
    this.occluderCone = new THREE.Mesh(occGeo, occMat);
    this.occluderCone.position.y = treeBottomY + treeHeight * 0.46;
    this.occluderCone.renderOrder = -1;
    this.group.add(this.occluderCone);

    // =========================================================================
    // CONTINUOUS STRATIFIED CONE-AREA SAMPLER (v10 — LUSH EVEN VELVET + CRYSTAL PINE!)
    // Exact inverse cone-area CDF: u in [0,1] -> hNorm in [hMin, hMax] strictly
    // proportional to 2*PI*R(h) so 2D projected surface density is IDENTICAL
    // from razor spire (hNorm=0.996) down to plush rounded skirt (hNorm=0.0)!
    // =========================================================================
    const goldenAngle = 2.399963229728653;

    const sampleConeH = (u: number, hMin: number, hMax: number): number => {
      const s0 = (1.0 - hMin) * (1.0 - hMin);
      const s1 = (1.0 - hMax) * (1.0 - hMax);
      return clamp(1.0 - Math.sqrt(Math.max(0.0, s0 + clamp(u, 0, 1) * (s1 - s0))), hMin, hMax);
    };

    const coneRadiusAt = (hNorm: number): number => {
      const t = clamp(1.0 - hNorm * 0.978, 0.022, 1.0);
      const baseCone = Math.pow(t, 0.94) * maxRadius;
      const skirtSwell = 1.0 + 0.065 * Math.exp(-hNorm * 5.0);
      const bottomRound = smoothstep(0.0, 0.045, hNorm) * 0.14 + 0.86;
      return baseCone * skirtSwell * bottomRound;
    };

    // Organic 4-harmonic feathery pine-bough undulation (natural tufted pine contour, ZERO horizontal stripes!)
    const boughRippleAt = (theta: number, hNorm: number): number => {
      const env = 1.0 - smoothstep(0.86, 0.995, hNorm) * 0.55;
      return 1.0 + env * (
        0.075 * Math.sin(theta * 5.0 + hNorm * 13.0)
        + 0.055 * Math.sin(theta * 8.0 - hNorm * 19.0 + 1.1)
        + 0.042 * Math.cos(theta * 12.0 + hNorm * 27.0 + 2.4)
        + 0.028 * Math.sin(theta * 17.0 - hNorm * 31.0 + 0.7)
      );
    };

    const sampleConePoint = (
      hNorm: number,
      theta: number,
      rFrac: number,
      yJitterScale = 1.0,
      applyRipple = true
    ) => {
      const ripple = applyRipple ? boughRippleAt(theta, hNorm) : 1.0;
      const r = coneRadiusAt(hNorm) * ripple * rFrac;
      const droopY = -Math.pow(clamp(rFrac, 0, 1.15), 1.5) * 0.12 * (1.0 - hNorm * 0.72);
      const jitterY = (Math.random() - 0.5) * 0.08 * yJitterScale * (1.0 - hNorm * 0.55);
      const y = Math.max(treeBottomY - 0.06, treeBottomY + hNorm * treeHeight + droopY + jitterY);
      return {
        x: Math.cos(theta) * r,
        y,
        z: Math.sin(theta) * r,
        angle: theta,
      };
    };

    const randomSphere = (minR: number, maxR: number, powExp: number, xStretch: number, yStretch: number) => {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = minR + Math.pow(Math.random(), powExp) * (maxR - minR);
      return [
        Math.sin(phi) * Math.cos(theta) * r * xStretch,
        Math.cos(phi) * r * yStretch,
        Math.sin(phi) * Math.sin(theta) * r,
      ] as const;
    };

    // Radially coherent outward scatter helper (particles explode OUTWARD along their own angle -> ZERO mid-air reversal!)
    const radialScatterFrom = (px: number, py: number, pz: number, minPush: number, maxPush: number) => {
      const baseAng = Math.atan2(pz, px) + (Math.random() - 0.5) * 0.78;
      const curR = Math.hypot(px, pz);
      const outR = curR * 0.65 + minPush + Math.pow(Math.random(), 0.72) * (maxPush - minPush);
      const outY = py * 0.76 + (Math.random() - 0.5) * 2.1;
      return [Math.cos(baseAng) * outR * 1.28, outY, Math.sin(baseAng) * outR] as const;
    };

    // -----------------------------------------------------------------------
    // LAYER 1 (54,000 CONTINUOUS AREA-UNIFORM VELVETY JADE FOLIAGE PARTICLES):
    //   [0 .. 6800)      6,800 Soft Velvety Inner Jade Mist Puffs (hNorm 0.008..0.975, size scales with coneR!)
    //   [6800 .. 43800) 37,000 Lush Velvety Jade Body Stardust (hNorm 0.004..0.996, exact area-uniform!)
    //   [43800 .. 44160)   360 Lush Spire Tip Stardust (hNorm 0.86..0.998, seals peak seamlessly with ZERO blowout!)
    //   [44160 .. 47560) 3,400 Plush Feathery Base Cushion Dust (seamless rounded Band 9 skirt!)
    //   [47560 .. 54000) 6,440 Airy Outer Silhouette Stardust Mist (dreamy pine aura!)
    // -----------------------------------------------------------------------
    const puffEnd = 6800;
    const bodyEnd = 43800;
    const spireEnd = 44160;
    const baseEnd = 47560;
    const fCount = 54000;
    const fBurst = new Float32Array(fCount * 3);
    const fTree = new Float32Array(fCount * 3);
    const fScatter = new Float32Array(fCount * 3);
    const fSize = new Float32Array(fCount);
    const fPhase = new Float32Array(fCount);
    const fShade = new Float32Array(fCount);
    const fHNorm = new Float32Array(fCount);
    const fMist = new Float32Array(fCount);

    for (let i = 0; i < fCount; i++) {
      let pt: { x: number; y: number; z: number; angle: number };
      let hNorm: number;

      if (i < puffEnd) {
        // Continuous velvety jade underglow ALL THE WAY from base (0.008) to spire (0.98)!
        // Capped size growth (3.0..7.2px) keeps optical stack density EVEN from B0 through B8!
        const localIdx = i;
        const u = (localIdx + Math.random()) / puffEnd;
        hNorm = sampleConeH(u, 0.008, 0.98);
        const theta = localIdx * goldenAngle + (Math.random() - 0.5) * 0.14;
        const rFrac = 0.06 + 0.78 * Math.sqrt(Math.random());
        pt = sampleConePoint(hNorm, theta, rFrac, 0.85, false);
        const cR = coneRadiusAt(hNorm);
        fSize[i] = clamp(3.0 + cR * 2.1, 3.0, 7.2) * (0.85 + Math.random() * 0.30);
        fMist[i] = 2.0;
        fShade[i] = clamp(0.22 + rFrac * 0.62 + Math.random() * 0.14, 0, 1);
      } else if (i < bodyEnd) {
        // Exact cone-area uniform velvety stardust (balanced size keeps B0-B8 texture crisp & uniform!)
        const localIdx = i - puffEnd;
        const bodyCount = bodyEnd - puffEnd;
        const u = (localIdx + Math.random()) / bodyCount;
        hNorm = sampleConeH(u, 0.004, 0.996);
        const theta = localIdx * goldenAngle + (Math.random() - 0.5) * 0.09;
        const isShell = localIdx % 9 < 4;
        const rFrac = isShell
          ? 0.68 + 0.34 * Math.sqrt(Math.random())
          : 0.04 + 0.94 * Math.sqrt(Math.random());
        pt = sampleConePoint(hNorm, theta, rFrac, 1.0, true);
        fSize[i] = (1.85 + Math.random() * 1.65) * (1.0 - hNorm * 0.10);
        fMist[i] = 0.0;
        fShade[i] = clamp(0.16 + rFrac * 0.68 + Math.random() * 0.16, 0, 1);
      } else if (i < spireEnd) {
        // Velvety spire continuation (hNorm 0.84..0.998) ensuring 0% black holes right up to the star!
        const localIdx = i - bodyEnd;
        const spireCount = spireEnd - bodyEnd;
        const u = (localIdx + 0.5) / spireCount;
        hNorm = sampleConeH(u, 0.84, 0.998);
        const theta = localIdx * goldenAngle + (Math.random() - 0.5) * 0.14;
        const rFrac = 0.10 + 0.88 * Math.sqrt(Math.random());
        pt = sampleConePoint(hNorm, theta, rFrac, 0.45, false);
        fSize[i] = 2.0 + Math.random() * 1.25;
        fMist[i] = localIdx % 3 === 0 ? 2.0 : 0.0;
        fShade[i] = 0.40 + Math.random() * 0.42;
      } else if (i < baseEnd) {
        // Plush feathery rounded bottom skirt cloud: puffs stay strictly inside core (rNorm<=0.74) so outer fringe is 100% crisp stardust!
        const localIdx = i - spireEnd;
        const isBasePuff = localIdx < 420;
        const theta = localIdx * goldenAngle + (Math.random() - 0.5) * 0.18;
        const rNorm = isBasePuff ? Math.sqrt(Math.random()) * 0.74 : Math.sqrt(Math.random());
        const r = rNorm * maxRadius * 1.01;
        const archLift = (1.0 - rNorm * rNorm) * 0.12;
        const y = isBasePuff
          ? treeBottomY + 0.08 + archLift - Math.random() * 0.10
          : treeBottomY + 0.05 + archLift - Math.random() * 0.24 + (Math.random() - 0.5) * 0.14;
        pt = { x: Math.cos(theta) * r, y, z: Math.sin(theta) * r, angle: theta };
        hNorm = clamp((y - treeBottomY) / treeHeight, 0.002, 0.07);
        fSize[i] = isBasePuff ? (5.0 + Math.random() * 2.6) : (1.50 + Math.random() * 1.65);
        fMist[i] = isBasePuff ? 2.0 : (rNorm > 0.86 ? 1.0 : 0.0);
        fShade[i] = clamp(0.24 + (1.0 - rNorm * 0.30) * 0.52 + Math.random() * 0.16, 0, 1);
      } else {
        // Airy ethereal outer silhouette stardust haze
        const localIdx = i - baseEnd;
        const mistCount = fCount - baseEnd;
        const u = (localIdx + Math.random()) / mistCount;
        hNorm = sampleConeH(u, 0.008, 0.96);
        const theta = localIdx * goldenAngle + (Math.random() - 0.5) * 0.16;
        const rFrac = 0.96 + Math.pow(Math.random(), 1.35) * 0.28;
        pt = sampleConePoint(hNorm, theta, rFrac, 1.3, true);
        fSize[i] = 1.15 + Math.random() * 1.45;
        fMist[i] = 1.0;
        fShade[i] = 0.50 + Math.random() * 0.42;
      }

      fTree[i * 3] = pt.x;
      fTree[i * 3 + 1] = pt.y;
      fTree[i * 3 + 2] = pt.z;

      const bp = randomSphere(0.15, 3.05, 0.72, 1.30, 0.64);
      fBurst[i * 3] = bp[0];
      fBurst[i * 3 + 1] = bp[1] - 0.10;
      fBurst[i * 3 + 2] = bp[2];

      const sp = radialScatterFrom(pt.x, pt.y, pt.z, 0.55, 4.4);
      fScatter[i * 3] = sp[0];
      fScatter[i * 3 + 1] = sp[1];
      fScatter[i * 3 + 2] = sp[2];

      fPhase[i] = Math.random() * Math.PI * 2;
      fHNorm[i] = hNorm;
    }

    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(fTree, 3));
    fGeo.setAttribute('aBurstPos', new THREE.BufferAttribute(fBurst, 3));
    fGeo.setAttribute('aTreePos', new THREE.BufferAttribute(fTree, 3));
    fGeo.setAttribute('aScatterPos', new THREE.BufferAttribute(fScatter, 3));
    fGeo.setAttribute('aSize', new THREE.BufferAttribute(fSize, 1));
    fGeo.setAttribute('aPhase', new THREE.BufferAttribute(fPhase, 1));
    fGeo.setAttribute('aShade', new THREE.BufferAttribute(fShade, 1));
    fGeo.setAttribute('aHeightNorm', new THREE.BufferAttribute(fHNorm, 1));
    fGeo.setAttribute('aIsMist', new THREE.BufferAttribute(fMist, 1));

    this.foliageMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uBurstToTree: { value: 0 },
        uGatherFactor: { value: 0 },
        uIsGather: { value: 0 },
        uWScatter: { value: 0 },
        uPresence: { value: 0 },
        uCharge: { value: 0 },
      },
      vertexShader: FOLIAGE_CLOUD_VERTEX,
      fragmentShader: FOLIAGE_CLOUD_FRAGMENT,
      transparent: true,
      blending: THREE.NormalBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.foliagePoints = new THREE.Points(fGeo, this.foliageMat);
    this.foliagePoints.renderOrder = 0;
    this.group.add(this.foliagePoints);

    // -----------------------------------------------------------------------
    // LAYER 2: 155 GLOSSY 3D CRYSTAL-GLASS ORNAMENT BAUBLES (exact area-uniform!)
    // -----------------------------------------------------------------------
    const baubleCount = 155;
    const baubleGeo = new THREE.SphereGeometry(1.0, 14, 10);
    const baTree = new Float32Array(baubleCount * 3);
    const baBurst = new Float32Array(baubleCount * 3);
    const baScatter = new Float32Array(baubleCount * 3);
    const baRad = new Float32Array(baubleCount);
    const baHNorm = new Float32Array(baubleCount);
    const baPhase = new Float32Array(baubleCount);

    for (let i = 0; i < baubleCount; i++) {
      const u = (i + 0.5) / baubleCount;
      const hNorm = sampleConeH(u, 0.045, 0.93);
      const ang = i * goldenAngle + (Math.random() - 0.5) * 0.18;
      const r = coneRadiusAt(hNorm) * (0.74 + Math.random() * 0.24);
      baTree[i * 3] = Math.cos(ang) * r;
      baTree[i * 3 + 1] = treeBottomY + hNorm * treeHeight;
      baTree[i * 3 + 2] = Math.sin(ang) * r;

      const bp = randomSphere(0.5, 3.0, 0.72, 1.28, 0.72);
      baBurst[i * 3] = bp[0];
      baBurst[i * 3 + 1] = bp[1];
      baBurst[i * 3 + 2] = bp[2];

      const sp = radialScatterFrom(baTree[i * 3], baTree[i * 3 + 1], baTree[i * 3 + 2], 1.1, 3.8);
      baScatter[i * 3] = sp[0];
      baScatter[i * 3 + 1] = sp[1];
      baScatter[i * 3 + 2] = sp[2];

      const topTaper = 1.0 - hNorm * 0.35;
      baRad[i] = (0.032 + Math.random() * 0.036) * topTaper;
      baHNorm[i] = hNorm;
      baPhase[i] = Math.random() * Math.PI * 2;
    }

    baubleGeo.setAttribute('aTreePos', new THREE.InstancedBufferAttribute(baTree, 3));
    baubleGeo.setAttribute('aBurstPos', new THREE.InstancedBufferAttribute(baBurst, 3));
    baubleGeo.setAttribute('aScatterPos', new THREE.InstancedBufferAttribute(baScatter, 3));
    baubleGeo.setAttribute('aRadius', new THREE.InstancedBufferAttribute(baRad, 1));
    baubleGeo.setAttribute('aHeightNorm', new THREE.InstancedBufferAttribute(baHNorm, 1));
    baubleGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(baPhase, 1));

    this.baubleMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBurstToTree: { value: 0 },
        uGatherFactor: { value: 0 },
        uIsGather: { value: 0 },
        uWScatter: { value: 0 },
        uPresence: { value: 0 },
      },
      vertexShader: BAUBLE_VERTEX,
      fragmentShader: BAUBLE_FRAGMENT,
      transparent: true,
      blending: THREE.NormalBlending,
      depthWrite: false,
    });
    this.baubleMesh = new THREE.InstancedMesh(baubleGeo, this.baubleMat, baubleCount);
    this.baubleMesh.frustumCulled = false;
    this.baubleMesh.renderOrder = 1;
    const idMat = new THREE.Matrix4();
    for (let i = 0; i < baubleCount; i++) this.baubleMesh.setMatrixAt(i, idMat);
    this.baubleMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.baubleMesh);

    // -----------------------------------------------------------------------
    // LAYER 3: 960 GLOSSY TANGENTIAL CRYSTAL-LEAF TWIGS (exact area-uniform!)
    // Balanced additive energy across B0..B8 so shiny leaves pop crisply against
    // rich velvety Xanh Ngọc (ZERO white fog overdraw in lower-mid body!)
    // -----------------------------------------------------------------------
    const twigCount = 960;
    const twigGeo = createGlossyCrystalTwigGeometry();
    const twPos = new Float32Array(twigCount * 3);
    const twQuat = new Float32Array(twigCount * 4);
    const twScale = new Float32Array(twigCount * 3);
    const twBurst = new Float32Array(twigCount * 3);
    const twScatter = new Float32Array(twigCount * 3);
    const twHNorm = new Float32Array(twigCount);
    const twShade = new Float32Array(twigCount);
    const twPhase = new Float32Array(twigCount);

    const upVec = new THREE.Vector3(0, 1, 0);
    const dirVec = new THREE.Vector3();
    const qBase = new THREE.Quaternion();
    const qTwist = new THREE.Quaternion();

    for (let i = 0; i < twigCount; i++) {
      const u = (i + Math.random()) / twigCount;
      const hNorm = sampleConeH(u, 0.045, 0.96);
      const theta = i * goldenAngle + (Math.random() - 0.5) * 0.14;
      const rFrac = 0.44 + 0.60 * Math.sqrt(Math.random());
      const pt = sampleConePoint(hNorm, theta, rFrac, 0.7, true);
      twPos[i * 3] = pt.x;
      twPos[i * 3 + 1] = pt.y;
      twPos[i * 3 + 2] = pt.z;

      // Blend radial outward + tangential swirl so shiny crystal leaves gleam across the FRONT face & feathery edges!
      const tangentSign = i % 2 === 0 ? 1 : -1;
      const radialX = Math.cos(pt.angle);
      const radialZ = Math.sin(pt.angle);
      const tanX = -radialZ * tangentSign;
      const tanZ = radialX * tangentSign;
      const mixTan = 0.42 + Math.random() * 0.46;
      // Bottom twigs stay cleanly horizontal/slightly lifted so ZERO sticks hang below the skirt!
      const slopeY = hNorm < 0.16
        ? -0.02 + Math.random() * 0.24
        : -0.14 + (Math.random() - 0.5) * 0.44;
      dirVec.set(
        radialX * (1 - mixTan) + tanX * mixTan,
        slopeY,
        radialZ * (1 - mixTan) + tanZ * mixTan
      ).normalize();

      qBase.setFromUnitVectors(upVec, dirVec);
      qTwist.setFromAxisAngle(dirVec, (Math.random() - 0.5) * Math.PI);
      qBase.premultiply(qTwist);
      twQuat[i * 4] = qBase.x;
      twQuat[i * 4 + 1] = qBase.y;
      twQuat[i * 4 + 2] = qBase.z;
      twQuat[i * 4 + 3] = qBase.w;

      const topTaper = 1.0 - hNorm * 0.30;
      const lenSc = (0.15 + Math.random() * 0.16) * topTaper;
      const widSc = (0.032 + Math.random() * 0.024) * topTaper;
      twScale[i * 3] = widSc;
      twScale[i * 3 + 1] = lenSc;
      twScale[i * 3 + 2] = widSc;

      const bp = randomSphere(0.30, 3.05, 0.68, 1.32, 0.64);
      twBurst[i * 3] = bp[0];
      twBurst[i * 3 + 1] = bp[1] - 0.10;
      twBurst[i * 3 + 2] = bp[2];

      const sp = radialScatterFrom(pt.x, pt.y, pt.z, 1.0, 4.2);
      twScatter[i * 3] = sp[0];
      twScatter[i * 3 + 1] = sp[1];
      twScatter[i * 3 + 2] = sp[2];

      twHNorm[i] = hNorm;
      twShade[i] = clamp(rFrac * 0.85 + Math.random() * 0.20, 0, 1);
      twPhase[i] = Math.random() * Math.PI * 2;
    }

    twigGeo.setAttribute('aTreePos', new THREE.InstancedBufferAttribute(twPos, 3));
    twigGeo.setAttribute('aTreeQuat', new THREE.InstancedBufferAttribute(twQuat, 4));
    twigGeo.setAttribute('aTreeScale', new THREE.InstancedBufferAttribute(twScale, 3));
    twigGeo.setAttribute('aBurstPos', new THREE.InstancedBufferAttribute(twBurst, 3));
    twigGeo.setAttribute('aScatterPos', new THREE.InstancedBufferAttribute(twScatter, 3));
    twigGeo.setAttribute('aHeightNorm', new THREE.InstancedBufferAttribute(twHNorm, 1));
    twigGeo.setAttribute('aShade', new THREE.InstancedBufferAttribute(twShade, 1));
    twigGeo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(twPhase, 1));

    this.twigMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uBurstToTree: { value: 0 },
        uGatherFactor: { value: 0 },
        uIsGather: { value: 0 },
        uWScatter: { value: 0 },
        uPresence: { value: 0 },
        uCharge: { value: 0 },
      },
      vertexShader: TWIG_VERTEX,
      fragmentShader: TWIG_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
    });
    this.twigMesh = new THREE.InstancedMesh(twigGeo, this.twigMat, twigCount);
    this.twigMesh.frustumCulled = false;
    this.twigMesh.renderOrder = 2;
    for (let i = 0; i < twigCount; i++) this.twigMesh.setMatrixAt(i, idMat);
    this.twigMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.twigMesh);

    // -----------------------------------------------------------------------
    // LAYER 4: 320 Crisp White Star Fairy-Lights + 64 Scatter Bokeh Orbs +
    //          2,400 Soft Base Snow Sparkles + 8,200 Fine Additive Diamond Glitter!
    //          (ALL strictly area-uniform + golden-angle -> EVEN top-to-bottom sparkle!)
    // -----------------------------------------------------------------------
    const fairyCount = 320;
    const bokehEnd = 384;
    const baseSparkleEnd = 2784;
    const gCount = 10984;
    const gBurst = new Float32Array(gCount * 3);
    const gTree = new Float32Array(gCount * 3);
    const gScatter = new Float32Array(gCount * 3);
    const gSize = new Float32Array(gCount);
    const gPhase = new Float32Array(gCount);
    const gKind = new Float32Array(gCount);
    const gHNorm = new Float32Array(gCount);

    for (let i = 0; i < gCount; i++) {
      if (i < fairyCount) {
        const u = (i + 0.5) / fairyCount;
        const hNorm = sampleConeH(u, 0.03, 0.96);
        const theta = i * goldenAngle + (Math.random() - 0.5) * 0.18;
        const rFrac = 0.46 + 0.54 * Math.sqrt(Math.random());
        const pt = sampleConePoint(hNorm, theta, rFrac, 0.75, true);
        gTree[i * 3] = pt.x;
        gTree[i * 3 + 1] = pt.y;
        gTree[i * 3 + 2] = pt.z;
        gHNorm[i] = hNorm;
        gKind[i] = 1.0;
        gSize[i] = (4.6 + Math.random() * 4.8) * (1.0 - hNorm * 0.16);
      } else if (i < bokehEnd) {
        const sp = randomSphere(0.7, 5.2, 0.72, 1.48, 0.92);
        gTree[i * 3] = 0;
        gTree[i * 3 + 1] = 0;
        gTree[i * 3 + 2] = 0;
        gScatter[i * 3] = sp[0];
        gScatter[i * 3 + 1] = sp[1];
        gScatter[i * 3 + 2] = sp[2];
        const bp = randomSphere(0.4, 3.4, 0.75, 1.35, 0.85);
        gBurst[i * 3] = bp[0];
        gBurst[i * 3 + 1] = bp[1];
        gBurst[i * 3 + 2] = bp[2];
        gHNorm[i] = 0.5;
        gKind[i] = 2.0;
        gSize[i] = i < fairyCount + 12 ? 15.0 + Math.random() * 12.0 : 5.5 + Math.random() * 7.0;
        gPhase[i] = Math.random() * Math.PI * 2;
        continue;
      } else if (i < baseSparkleEnd) {
        const localIdx = i - bokehEnd;
        const a = localIdx * goldenAngle + (Math.random() - 0.5) * 0.22;
        const rNorm = Math.sqrt(Math.random());
        const r = rNorm * 2.22;
        const edgeDrop = smoothstep(1.36, 2.22, r) * 0.14;
        gTree[i * 3] = Math.cos(a) * r;
        gTree[i * 3 + 1] = treeBottomY + 0.02 - edgeDrop + (Math.random() - 0.5) * 0.18;
        gTree[i * 3 + 2] = Math.sin(a) * r;
        gHNorm[i] = 0.015;
        gKind[i] = 0.0;
        gSize[i] = 1.40 + Math.random() * 1.90;
      } else {
        const localIdx = i - baseSparkleEnd;
        const glitterCount = gCount - baseSparkleEnd;
        const isEdge = localIdx >= glitterCount * 0.76;
        const u = (localIdx + Math.random()) / glitterCount;
        const hNorm = sampleConeH(u, 0.015, 0.985);
        const theta = localIdx * goldenAngle + (Math.random() - 0.5) * 0.14;
        const rFrac = isEdge
          ? 0.94 + Math.random() * 0.26
          : 0.16 + 0.84 * Math.sqrt(Math.random());
        const pt = sampleConePoint(hNorm, theta, rFrac, isEdge ? 1.2 : 0.9, true);
        gTree[i * 3] = pt.x;
        gTree[i * 3 + 1] = pt.y;
        gTree[i * 3 + 2] = pt.z;
        gHNorm[i] = hNorm;
        gKind[i] = 0.0;
        gSize[i] = isEdge ? 1.05 + Math.random() * 1.45 : 1.25 + Math.random() * 1.75;
      }

      const bp = randomSphere(0.15, 3.25, 0.68, 1.30, 0.68);
      gBurst[i * 3] = bp[0];
      gBurst[i * 3 + 1] = bp[1] - 0.08;
      gBurst[i * 3 + 2] = bp[2];

      const sp = radialScatterFrom(gTree[i * 3], gTree[i * 3 + 1], gTree[i * 3 + 2], 0.45, 4.4);
      gScatter[i * 3] = sp[0];
      gScatter[i * 3 + 1] = sp[1];
      gScatter[i * 3 + 2] = sp[2];

      gPhase[i] = Math.random() * Math.PI * 2;
    }

    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute('position', new THREE.BufferAttribute(gTree, 3));
    gGeo.setAttribute('aBurstPos', new THREE.BufferAttribute(gBurst, 3));
    gGeo.setAttribute('aTreePos', new THREE.BufferAttribute(gTree, 3));
    gGeo.setAttribute('aScatterPos', new THREE.BufferAttribute(gScatter, 3));
    gGeo.setAttribute('aSize', new THREE.BufferAttribute(gSize, 1));
    gGeo.setAttribute('aPhase', new THREE.BufferAttribute(gPhase, 1));
    gGeo.setAttribute('aKind', new THREE.BufferAttribute(gKind, 1));
    gGeo.setAttribute('aHeightNorm', new THREE.BufferAttribute(gHNorm, 1));

    this.sparkleMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uBurstToTree: { value: 0 },
        uGatherFactor: { value: 0 },
        uIsGather: { value: 0 },
        uWScatter: { value: 0 },
        uPresence: { value: 0 },
        uCharge: { value: 0 },
      },
      vertexShader: SPARKLE_VERTEX,
      fragmentShader: SPARKLE_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false,
    });
    this.sparklePoints = new THREE.Points(gGeo, this.sparkleMat);
    this.sparklePoints.renderOrder = 3;
    this.group.add(this.sparklePoints);

    // -----------------------------------------------------------------------
    // LAYER D: 42 CHUNKY HEXAGONAL TRANSLUCENT QUARTZ CRYSTALS (Scene 4 Zero-G!)
    // -----------------------------------------------------------------------
    const chunkyQuartzGeo = createSculptedQuartzGeometry(2, 0.20, 0.44);
    this.crystalMat = createJadeCrystalMaterial({
      deep: '#044c4a',
      mid: '#12ccb9',
      light: '#e8fffe',
      rimBoost: 0.78,
    });

    this.crystalMesh = new THREE.InstancedMesh(chunkyQuartzGeo, this.crystalMat, this.crystalCount);
    this.crystalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.group.add(this.crystalMesh);

    const shardPalette = [
      new THREE.Color('#b8fff8'),
      new THREE.Color('#f0ffff'),
      new THREE.Color('#4af5e4'),
      new THREE.Color('#d2fffa'),
    ];

    for (let i = 0; i < this.crystalCount; i++) {
      const hNorm = sampleConeH((i + 0.5) / this.crystalCount, 0.08, 0.88);
      const theta = i * goldenAngle;
      const pt = sampleConePoint(hNorm, theta, 0.35 + Math.random() * 0.45, 0.6, false);
      const tPos = new THREE.Vector3(pt.x, pt.y, pt.z);

      let sScale: THREE.Vector3;
      let minR: number;
      let maxR: number;
      if (i < 10) {
        minR = 1.45;
        maxR = 3.25;
        const w = 0.85 + Math.random() * 0.48;
        const h = w * (1.12 + Math.random() * 0.25);
        sScale = new THREE.Vector3(w, h, w * 0.9);
      } else if (i < 26) {
        minR = 1.15;
        maxR = 3.75;
        const w = 0.48 + Math.random() * 0.34;
        const h = w * (1.10 + Math.random() * 0.28);
        sScale = new THREE.Vector3(w, h, w * 0.9);
      } else {
        minR = 0.95;
        maxR = 4.25;
        const w = 0.26 + Math.random() * 0.22;
        const h = w * (1.10 + Math.random() * 0.26);
        sScale = new THREE.Vector3(w, h, w * 0.9);
      }

      const sp = randomSphere(minR, maxR, 0.88, 1.28, 0.88);
      const sPos = new THREE.Vector3(sp[0], sp[1], sp[2]);

      this.crystalData.push({
        treePos: tPos,
        scatterPos: sPos,
        rotAxis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        rotSpeed: 0.65 + Math.random() * 1.25,
        scatterScale: sScale,
      });

      this.crystalMesh.setColorAt(i, shardPalette[i % shardPalette.length]);
    }
    if (this.crystalMesh.instanceColor) this.crystalMesh.instanceColor.needsUpdate = true;

    // LAYER E: 3 Open Tapered Comet-Arc Shockwave Rings
    const ringConfigs = [
      { rotX: 0.36, rotY: 0.14, rotZ: 0.14, thickness: 0.0068, color: '#64fce9', delay: 0.00, maxScale: 10.4, phase: 0.4, span: 0.86 },
      { rotX: -0.32, rotY: -0.22, rotZ: -0.20, thickness: 0.0048, color: '#1ae3d1', delay: 0.10, maxScale: 11.2, phase: 2.8, span: 0.78 },
      { rotX: 0.20, rotY: -0.28, rotZ: 0.30, thickness: 0.0038, color: '#0ec4b4', delay: 0.18, maxScale: 12.0, phase: 4.9, span: 0.74 },
    ];

    const ringPlaneGeo = new THREE.PlaneGeometry(1.0, 1.0);
    ringConfigs.forEach((cfg) => {
      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uOpacity: { value: 0 },
          uTime: { value: 0 },
          uThickness: { value: cfg.thickness },
          uPhaseOffset: { value: cfg.phase },
          uArcSpan: { value: cfg.span },
          uColor: { value: new THREE.Color(cfg.color) },
        },
        vertexShader: TAPERED_ARC_VERTEX,
        fragmentShader: TAPERED_ARC_FRAGMENT,
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringPlaneGeo, mat);
      mesh.rotation.set(cfg.rotX, cfg.rotY, cfg.rotZ);
      mesh.position.set(0, 0.10, 0.18);
      mesh.userData = cfg;
      this.group.add(mesh);
      this.ringMeshes.push(mesh);
      this.ringMats.push(mat);
    });

    this.igniteFlareMat = new THREE.SpriteMaterial({
      map: createAnamorphicFlareTexture(),
      color: '#d8ffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.igniteFlare = new THREE.Sprite(this.igniteFlareMat);
    this.igniteFlare.position.set(0, 0.12, 0.25);
    this.igniteFlare.scale.set(4.6, 1.05, 1);
    this.group.add(this.igniteFlare);

    // LAYER F: 140 FULL-360° Converging Rays
    const elCount = 140;
    const elArr = new Float32Array(elCount * 6);
    for (let i = 0; i < elCount; i++) {
      const a = (i / elCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
      const zTilt = (Math.random() - 0.5) * 0.55;
      this.energyLineDirs.push({
        dir: new THREE.Vector3(Math.cos(a) * 1.45, Math.sin(a), zTilt).normalize(),
        r0: 3.4 + Math.random() * 4.4,
        len: 1.0 + Math.random() * 1.65,
      });
    }
    const elGeo = new THREE.BufferGeometry();
    this.energyPosAttr = new THREE.BufferAttribute(elArr, 3);
    elGeo.setAttribute('position', this.energyPosAttr);
    this.energyLineMat = new THREE.LineBasicMaterial({
      color: '#a8fff7',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.energyLines = new THREE.LineSegments(elGeo, this.energyLineMat);
    this.group.add(this.energyLines);

    // LAYER G: Sculpted 3D 6-Pointed Crystal Star Topper nestled flush on the sharp spire tip (y = 2.55!)
    this.starCrystalMat = createJadeCrystalMaterial({
      deep: '#0c8e84',
      mid: '#4ef7e5',
      light: '#ffffff',
      rimBoost: 0.92,
    });
    this.starGroup = createSculptedCrystalStar(this.starCrystalMat);
    this.starGroup.position.set(0, 2.55, 0);
    this.group.add(this.starGroup);
  }

  public update(state: TimelineState): void {
    const visible = state.treePresence > 0.004;
    this.group.visible = visible;
    if (!visible) return;

    const rotY = state.t * 0.21;
    this.foliagePoints.rotation.y = rotY;
    this.baubleMesh.rotation.y = rotY;
    this.twigMesh.rotation.y = rotY;
    this.sparklePoints.rotation.y = rotY;
    this.crystalMesh.rotation.y = rotY * 0.55;

    this.occluderCone.visible = state.wTree > 0.72 && state.t >= 4.2;

    const isGather = state.t >= 11.25 ? 1.0 : 0.0;

    const fu = this.foliageMat.uniforms;
    fu.uTime.value = state.t;
    fu.uBurstToTree.value = state.burstToTree;
    fu.uGatherFactor.value = state.gatherFactor;
    fu.uIsGather.value = isGather;
    fu.uWScatter.value = state.wScatter;
    fu.uPresence.value = state.treePresence;
    fu.uCharge.value = state.chargeIce;

    const bau = this.baubleMat.uniforms;
    bau.uTime.value = state.t;
    bau.uBurstToTree.value = state.burstToTree;
    bau.uGatherFactor.value = state.gatherFactor;
    bau.uIsGather.value = isGather;
    bau.uWScatter.value = state.wScatter;
    bau.uPresence.value = state.treePresence;

    const tu = this.twigMat.uniforms;
    tu.uTime.value = state.t;
    tu.uBurstToTree.value = state.burstToTree;
    tu.uGatherFactor.value = state.gatherFactor;
    tu.uIsGather.value = isGather;
    tu.uWScatter.value = state.wScatter;
    tu.uPresence.value = state.treePresence;
    tu.uCharge.value = state.chargeIce;

    const su = this.sparkleMat.uniforms;
    su.uTime.value = state.t;
    su.uBurstToTree.value = state.burstToTree;
    su.uGatherFactor.value = state.gatherFactor;
    su.uIsGather.value = isGather;
    su.uWScatter.value = state.wScatter;
    su.uPresence.value = state.treePresence;
    su.uCharge.value = state.chargeIce;

    const crystalIn = smoothstep(8.72, 9.28, state.t);
    const crystalOut = 1.0 - smoothstep(11.30, 12.32, state.t);
    const crystalEnv = crystalIn * crystalOut;
    this.crystalMesh.visible = crystalEnv > 0.008;

    if (this.crystalMesh.visible) {
      this.crystalMat.uniforms.uTime.value = state.t;
      this.crystalMat.uniforms.uOpacity.value = crystalEnv * state.treePresence;

      const wS = state.wScatter;
      const wT = state.wTree;
      for (let i = 0; i < this.crystalCount; i++) {
        const d = this.crystalData[i];
        this.tmpPos
          .set(0, 0, 0)
          .addScaledVector(d.treePos, wT)
          .addScaledVector(d.scatterPos, wS);

        // Use continuous scatterFactor so crystal orbit swirl has ZERO jump across t=11.25s!
        const swirl = state.scatterFactor * 0.72;
        if (swirl > 0.001) {
          const cs = Math.cos(swirl);
          const sn = Math.sin(swirl);
          const nx = this.tmpPos.x * cs - this.tmpPos.z * sn;
          const nz = this.tmpPos.x * sn + this.tmpPos.z * cs;
          this.tmpPos.x = nx;
          this.tmpPos.z = nz;
        }

        this.tmpQuat.setFromAxisAngle(d.rotAxis, state.t * d.rotSpeed + i * 1.37);
        const sc = easeOutCubic(crystalEnv);
        this.tmpScale.set(
          Math.max(0.0005, d.scatterScale.x * sc),
          Math.max(0.0005, d.scatterScale.y * sc),
          Math.max(0.0005, d.scatterScale.z * sc)
        );
        this.dummy.position.copy(this.tmpPos);
        this.dummy.quaternion.copy(this.tmpQuat);
        this.dummy.scale.copy(this.tmpScale);
        this.dummy.updateMatrix();
        this.crystalMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.crystalMesh.instanceMatrix.needsUpdate = true;
    }

    const rt = state.shatterRingT;
    const ringsActive = rt > 0.001 && rt < 0.999;
    for (let i = 0; i < this.ringMeshes.length; i++) {
      const mesh = this.ringMeshes[i];
      const mat = this.ringMats[i];
      const cfg = mesh.userData as {
        rotX: number;
        rotY: number;
        rotZ: number;
        delay: number;
        maxScale: number;
        phase: number;
      };

      const localT = clamp((rt - cfg.delay) / (1 - cfg.delay), 0, 1);
      mesh.visible = ringsActive && localT > 0.002 && localT < 0.998;
      if (mesh.visible) {
        const expand = easeOutCubic(localT);
        const diameter = 0.95 + expand * cfg.maxScale;
        mesh.scale.set(diameter * 1.22, diameter * 0.88, 1);
        mesh.rotation.z = cfg.rotZ + (i % 2 === 0 ? 1 : -1) * localT * 0.45;

        const fadeIn = smoothstep(0.0, 0.14, localT);
        const fadeOut = 1.0 - smoothstep(0.65, 1.0, localT);
        mat.uniforms.uOpacity.value = fadeIn * fadeOut * (i === 0 ? 0.94 : i === 1 ? 0.78 : 0.56);
        mat.uniforms.uPhaseOffset.value = cfg.phase + localT * (i % 2 === 0 ? 2.2 : -1.8);
        mat.uniforms.uTime.value = state.t;
      }
    }

    const igEnv = smoothstep(8.46, 8.70, state.t) * (1 - smoothstep(8.76, 9.08, state.t));
    this.igniteFlare.visible = igEnv > 0.005;
    if (this.igniteFlare.visible) {
      this.igniteFlareMat.opacity = igEnv * 0.54;
      const sx = 3.2 + easeInOutCubic(igEnv) * 2.2;
      this.igniteFlare.scale.set(sx, 0.82, 1);
    }

    const chargeEnv = smoothstep(7.95, 8.28, state.t) * (1 - smoothstep(8.56, 8.84, state.t));
    const gatherEnv = smoothstep(11.55, 12.10, state.t) * (1 - smoothstep(12.95, 13.55, state.t));
    const lineEnv = Math.max(chargeEnv * 0.72, gatherEnv * 0.78);
    this.energyLines.visible = lineEnv > 0.01;
    if (this.energyLines.visible) {
      this.energyLineMat.opacity = lineEnv * 0.18;
      const arr = this.energyPosAttr.array as Float32Array;
      const pull = chargeEnv > 0.01
        ? clamp((state.t - 7.95) / 0.85, 0, 1)
        : clamp((state.t - 11.55) / 1.95, 0, 1);
      for (let i = 0; i < this.energyLineDirs.length; i++) {
        const d = this.energyLineDirs[i];
        const rHead = Math.max(0.45, d.r0 * (1 - pull * 0.76));
        const rTail = rHead + d.len * (1 - pull * 0.42);
        arr[i * 6] = d.dir.x * rTail;
        arr[i * 6 + 1] = d.dir.y * rTail;
        arr[i * 6 + 2] = d.dir.z * rTail;
        arr[i * 6 + 3] = d.dir.x * rHead;
        arr[i * 6 + 4] = d.dir.y * rHead;
        arr[i * 6 + 5] = d.dir.z * rHead;
      }
      this.energyPosAttr.needsUpdate = true;
    }

    const sOp = state.starOpacity;
    this.starGroup.visible = sOp > 0.005;
    if (this.starGroup.visible) {
      this.starCrystalMat.uniforms.uTime.value = state.t;
      this.starCrystalMat.uniforms.uOpacity.value = sOp;
      const fm = this.starGroup.userData.flareMat as THREE.SpriteMaterial;
      fm.opacity = sOp * 0.54;
      const tm = this.starGroup.userData.tipMat as THREE.MeshBasicMaterial;
      tm.opacity = sOp * 0.92;
      this.starGroup.rotation.y = Math.sin(state.t * 1.0) * 0.35;
      this.starGroup.scale.setScalar(0.45 + 0.55 * sOp);
    }
  }
}
