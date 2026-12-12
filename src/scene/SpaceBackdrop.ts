import * as THREE from 'three';

/**
 * Pure Obsidian Pitch-Black Space + High-Contrast S-Spiral Contour Vortex & Horizontal Galaxy Wings
 * Fixes Gap #2 (obsidian contrast, zero teal fog), Gap #4 (fine contour lines + dark top/bottom),
 * and Gap #12 (crisp falling snow specks, zero oversized blurry bokeh blobs).
 */
const SPACE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SPACE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uVortex;
  uniform float uVortexPhase;
  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;

    // 96% TRUE OBSIDIAN BLACK (#000002) — maximizes subject luminance & crisp luxury contrast!
    vec3 col = vec3(0.0001, 0.0004, 0.0007);

    // Whisper-faint organic jade nebula strictly tucked in upper-left (peak < 0.022 — ZERO teal fog wash!)
    float w1 = sin(uv.x * 4.2 + uTime * 0.05 + sin(uv.y * 3.4 - uTime * 0.03) * 0.9);
    float w2 = cos(uv.x * 2.5 - uv.y * 3.8 + uTime * 0.04 + w1 * 0.7);
    float silky = 0.5 + 0.5 * sin(w1 * 1.3 + w2 * 1.1);

    float leftNebula = exp(-pow(length((uv - vec2(0.14, 0.78)) * vec2(2.6, 4.4)), 2.0));
    float rightEcho  = exp(-pow(length((uv - vec2(0.86, 0.74)) * vec2(3.4, 5.2)), 2.0));
    float nebula = (leftNebula * 0.9 + rightEcho * 0.28) * (0.45 + 0.55 * silky);
    col += mix(vec3(0.001, 0.011, 0.013), vec3(0.003, 0.023, 0.023), silky) * nebula;

    // SCENE 1 -> 2 CONTINUOUS SILKY S-NEBULA VEIL -> HORIZONTAL GALAXY WINGS (ZERO chunky circular rings or dark spokes!)
    if (uVortex > 0.003) {
      vec2 p = (uv - 0.5) * vec2(1.78, 1.0);
      float r = length(p);
      float ang = atan(p.y, p.x);

      // Phase 0 (1.50s - 1.95s): Sweeping diagonal S-curve galaxy sheet flowing TOP-RIGHT -> CENTER -> BOTTOM-LEFT!
      float sCurveY = 0.56 * p.x - 0.18 * sin(p.x * 3.4);
      float distToStream = abs(p.y - sCurveY);
      float sVeil = exp(-pow(distToStream / (0.28 + r * 0.30), 2.0));

      // Ultra-delicate silky contour lines etched gently inside the S-veil (ZERO loud thick stripes!)
      float contour = 0.5 + 0.5 * sin(distToStream * 46.0 - r * 8.0 + uTime * 2.6 + sin(p.x * 4.5) * 1.2);
      float fineLines = pow(contour, 9.0) * smoothstep(0.10, 0.34, r) * sVeil;
      float eyeMask = smoothstep(0.06, 0.24, r) * smoothstep(1.38, 0.18, r);
      float phase0Body = sVeil * (0.62 + 0.38 * contour) * eyeMask;

      // Phase 1 (2.05s - 2.75s): Continuous silky horizontal galaxy light fan (hair-fine rays, pitch-black top & bottom!)
      float horizFan = exp(-pow(p.y / (0.11 + abs(p.x) * 0.44), 2.0));
      float hairRays = 0.72 + 0.28 * sin(atan(p.y, abs(p.x) + 0.08) * 52.0 - uTime * 1.4 + r * 6.0)
                     * (0.7 + 0.3 * sin(atan(p.y, abs(p.x) + 0.08) * 23.0 + r * 3.0));
      float phase1Wings = horizFan * hairRays * smoothstep(0.05, 0.20, r) * smoothstep(1.42, 0.16, r);

      float body = mix(phase0Body, phase1Wings * 0.92 + phase0Body * 0.22, uVortexPhase);
      float lines = fineLines * (1.0 - uVortexPhase * 0.65);

      float hudDim = 1.0 - 0.76 * smoothstep(0.42, 0.06, uv.x) * smoothstep(0.58, 0.92, uv.y);

      vec3 deepJade   = vec3(0.003, 0.062, 0.064);
      vec3 midJade    = vec3(0.015, 0.175, 0.170);
      vec3 contourIce = vec3(0.22, 0.56, 0.54);

      vec3 vCol = mix(deepJade, midJade, clamp(body * 1.25, 0.0, 1.0)) * body;
      vCol += contourIce * lines * 0.38;
      col += vCol * hudDim * uVortex * 0.92;
    }

    float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
    gl_FragColor = vec4(max(col + dither, vec3(0.0)), 1.0);
  }
`;

const STAR_SNOW_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSpeed;
  attribute float aDrift;
  attribute float aIsSnow;
  varying float vAlpha;
  varying float vIsSnow;

  void main() {
    vec3 pos = position;
    float spanY = 12.0;
    pos.y = mod(pos.y - uTime * aSpeed + 6.0, spanY) - 6.0;
    pos.x = mod(pos.x + sin(uTime * 0.55 + aPhase) * aDrift + 11.5, 23.0) - 11.5;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = aSize * uPixelRatio * (11.5 / max(1.0, -mvPos.z));

    float edgeFade = smoothstep(-6.0, -4.6, pos.y) * smoothstep(6.0, 4.6, pos.y);
    float twinkle = aIsSnow > 0.5
      ? (0.72 + 0.28 * sin(uTime * 1.8 + aPhase))
      : (0.48 + 0.52 * sin(uTime * 2.5 + aPhase));
    vAlpha = edgeFade * twinkle * (aIsSnow > 0.5 ? 0.78 : 0.65);
    vIsSnow = aIsSnow;
  }
`;

const STAR_SNOW_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  varying float vIsSnow;
  void main() {
    vec2 cxy = 2.0 * gl_PointCoord - 1.0;
    float r2 = dot(cxy, cxy);
    if (r2 > 1.0) discard;
    float edge = smoothstep(1.0, 0.14, r2);
    // Crisp tiny snow dots & pinpoint distant stars (ZERO giant blurry foreground circles!)
    float shape = vIsSnow > 0.5
      ? (smoothstep(0.72, 0.15, sqrt(r2)) * 0.72 + exp(-r2 * 5.2) * 0.45) * edge
      : exp(-r2 * 7.8) * edge;
    vec3 col = vIsSnow > 0.5
      ? mix(vec3(0.62, 0.96, 0.94), vec3(1.0, 1.0, 1.0), shape)
      : mix(vec3(0.45, 0.90, 0.88), vec3(1.0, 1.0, 1.0), shape);
    gl_FragColor = vec4(col, shape * vAlpha);
  }
`;

export class SpaceBackdrop {
  private spaceMat: THREE.ShaderMaterial;
  private starMat: THREE.ShaderMaterial;

  constructor(scene: THREE.Scene) {
    this.spaceMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uVortex: { value: 0 },
        uVortexPhase: { value: 0 },
      },
      vertexShader: SPACE_VERTEX,
      fragmentShader: SPACE_FRAGMENT,
      depthWrite: false,
      depthTest: false,
    });

    const plane = new THREE.Mesh(new THREE.PlaneGeometry(86, 50), this.spaceMat);
    plane.position.set(0, 0, -28);
    plane.renderOrder = -10;
    scene.add(plane);

    // 1,350 pinpoint stars + 320 crisp delicate falling snowflakes (exact REF density & sharpness!)
    const count = 1670;
    const pos = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const speeds = new Float32Array(count);
    const drifts = new Float32Array(count);
    const isSnowArr = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const isSnow = i >= 1350;
      pos[i * 3] = (Math.random() - 0.5) * 22.0;
      pos[i * 3 + 1] = Math.random() * 12.0 - 6.0;
      pos[i * 3 + 2] = isSnow ? (Math.random() - 0.5) * 8.5 : -4.5 - Math.random() * 12.0;

      if (isSnow) {
        sizes[i] = 1.6 + Math.random() * 1.9;
        speeds[i] = 0.24 + Math.random() * 0.34;
        drifts[i] = 0.22 + Math.random() * 0.24;
        isSnowArr[i] = 1.0;
      } else {
        sizes[i] = 0.8 + Math.random() * 1.5;
        speeds[i] = 0.015 + Math.random() * 0.04;
        drifts[i] = 0.02;
        isSnowArr[i] = 0.0;
      }
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aDrift', new THREE.BufferAttribute(drifts, 1));
    geo.setAttribute('aIsSnow', new THREE.BufferAttribute(isSnowArr, 1));

    this.starMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: STAR_SNOW_VERTEX,
      fragmentShader: STAR_SNOW_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    scene.add(new THREE.Points(geo, this.starMat));
  }

  public update(t: number, vortexStrength: number, vortexPhase: number): void {
    this.spaceMat.uniforms.uTime.value = t;
    this.spaceMat.uniforms.uVortex.value = vortexStrength;
    this.spaceMat.uniforms.uVortexPhase.value = vortexPhase;
    this.starMat.uniforms.uTime.value = t;
  }
}
