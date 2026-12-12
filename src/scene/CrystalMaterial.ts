import * as THREE from 'three';

/**
 * Custom GLSL Translucent Faceted Jade Crystal Shader
 * Recreates the exact glassy translucent facets, bright silver-white specular reflection planes,
 * internal frost veins, and luminous Fresnel edges observed in ref_0.4.png & ref_10.4.png —
 * crafted in IT Club HUMG's signature Jade-Turquoise palette.
 */
const CRYSTAL_VERTEX = /* glsl */ `
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  varying vec3 vInstanceColor;

  void main() {
    vLocalPos = position;
    #ifdef USE_INSTANCING_COLOR
      vInstanceColor = instanceColor;
    #else
      vInstanceColor = vec3(1.0);
    #endif

    vec4 localPosition = vec4(position, 1.0);
    vec3 transformedNormal = normal;

    #ifdef USE_INSTANCING
      localPosition = instanceMatrix * localPosition;
      transformedNormal = mat3(instanceMatrix) * transformedNormal;
    #endif

    vec4 worldPosition = modelMatrix * localPosition;
    vWorldPos = worldPosition.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * transformedNormal);

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const CRYSTAL_FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  uniform float uTime;
  uniform float uRimBoost;
  uniform vec3 uDeepColor;
  uniform vec3 uMidColor;
  uniform vec3 uLightColor;

  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;
  varying vec3 vInstanceColor;

  void main() {
    if (uOpacity <= 0.005) discard;

    // Recompute crisp per-triangle flat face normal from screen-space derivatives!
    vec3 fdx = dFdx(vWorldPos);
    vec3 fdy = dFdy(vWorldPos);
    vec3 N = normalize(cross(fdx, fdy));
    if (!gl_FrontFacing) N = -N;

    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);

    // Sharp glassy Fresnel edge highlight
    float fresnel = pow(1.0 - ndotv, 2.1);

    // Three directional studio lights to create rich glossy crystalline facet reflections (like ref_0.4 & ref_10.4)
    vec3 L1 = normalize(vec3(0.55, 0.78, 0.65));
    vec3 L2 = normalize(vec3(-0.75, 0.35, 0.55));
    vec3 L3 = normalize(vec3(0.15, -0.65, 0.85));

    float diff1 = max(dot(N, L1), 0.0);
    float diff2 = max(dot(N, L2), 0.0);

    vec3 H1 = normalize(L1 + V);
    vec3 H2 = normalize(L2 + V);
    vec3 H3 = normalize(L3 + V);

    // High-luster specular reflection planes + luminous quartz tip sheen (exact look of ref_0.4 & ref_10.4!)
    float spec1 = pow(max(dot(N, H1), 0.0), 48.0);
    float spec2 = pow(max(dot(N, H2), 0.0), 28.0);
    float spec3 = pow(max(dot(N, H3), 0.0), 16.0);

    // Subtle internal crystalline sheen + bright glowing crystal tip catchlight
    float vein = 0.5 + 0.5 * sin(vLocalPos.y * 12.0 + vLocalPos.x * 9.0 + uTime * 0.8);
    float tipSheen = smoothstep(0.18, 0.44, abs(vLocalPos.y)) * 0.38;

    // Base glassy jade body with crisp contrast between shadowed & lit facets
    vec3 baseCol = mix(uDeepColor, uMidColor, clamp(diff1 * 0.72 + diff2 * 0.32 + vein * 0.12, 0.0, 1.0));
    baseCol *= vInstanceColor;

    // Luminous icy Fresnel edge + sharp mirror-like white specular flashes (triggers selective Bloom!)
    vec3 rimCol = uLightColor * (fresnel * (0.62 + uRimBoost * 0.45) + tipSheen * uRimBoost);
    vec3 specCol = vec3(0.96, 1.0, 1.0) * (spec1 * 1.15 + spec2 * 0.52 + spec3 * 0.24);

    vec3 finalCol = baseCol + rimCol + specCol;
    float alpha = clamp((0.54 + fresnel * 0.40 + spec1 * 0.35) * uOpacity, 0.0, 0.98);
    gl_FragColor = vec4(finalCol, alpha);
  }
`;

export function createJadeCrystalMaterial(options?: {
  deep?: string;
  mid?: string;
  light?: string;
  rimBoost?: number;
}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uOpacity: { value: 1.0 },
      uTime: { value: 0.0 },
      uRimBoost: { value: options?.rimBoost ?? 0.55 },
      uDeepColor: { value: new THREE.Color(options?.deep ?? '#005652') },
      uMidColor: { value: new THREE.Color(options?.mid ?? '#0dd9c4') },
      uLightColor: { value: new THREE.Color(options?.light ?? '#9efdf4') },
    },
    vertexShader: CRYSTAL_VERTEX,
    fragmentShader: CRYSTAL_FRAGMENT,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: true,
  });
}

/**
 * Generates an organic sculpted asymmetric 5/6-faceted elongated quartz crystal geometry
 * (matching the natural quartz shards in ref_0.4.png and ref_10.4.png).
 */
export function createSculptedQuartzGeometry(seed = 1, radius = 0.13, halfLen = 0.48): THREE.BufferGeometry {
  const sides = 5 + (seed % 2);
  const waistTop = halfLen * (0.28 + (seed % 3) * 0.06);
  const waistBot = -halfLen * (0.22 + ((seed + 1) % 3) * 0.05);

  const ringTop: [number, number, number][] = [];
  const ringBot: [number, number, number][] = [];

  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + seed * 0.4;
    const rScale = 0.78 + 0.34 * Math.abs(Math.sin(i * 1.7 + seed));
    const rT = radius * rScale;
    const rB = radius * (rScale * 0.88);
    ringTop.push([Math.cos(a) * rT, waistTop, Math.sin(a) * rT]);
    ringBot.push([Math.cos(a + 0.12) * rB, waistBot, Math.sin(a + 0.12) * rB]);
  }

  const tipTop: [number, number, number] = [(seed % 2 === 0 ? 0.02 : -0.02), halfLen, 0.01];
  const tipBot: [number, number, number] = [(seed % 2 === 0 ? -0.015 : 0.015), -halfLen * 0.92, -0.01];

  const pos: number[] = [];
  for (let i = 0; i < sides; i++) {
    const next = (i + 1) % sides;
    const t1 = ringTop[i];
    const t2 = ringTop[next];
    const b1 = ringBot[i];
    const b2 = ringBot[next];

    // Top crystal pyramid
    pos.push(...tipTop, ...t2, ...t1);
    // Middle sculpted bevel prism faces
    pos.push(...t1, ...t2, ...b2);
    pos.push(...t1, ...b2, ...b1);
    // Bottom crystal pyramid
    pos.push(...tipBot, ...b1, ...b2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an anamorphic horizontal lens-flare + radial glint sprite texture
 * (exact flare style on the center crystal of ref_0.4.png and star glints of ref_4.8.png).
 */
export function createAnamorphicFlareTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Soft circular jade-white core
  const rad = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.34);
  rad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  rad.addColorStop(0.14, 'rgba(210,255,250,0.92)');
  rad.addColorStop(0.42, 'rgba(26,227,209,0.22)');
  rad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // Wide sharp horizontal anamorphic streak
  const hGrad = ctx.createLinearGradient(0, cy, size, cy);
  hGrad.addColorStop(0, 'rgba(0,0,0,0)');
  hGrad.addColorStop(0.32, 'rgba(130,255,242,0.35)');
  hGrad.addColorStop(0.5, 'rgba(255,255,255,1.0)');
  hGrad.addColorStop(0.68, 'rgba(130,255,242,0.35)');
  hGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, cy - 2.2, size, 4.4);

  // Shorter crisp vertical spike
  const vGrad = ctx.createLinearGradient(cx, cy - 55, cx, cy + 55);
  vGrad.addColorStop(0, 'rgba(0,0,0,0)');
  vGrad.addColorStop(0.5, 'rgba(255,255,255,0.85)');
  vGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(cx - 1.6, cy - 55, 3.2, 110);

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.22, 'rgba(180,255,248,0.75)');
  grad.addColorStop(0.55, 'rgba(26,227,209,0.18)');
  grad.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}
