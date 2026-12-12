import * as THREE from 'three';
import { TimelineState, clamp, smoothstep } from '../config/timeline';
import { createSoftGlowTexture } from './CrystalMaterial';

const SILK_RIBBON_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying float vFrontness;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    // Track whether this ribbon segment sits on the front or rear side of the tree in view space!
    vec4 centerMv = modelViewMatrix * vec4(0.0, position.y, 0.0, 1.0);
    vFrontness = smoothstep(-0.35, 0.45, mvPos.z - centerMv.z);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const SILK_RIBBON_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uTime;
  varying vec2 vUv;
  varying float vFrontness;

  void main() {
    if (uProgress <= 0.001) discard;

    float tailFade = smoothstep(0.0, 0.16, vUv.x);
    float headMask = 1.0 - smoothstep(uProgress - 0.055, uProgress + 0.005, vUv.x);
    float mask = tailFade * headMask;
    if (mask <= 0.002) discard;

    float activeWind = 1.0 - smoothstep(0.90, 0.99, uProgress);
    float tipGlow = exp(-pow((vUv.x - uProgress) * 24.0, 2.0)) * step(vUv.x, uProgress + 0.02) * activeWind;

    float crossDist = abs(vUv.y - 0.5) * 2.0;
    float coreSpine = exp(-crossDist * crossDist * 6.5);
    float softAura  = exp(-crossDist * crossDist * 1.9) * 0.48;
    float shimmer = 0.88 + 0.12 * sin(vUv.x * 16.0 - uTime * 2.8);

    // Back-side attenuation softly veils rear turns behind the plush tree while front diagonal sweeps & top S-curve shine!
    float topKeep = smoothstep(0.76, 0.92, vUv.x);
    float depthVis = mix(0.18 + 0.82 * vFrontness, 1.0, topKeep);

    vec3 jade = vec3(0.14, 0.96, 0.90);
    vec3 ice  = vec3(1.00, 1.00, 1.00);
    vec3 col = mix(jade, ice, clamp(coreSpine * 0.92 + tipGlow * 0.5, 0.0, 1.0));
    col *= (1.02 * shimmer + tipGlow * 0.72);

    gl_FragColor = vec4(col, (coreSpine + softAura) * mask * depthVis * 0.88);
  }
`;

const RIBBON_DUST_VERTEX = /* glsl */ `
  uniform float uProgress;
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aU;
  attribute float aSize;
  attribute float aPhase;
  varying float vAlpha;

  void main() {
    float headMask = 1.0 - smoothstep(uProgress - 0.055, uProgress + 0.005, aU);
    float tailFade = smoothstep(0.0, 0.08, aU);
    vec3 pos = position;
    pos.y += sin(uTime * 2.4 + aPhase) * 0.015;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    vec4 centerMv = modelViewMatrix * vec4(0.0, pos.y, 0.0, 1.0);
    float frontVis = mix(0.22 + 0.78 * smoothstep(-0.35, 0.45, mvPos.z - centerMv.z), 1.0, smoothstep(0.82, 0.95, aU));

    gl_Position = projectionMatrix * mvPos;
    float tw = 0.62 + 0.38 * sin(uTime * 4.2 + aPhase);
    gl_PointSize = aSize * tw * uPixelRatio * (12.8 / max(1.0, -mvPos.z));
    vAlpha = headMask * tailFade * tw * frontVis * 0.66;
  }
`;

const RIBBON_DUST_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  void main() {
    if (vAlpha < 0.01) discard;
    vec2 cxy = 2.0 * gl_PointCoord - 1.0;
    float r2 = dot(cxy, cxy);
    if (r2 > 1.0) discard;
    float edge = smoothstep(1.0, 0.12, r2);
    float glow = exp(-r2 * 6.0) * edge;
    vec3 col = mix(vec3(0.22, 0.94, 0.88), vec3(1.0, 1.0, 1.0), glow * 0.88);
    gl_FragColor = vec4(col, glow * vAlpha);
  }
`;

const HEART_DUST_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uReveal;
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aPhase;
  attribute float aInner;
  varying float vAlpha;
  varying float vInner;

  void main() {
    vec3 pos = position;
    pos.x += sin(uTime * 2.0 + aPhase) * 0.004;
    pos.y += cos(uTime * 1.9 + aPhase) * 0.004;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    float tw = 0.72 + 0.28 * sin(uTime * 3.4 + aPhase);
    gl_PointSize = aSize * tw * uPixelRatio * (12.5 / max(1.0, -mvPos.z));
    vInner = aInner;
    vAlpha = uReveal * tw * (aInner > 0.5 ? 0.44 : 0.88);
  }
`;

const HEART_DUST_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  varying float vInner;
  void main() {
    if (vAlpha < 0.01) discard;
    vec2 cxy = 2.0 * gl_PointCoord - 1.0;
    float r2 = dot(cxy, cxy);
    if (r2 > 1.0) discard;
    float edge = smoothstep(1.0, 0.12, r2);
    float glow = exp(-r2 * 5.8) * edge;
    vec3 col = mix(vec3(0.24, 0.96, 0.90), vec3(1.0, 1.0, 1.0), glow * (vInner > 0.5 ? 0.72 : 0.92));
    gl_FragColor = vec4(col, glow * vAlpha);
  }
`;

const APEX_PUFF_VERTEX = /* glsl */ `
  uniform float uPuff;
  uniform float uPixelRatio;
  attribute vec3 aVel;
  attribute float aSize;
  varying float vAlpha;

  void main() {
    vec3 pos = position + aVel * uPuff * 0.62;
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = aSize * (1.0 - uPuff * 0.5) * uPixelRatio * (12.5 / max(1.0, -mvPos.z));
    vAlpha = smoothstep(0.0, 0.18, uPuff) * (1.0 - smoothstep(0.45, 1.0, uPuff)) * 0.78;
  }
`;

const APEX_PUFF_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  void main() {
    if (vAlpha < 0.01) discard;
    vec2 cxy = 2.0 * gl_PointCoord - 1.0;
    float r2 = dot(cxy, cxy);
    if (r2 > 1.0) discard;
    float g = exp(-r2 * 6.2) * smoothstep(1.0, 0.12, r2);
    gl_FragColor = vec4(mix(vec3(0.28, 0.94, 0.88), vec3(1.0), g), g * vAlpha);
  }
`;

function createHeartPoints(scaleX = 0.025, scaleY = 0.023, steps = 120): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3) * scaleX;
    const y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * scaleY;
    pts.push(new THREE.Vector3(x, y, 0));
  }
  return pts;
}

/**
 * Delicate contour-hugging silk ribbon nestled RIGHT ON the feathery boughs with rear occlusion
 * + airy lower-right flourish + graceful tight spire S-curve connecting directly into heart bottom tip (crop_apex_v7!)
 */
function buildOrganicSilkRibbon(): {
  geo: THREE.BufferGeometry;
  curve: THREE.CatmullRomCurve3;
} {
  const controlPts: THREE.Vector3[] = [
    new THREE.Vector3(-1.35, -2.18, 0.98),
    new THREE.Vector3(-0.35, -1.82, 1.48),
    new THREE.Vector3(0.85, -1.35, 1.22),
    new THREE.Vector3(1.68, -0.78, 0.42), // Iconic airy lower-right outward flourish
    new THREE.Vector3(1.38, -0.30, -0.78),
    new THREE.Vector3(0.10, -0.05, -1.22),
    new THREE.Vector3(-1.12, 0.16, -0.62),
    new THREE.Vector3(-1.05, 0.42, 0.68), // Emerges mid-left front
    new THREE.Vector3(-0.15, 0.72, 1.04),
    new THREE.Vector3(0.76, 1.08, 0.62),  // Sweeps diagonally up-right across upper chest
    new THREE.Vector3(0.62, 1.42, -0.40),
    new THREE.Vector3(-0.28, 1.66, -0.32),
    // Hugs the lush upper spire tightly (NO awkward bent wire protruding into black empty space!)
    new THREE.Vector3(-0.40, 1.82, 0.34),
    new THREE.Vector3(-0.08, 2.06, 0.30),
    new THREE.Vector3(0.14, 2.26, 0.18),
    new THREE.Vector3(0.0, 2.46, 0.04),   // Flows seamlessly right into the bottom cleft of the heart!
  ];

  const curve = new THREE.CatmullRomCurve3(controlPts);
  const segs = 260;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const c = curve.getPointAt(u);
    const tan = curve.getTangentAt(u);
    const out = new THREE.Vector3(c.x, 0.02, c.z);
    if (out.lengthSq() < 0.001) out.set(0, 0, 1);
    else out.normalize();
    const side = new THREE.Vector3().crossVectors(tan, out).normalize();
    const entryTaper = Math.sin(Math.min(1, u / 0.12) * Math.PI * 0.5);
    const w = 0.082 * (1 - u * 0.32) * entryTaper;

    const p1 = c.clone().addScaledVector(side, w);
    const p2 = c.clone().addScaledVector(side, -w);
    positions.push(p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    uvs.push(u, 1, u, 0);

    if (i < segs) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return { geo, curve };
}

export class SilkRibbonAndHeart {
  private group: THREE.Group;

  private ribbonGroup: THREE.Group;
  private ribbonMat: THREE.ShaderMaterial;
  private ribbonDustMat: THREE.ShaderMaterial;
  private ribbonCurve: THREE.CatmullRomCurve3;
  private cometSprite: THREE.Sprite;
  private cometMat: THREE.SpriteMaterial;

  private apexPuff: THREE.Points;
  private apexPuffMat: THREE.ShaderMaterial;

  private heartGroup: THREE.Group;
  private heartCoreFilamentMat: THREE.MeshBasicMaterial;
  private heartOuterFilamentMat: THREE.MeshBasicMaterial;
  private heartDustMat: THREE.ShaderMaterial;
  private heartGlowMat: THREE.SpriteMaterial;

  constructor(parent: THREE.Group) {
    this.group = new THREE.Group();
    parent.add(this.group);

    this.ribbonGroup = new THREE.Group();
    this.group.add(this.ribbonGroup);

    const { geo: rGeo, curve } = buildOrganicSilkRibbon();
    this.ribbonCurve = curve;

    this.ribbonMat = new THREE.ShaderMaterial({
      uniforms: {
        uProgress: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: SILK_RIBBON_VERTEX,
      fragmentShader: SILK_RIBBON_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
    });
    const ribbonMesh = new THREE.Mesh(rGeo, this.ribbonMat);
    ribbonMesh.renderOrder = 4;
    this.ribbonGroup.add(ribbonMesh);

    const dustCount = 2600;
    const dPos = new Float32Array(dustCount * 3);
    const dU = new Float32Array(dustCount);
    const dSize = new Float32Array(dustCount);
    const dPhase = new Float32Array(dustCount);

    for (let i = 0; i < dustCount; i++) {
      const u = Math.random();
      const pt = curve.getPointAt(u);
      const spread = (0.025 + (1 - u) * 0.085) * Math.pow(Math.random(), 0.72);
      const a = Math.random() * Math.PI * 2;
      dPos[i * 3] = pt.x + Math.cos(a) * spread;
      dPos[i * 3 + 1] = pt.y + (Math.random() - 0.5) * spread;
      dPos[i * 3 + 2] = pt.z + Math.sin(a) * spread;
      dU[i] = u;
      dSize[i] = 1.15 + Math.random() * 1.7;
      dPhase[i] = Math.random() * Math.PI * 2;
    }

    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
    dustGeo.setAttribute('aU', new THREE.BufferAttribute(dU, 1));
    dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dSize, 1));
    dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dPhase, 1));

    this.ribbonDustMat = new THREE.ShaderMaterial({
      uniforms: {
        uProgress: { value: 0 },
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: RIBBON_DUST_VERTEX,
      fragmentShader: RIBBON_DUST_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthTest: true,
      depthWrite: false,
    });
    const ribbonDust = new THREE.Points(dustGeo, this.ribbonDustMat);
    ribbonDust.renderOrder = 4;
    this.ribbonGroup.add(ribbonDust);

    this.cometMat = new THREE.SpriteMaterial({
      map: createSoftGlowTexture(),
      color: '#f2ffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.cometSprite = new THREE.Sprite(this.cometMat);
    this.cometSprite.scale.set(0.45, 0.45, 1);
    this.ribbonGroup.add(this.cometSprite);

    // Delicate Star->Heart Transition Puff
    const pCount = 150;
    const pPos = new Float32Array(pCount * 3);
    const pVel = new Float32Array(pCount * 3);
    const pSize = new Float32Array(pCount);
    for (let i = 0; i < pCount; i++) {
      pPos[i * 3] = 0;
      pPos[i * 3 + 1] = 2.66;
      pPos[i * 3 + 2] = 0;
      const a = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const sp = 0.22 + Math.random() * 0.78;
      pVel[i * 3] = Math.sin(phi) * Math.cos(a) * sp;
      pVel[i * 3 + 1] = Math.cos(phi) * sp;
      pVel[i * 3 + 2] = Math.sin(phi) * Math.sin(a) * sp;
      pSize[i] = 1.3 + Math.random() * 2.0;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeo.setAttribute('aVel', new THREE.BufferAttribute(pVel, 3));
    pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1));
    this.apexPuffMat = new THREE.ShaderMaterial({
      uniforms: {
        uPuff: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: APEX_PUFF_VERTEX,
      fragmentShader: APEX_PUFF_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.apexPuff = new THREE.Points(pGeo, this.apexPuffMat);
    this.group.add(this.apexPuff);

    // Calm Romantic Sparkling Stardust Hollow Heart nestled flush on the sharp spire tip (y = 2.84 -> bottom tip at 2.45!)
    this.heartGroup = new THREE.Group();
    this.heartGroup.position.set(0, 2.84, 0);
    this.group.add(this.heartGroup);

    const heartPts = createHeartPoints(0.025, 0.023, 120);
    const heartCurve = new THREE.CatmullRomCurve3(heartPts, true);

    this.heartOuterFilamentMat = new THREE.MeshBasicMaterial({
      color: '#1ce8d5',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.heartCoreFilamentMat = new THREE.MeshBasicMaterial({
      color: '#f4ffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.heartGroup.add(new THREE.Mesh(new THREE.TubeGeometry(heartCurve, 128, 0.022, 8, true), this.heartOuterFilamentMat));
    this.heartGroup.add(new THREE.Mesh(new THREE.TubeGeometry(heartCurve, 128, 0.010, 6, true), this.heartCoreFilamentMat));

    // 960 sparkling stardust particles: 660 encrusting the luminous rim + 300 airy gossamer sparkles inside the twin lobes (REF crop_apex_v7!)
    const hCount = 960;
    const hPos = new Float32Array(hCount * 3);
    const hSize = new Float32Array(hCount);
    const hPhase = new Float32Array(hCount);
    const hInner = new Float32Array(hCount);

    for (let i = 0; i < hCount; i++) {
      const isInner = i >= 660;
      const p = heartCurve.getPointAt(Math.random());
      if (isInner) {
        const shrink = 0.20 + Math.pow(Math.random(), 0.7) * 0.72;
        hPos[i * 3] = p.x * shrink;
        hPos[i * 3 + 1] = p.y * shrink;
        hPos[i * 3 + 2] = (Math.random() - 0.5) * 0.04;
        hSize[i] = 0.95 + Math.random() * 1.15;
        hInner[i] = 1.0;
      } else {
        const j = 0.036 * Math.pow(Math.random(), 0.75);
        const a = Math.random() * Math.PI * 2;
        hPos[i * 3] = p.x + Math.cos(a) * j;
        hPos[i * 3 + 1] = p.y + Math.sin(a) * j;
        hPos[i * 3 + 2] = (Math.random() - 0.5) * 0.045;
        hSize[i] = 1.25 + Math.random() * 1.85;
        hInner[i] = 0.0;
      }
      hPhase[i] = Math.random() * Math.PI * 2;
    }

    const hDustGeo = new THREE.BufferGeometry();
    hDustGeo.setAttribute('position', new THREE.BufferAttribute(hPos, 3));
    hDustGeo.setAttribute('aSize', new THREE.BufferAttribute(hSize, 1));
    hDustGeo.setAttribute('aPhase', new THREE.BufferAttribute(hPhase, 1));
    hDustGeo.setAttribute('aInner', new THREE.BufferAttribute(hInner, 1));

    this.heartDustMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: HEART_DUST_VERTEX,
      fragmentShader: HEART_DUST_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.heartGroup.add(new THREE.Points(hDustGeo, this.heartDustMat));

    // Tiny soft white cleft shimmer right at the heart center crease (EXACT REF crop_apex_v7 — NO murky teal circle!)
    this.heartGlowMat = new THREE.SpriteMaterial({
      map: createSoftGlowTexture(),
      color: '#ecffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const heartCleftGlow = new THREE.Sprite(this.heartGlowMat);
    heartCleftGlow.position.set(0, -0.04, 0.02);
    heartCleftGlow.scale.set(0.36, 0.44, 1);
    this.heartGroup.add(heartCleftGlow);
  }

  public update(state: TimelineState): void {
    const rVis = state.ribbonProgress > 0.002;
    this.ribbonGroup.visible = rVis;
    if (rVis) {
      // Gentle slow lock so lower-right flourish & front S-curve stay framed cleanly like REF pair_6!
      this.ribbonGroup.rotation.y = Math.sin(state.t * 0.22) * 0.12;
      this.ribbonMat.uniforms.uProgress.value = state.ribbonProgress;
      this.ribbonMat.uniforms.uTime.value = state.t;

      this.ribbonDustMat.uniforms.uProgress.value = state.ribbonProgress;
      this.ribbonDustMat.uniforms.uTime.value = state.t;

      const tipPos = this.ribbonCurve.getPointAt(clamp(state.ribbonProgress, 0, 1));
      this.cometSprite.position.copy(tipPos);
      const tipFade = state.ribbonProgress < 0.94 ? 1 : clamp(1 - (state.ribbonProgress - 0.94) / 0.055, 0, 1);
      this.cometMat.opacity = tipFade * 0.88;
    }

    const puffT = smoothstep(16.05, 16.76, state.t);
    this.apexPuff.visible = puffT > 0.002 && puffT < 0.998;
    if (this.apexPuff.visible) {
      this.apexPuffMat.uniforms.uPuff.value = puffT;
    }

    const hVis = state.heartReveal > 0.005;
    this.heartGroup.visible = hVis;
    if (hVis) {
      const hr = state.heartReveal;
      const beat = state.beatPulse;
      this.heartGroup.scale.setScalar((0.42 + 0.58 * hr) * (1.0 + beat * 0.085));
      this.heartGroup.rotation.y = Math.sin(state.t * 0.95) * 0.12;

      this.heartOuterFilamentMat.opacity = hr * (0.48 + beat * 0.03);
      this.heartCoreFilamentMat.opacity = hr * 0.90;
      this.heartDustMat.uniforms.uTime.value = state.t;
      this.heartDustMat.uniforms.uReveal.value = hr;
      this.heartGlowMat.opacity = hr * (0.52 + beat * 0.04);
    }
  }
}
