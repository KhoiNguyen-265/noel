import * as THREE from 'three';
import { TimelineState, clamp, smoothstep } from '../config/timeline';
import { createSoftGlowTexture } from './CrystalMaterial';

// 1. Tapering Luminous Comet Ribbon Shader (t=2.88s -> 5.32s, exact comet trail of sheet2 t=3.20s..5.30s!)
const COMET_RIBBON_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const COMET_RIBBON_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    if (uProgress <= 0.002 || uProgress >= 0.998) discard;

    // Visible comet wake trailing behind uProgress (length ~0.26 along curve)
    float distBehind = uProgress - vUv.x;
    if (distBehind < -0.008 || distBehind > 0.28) discard;

    float head = exp(-pow(distBehind / 0.022, 2.0));
    float tail = clamp(1.0 - distBehind / 0.27, 0.0, 1.0);
    tail = pow(tail, 2.2) * step(-0.006, distBehind);

    float crossD = abs(vUv.y - 0.5) * 2.0;
    float spine = exp(-crossD * crossD * 5.8);
    float fadeOut = 1.0 - smoothstep(0.84, 1.0, uProgress);
    float fadeIn = smoothstep(0.0, 0.05, uProgress);

    vec3 jade = vec3(0.08, 0.92, 0.86);
    vec3 ice  = vec3(0.98, 1.00, 1.00);
    vec3 col = mix(jade, ice, clamp(spine * 0.72 + head * 0.65, 0.0, 1.0));
    float alpha = (tail * 0.85 + head * 0.95) * spine * fadeIn * fadeOut;
    if (alpha < 0.005) discard;
    gl_FragColor = vec4(col * (1.05 + head * 0.5), clamp(alpha, 0.0, 0.96));
  }
`;

// 2. Curved Cubic-Bezier Stardust Stream flowing from dissolving Gift Box INTO Christmas Tree (t=5.30s -> 6.65s!)
const STREAM_VERTEX = /* glsl */ `
  uniform float uStream;
  uniform float uTime;
  uniform float uPixelRatio;

  attribute vec3 aCtrl1;
  attribute vec3 aCtrl2;
  attribute vec3 aTarget;
  attribute float aDelay;
  attribute float aSize;
  attribute float aPhase;

  varying float vAlpha;
  varying float vLocalT;

  void main() {
    // Progressive erosion wave across gift box (top-right departs first -> bottom-left last)
    float localT = clamp((uStream - aDelay) / 0.56, 0.0, 1.0);
    // Smooth ease-in-out curve so particles lift gently, accelerate in a cohesive river, and melt softly into the tree
    float s = localT * localT * (3.0 - 2.0 * localT);

    vec3 p0 = position;
    vec3 p1 = aCtrl1;
    vec3 p2 = aCtrl2;
    vec3 p3 = aTarget;

    float omt = 1.0 - s;
    vec3 pos = (omt * omt * omt) * p0
             + (3.0 * omt * omt * s) * p1
             + (3.0 * omt * s * s) * p2
             + (s * s * s) * p3;

    // Gentle cohesive ribbon curl mid-flight so the dust flows like silky starlight smoke
    float midArch = sin(s * 3.14159265);
    pos.y += sin(s * 8.0 + aPhase + uTime * 3.8) * 0.065 * midArch;
    pos.z += cos(s * 6.5 + aPhase - uTime * 3.0) * 0.065 * midArch;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float tw = 0.65 + 0.35 * sin(uTime * 6.5 + aPhase);
    float sizeEnv = 0.75 + 0.35 * midArch - 0.32 * smoothstep(0.76, 1.0, localT);
    gl_PointSize = aSize * tw * sizeEnv * uPixelRatio * (12.4 / max(1.0, -mvPos.z));

    float appear = smoothstep(0.0, 0.09, localT);
    float absorb = 1.0 - smoothstep(0.78, 1.0, localT);
    vAlpha = appear * absorb * tw * 0.66;
    vLocalT = localT;
  }
`;

const STREAM_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  varying float vLocalT;

  void main() {
    if (vAlpha < 0.01) discard;
    vec2 cxy = 2.0 * gl_PointCoord - 1.0;
    float r2 = dot(cxy, cxy);
    if (r2 > 1.0) discard;
    float edge = smoothstep(1.0, 0.12, r2);
    float core = exp(-r2 * 5.6) * edge;
    vec3 jade = vec3(0.08, 0.92, 0.85);
    vec3 ice  = vec3(0.98, 1.00, 1.00);
    vec3 col = mix(jade, ice, clamp(core * 0.88 + (1.0 - vLocalT) * 0.18, 0.0, 1.0));
    gl_FragColor = vec4(col, core * vAlpha);
  }
`;

function buildCometRibbonGeometry(curve: THREE.CatmullRomCurve3): THREE.BufferGeometry {
  const segs = 220;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const c = curve.getPointAt(u);
    const tan = curve.getTangentAt(u);
    const radial = new THREE.Vector3(c.x, 0.12, c.z).normalize();
    const side = new THREE.Vector3().crossVectors(tan, radial).normalize();
    if (side.lengthSq() < 0.001) side.set(0, 1, 0);
    const w = 0.055 * (1.0 - u * 0.35);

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
  return geo;
}

/**
 * Compact Translucent Jade Crystal Gift Box + Spiral Sculpting Comet + Gift-to-Tree Stardust Stream
 * Forensically matched to sheet1_portal.png (t=1.50s..2.70s) & sheet2_gift_tree.png (t=2.90s..6.60s)!
 */
export class GiftBoxStage {
  private root: THREE.Group;
  private boxGroup: THREE.Group;
  private lidGroup: THREE.Group;
  private bodyMat: THREE.MeshPhysicalMaterial;
  private trimMat: THREE.LineBasicMaterial;
  private ribbonMat: THREE.MeshStandardMaterial;
  private orbMat: THREE.SpriteMaterial;
  private orbSprite: THREE.Sprite;

  // Spiral sculpting comet shooting out of the open gift box up around the forming tree (2.88 -> 5.32s)
  private cometRibbon: THREE.Mesh;
  private cometMat: THREE.ShaderMaterial;
  private cometCurve: THREE.CatmullRomCurve3;
  private cometHead: THREE.Sprite;
  private cometHeadMat: THREE.SpriteMaterial;

  // 2,400 sparkling stardust stream particles flowing smoothly from the dissolving box INTO the Christmas tree (5.30 -> 6.65s)
  private streamPoints: THREE.Points;
  private streamMat: THREE.ShaderMaterial;

  private readonly restX = -1.76;
  private readonly restY = -2.18;
  private readonly restZ = 0.95;

  constructor(parent: THREE.Group) {
    this.root = new THREE.Group();
    parent.add(this.root);

    this.boxGroup = new THREE.Group();
    this.boxGroup.position.set(this.restX, this.restY, this.restZ);
    this.root.add(this.boxGroup);

    // Compact dainty jewel-box proportions matching REF t=1.80s..5.60s
    const w = 0.38;
    const h = 0.30;
    const boxGeo = new THREE.BoxGeometry(w, h, w);

    this.bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#087c74',
      emissive: '#05524d',
      emissiveIntensity: 0.72,
      roughness: 0.14,
      metalness: 0.12,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0,
    });
    const body = new THREE.Mesh(boxGeo, this.bodyMat);
    this.boxGroup.add(body);

    // Razor-crisp frosty white-mint edges
    this.trimMat = new THREE.LineBasicMaterial({
      color: '#c8fff9',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    body.add(new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), this.trimMat));

    this.ribbonMat = new THREE.MeshStandardMaterial({
      color: '#8efcf2',
      emissive: '#109c90',
      emissiveIntensity: 0.48,
      roughness: 0.22,
      metalness: 0.16,
      transparent: true,
      opacity: 0,
    });

    const bandA = new THREE.Mesh(new THREE.BoxGeometry(w * 1.03, h * 1.01, 0.056), this.ribbonMat);
    const bandB = new THREE.Mesh(new THREE.BoxGeometry(0.056, h * 1.01, w * 1.03), this.ribbonMat);
    this.boxGroup.add(bandA, bandB);

    // Focused radiant glow inside the open box (peaks brightly at t=2.70s!)
    this.orbMat = new THREE.SpriteMaterial({
      map: createSoftGlowTexture(),
      color: '#eafffd',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.orbSprite = new THREE.Sprite(this.orbMat);
    this.orbSprite.position.set(0, h * 0.44, 0);
    this.orbSprite.scale.set(0.65, 0.65, 1);
    this.boxGroup.add(this.orbSprite);

    this.lidGroup = new THREE.Group();
    this.lidGroup.position.set(0, h * 0.5, 0);
    this.boxGroup.add(this.lidGroup);

    const lidGeo = new THREE.BoxGeometry(w * 1.08, 0.064, w * 1.08);
    const lidMesh = new THREE.Mesh(lidGeo, this.bodyMat);
    lidMesh.position.y = 0.032;
    lidMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(lidGeo), this.trimMat));
    this.lidGroup.add(lidMesh);

    const lidBandA = new THREE.Mesh(new THREE.BoxGeometry(w * 1.1, 0.068, 0.056), this.ribbonMat);
    lidBandA.position.y = 0.032;
    const lidBandB = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.068, w * 1.1), this.ribbonMat);
    lidBandB.position.y = 0.032;
    this.lidGroup.add(lidBandA, lidBandB);

    const bowLoopGeo = new THREE.TorusGeometry(0.062, 0.015, 10, 28);
    const bow1 = new THREE.Mesh(bowLoopGeo, this.ribbonMat);
    bow1.position.set(-0.054, 0.098, 0);
    bow1.rotation.set(0.24, 0.35, 0.55);
    const bow2 = new THREE.Mesh(bowLoopGeo, this.ribbonMat);
    bow2.position.set(0.054, 0.098, 0);
    bow2.rotation.set(0.24, -0.35, -0.55);
    const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 12), this.ribbonMat);
    bowKnot.position.set(0, 0.084, 0);
    this.lidGroup.add(bow1, bow2, bowKnot);

    // -------------------------------------------------------------------------
    // SPIRAL SCULPTING COMET PATH (launches out of open box -> sweeps right -> spirals up tree to apex!)
    // Exact trajectory of sheet2_gift_tree.png t=2.90s, 3.20s, 3.50s, 3.80s, 4.50s, 5.00s, 5.30s!
    // -------------------------------------------------------------------------
    const cometPts: THREE.Vector3[] = [
      new THREE.Vector3(this.restX, this.restY + 0.22, this.restZ),
      new THREE.Vector3(this.restX + 0.45, this.restY + 0.42, this.restZ + 0.35),
      new THREE.Vector3(0.15, -1.92, 1.55),
      new THREE.Vector3(1.65, -1.62, 1.15),
    ];

    const spiralSteps = 34;
    for (let i = 1; i <= spiralSteps; i++) {
      const u = i / spiralSteps;
      const angle = 0.55 + u * Math.PI * 2 * 3.15;
      const y = -1.58 + u * 4.18;
      // Conical envelope hugging the forming pine tree tightly to the star peak
      const r = Math.max(0.12, (1.92 * (1 - u * 0.94)) * (1.02 + 0.06 * Math.sin(u * 12)));
      cometPts.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
    }
    // Delicate finishing whirl right around the star peak (t=4.90s..5.30s)
    cometPts.push(new THREE.Vector3(0.26, 2.38, 0.24));
    cometPts.push(new THREE.Vector3(-0.22, 2.22, 0.22));
    cometPts.push(new THREE.Vector3(-0.08, 2.02, -0.15));

    this.cometCurve = new THREE.CatmullRomCurve3(cometPts);
    this.cometMat = new THREE.ShaderMaterial({
      uniforms: {
        uProgress: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: COMET_RIBBON_VERTEX,
      fragmentShader: COMET_RIBBON_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.cometRibbon = new THREE.Mesh(buildCometRibbonGeometry(this.cometCurve), this.cometMat);
    this.root.add(this.cometRibbon);

    this.cometHeadMat = new THREE.SpriteMaterial({
      map: createSoftGlowTexture(),
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.cometHead = new THREE.Sprite(this.cometHeadMat);
    this.cometHead.scale.set(0.62, 0.62, 1);
    this.root.add(this.cometHead);

    // -------------------------------------------------------------------------
    // 2,400 STARDUST STREAM PARTICLES: Gift Box dissolves -> curved river flowing INTO the tree!
    // Exact visual of sheet2_gift_tree.png t=5.60s, 5.90s, 6.20s, 6.60s!
    // -------------------------------------------------------------------------
    const count = 2400;
    const p0 = new Float32Array(count * 3);
    const p1 = new Float32Array(count * 3);
    const p2 = new Float32Array(count * 3);
    const p3 = new Float32Array(count * 3);
    const delays = new Float32Array(count);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      // Sample tightly across the cube walls, edges & floating lid
      const isLid = i < 420;
      const lx = (Math.random() - 0.5) * w * 1.06;
      const lz = (Math.random() - 0.5) * w * 1.06;
      const ly = isLid
        ? h * 0.5 + 0.24 + (Math.random() - 0.5) * 0.16
        : (Math.random() - 0.5) * h;

      const ox = this.restX + lx;
      const oy = this.restY + ly;
      const oz = this.restZ + lz;
      p0[i * 3] = ox;
      p0[i * 3 + 1] = oy;
      p0[i * 3 + 2] = oz;

      // Progressive erosion delay: top-right corner closest to tree peels off FIRST -> bottom-left peels LAST!
      const cornerOrder = clamp(0.5 - (lx / w) * 0.55 - (ly / (h + 0.3)) * 0.35, 0, 1);
      delays[i] = cornerOrder * 0.32 + Math.random() * 0.10;

      // Target sweeps gracefully INTO the lower-to-mid Christmas tree cone!
      const hNorm = Math.pow(Math.random(), 1.35) * 0.72;
      const ty = -2.30 + hNorm * 4.75;
      const maxTreeR = Math.max(0.18, (1.0 - hNorm * 0.92) * 1.88);
      const tAng = Math.PI * (0.20 + Math.random() * 1.25);
      const tRad = (0.18 + Math.random() * 0.78) * maxTreeR;
      const tx = Math.cos(tAng) * tRad * 0.95 + 0.18;
      const tz = Math.sin(tAng) * tRad;

      p3[i * 3] = tx;
      p3[i * 3 + 1] = ty;
      p3[i * 3 + 2] = tz;

      // Sleek curved S-river control points sweeping visibly RIGHTWARD & UPWARD from box right into the tree!
      const streamSpread = 0.16;
      p1[i * 3] = ox + 0.56 + (Math.random() - 0.5) * streamSpread;
      p1[i * 3 + 1] = oy + 0.38 + hNorm * 0.45 + (Math.random() - 0.5) * streamSpread;
      p1[i * 3 + 2] = oz + 0.24 + (Math.random() - 0.5) * streamSpread;

      p2[i * 3] = -0.58 + hNorm * 0.75 + (Math.random() - 0.5) * 0.24;
      p2[i * 3 + 1] = -1.62 + hNorm * 2.15 + (Math.random() - 0.5) * 0.24;
      p2[i * 3 + 2] = 0.74 + (Math.random() - 0.5) * 0.34;

      sizes[i] = 1.15 + Math.random() * 1.65;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(p0, 3));
    sGeo.setAttribute('aCtrl1', new THREE.BufferAttribute(p1, 3));
    sGeo.setAttribute('aCtrl2', new THREE.BufferAttribute(p2, 3));
    sGeo.setAttribute('aTarget', new THREE.BufferAttribute(p3, 3));
    sGeo.setAttribute('aDelay', new THREE.BufferAttribute(delays, 1));
    sGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    sGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.streamMat = new THREE.ShaderMaterial({
      uniforms: {
        uStream: { value: 0 },
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
      vertexShader: STREAM_VERTEX,
      fragmentShader: STREAM_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.streamPoints = new THREE.Points(sGeo, this.streamMat);
    this.root.add(this.streamPoints);
  }

  public update(state: TimelineState): void {
    const boxActive = state.giftVisible > 0.004;
    const cometActive = state.cometProgress > 0.002 && state.cometProgress < 0.998;
    const streamActive = state.giftStreamProgress > 0.002 && state.giftStreamProgress < 0.998;

    this.root.visible = boxActive || cometActive || streamActive;
    if (!this.root.visible) return;

    // 1. Gift Box glide-in (1.45 -> 2.40s), pop open (2.55 -> 3.05s), dissolve (5.38 -> 5.95s)
    this.boxGroup.visible = boxActive;
    if (boxActive) {
      const v = state.giftVisible;
      const ent = state.giftEnter;

      // Smooth glide from lower center-depth (sheet1 t=1.50s) to resting spot beside bottom-left tree skirt
      const x = -0.38 + (this.restX + 0.38) * ent;
      const y = -1.62 + (this.restY + 1.62) * ent + Math.sin(state.t * 2.1) * 0.025 * ent;
      const z = -2.2 + (this.restZ + 2.2) * ent;
      this.boxGroup.position.set(x, y, z);
      this.boxGroup.rotation.y = 0.44 + Math.sin(state.t * 0.75) * 0.06;
      this.boxGroup.rotation.x = 0.08 * (1 - ent);

      const enterScale = 0.34 + 0.66 * ent;
      const dissolveScale = 1 - state.giftUnwrap * 0.22;
      this.boxGroup.scale.setScalar(Math.max(0.01, enterScale * dissolveScale));

      this.bodyMat.opacity = v * 0.78;
      this.trimMat.opacity = v * 0.94;
      this.ribbonMat.opacity = v * 0.94;

      // Radiant light eruption out of box peaks sharply at t=2.70s..3.05s, softens once comet leaves
      const burstPeak = smoothstep(2.52, 2.82, state.t) * (1 - smoothstep(3.05, 3.55, state.t));
      const steadyInner = state.giftOpen * 0.45;
      this.orbMat.opacity = v * clamp(steadyInner + burstPeak * 0.95, 0, 1);
      const orbS = 0.65 + burstPeak * 0.85;
      this.orbSprite.scale.set(orbS, orbS, 1);

      // Lid lifts cleanly upward & tilts gently open (exact compact lift of REF t=2.90s..5.30s)
      this.lidGroup.position.y = 0.14 + state.giftOpen * 0.16;
      this.lidGroup.rotation.x = -state.giftOpen * 0.24;
      this.lidGroup.rotation.z = state.giftOpen * 0.10;
    }

    // 2. Spiral Sculpting Comet Ribbon (t=2.88s -> 5.32s)
    this.cometRibbon.visible = cometActive;
    this.cometHead.visible = cometActive;
    if (cometActive) {
      const cp = state.cometProgress;
      this.cometMat.uniforms.uProgress.value = cp;
      this.cometMat.uniforms.uTime.value = state.t;

      const tip = this.cometCurve.getPointAt(clamp(cp, 0, 1));
      this.cometHead.position.copy(tip);
      const headEnv = smoothstep(0.0, 0.06, cp) * (1 - smoothstep(0.84, 1.0, cp));
      this.cometHeadMat.opacity = headEnv * 0.98;
      const hs = 0.58 + 0.22 * (1 - cp);
      this.cometHead.scale.set(hs, hs, 1);
    }

    // 3. Curved Stardust Stream flowing INTO the Christmas Tree (t=5.30s -> 6.65s)
    this.streamPoints.visible = streamActive;
    if (streamActive) {
      this.streamMat.uniforms.uStream.value = state.giftStreamProgress;
      this.streamMat.uniforms.uTime.value = state.t;
    }
  }
}
