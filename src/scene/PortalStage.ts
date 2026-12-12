import * as THREE from 'three';
import { TimelineState, clamp, easeOutCubic, smoothstep } from '../config/timeline';
import {
  createAnamorphicFlareTexture,
  createJadeCrystalMaterial,
  createSculptedQuartzGeometry,
  createSoftGlowTexture,
} from './CrystalMaterial';

/**
 * Thick rounded-bevel curved translucent crystal glass arc segment (REF t=0.40s, 1.20s, 1.50s!)
 */
function createBeveledArcPlate(
  innerR: number,
  outerR: number,
  startAngle: number,
  arcLen: number,
  depth: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const steps = 36;
  for (let i = 0; i <= steps; i++) {
    const a = startAngle + (i / steps) * arcLen;
    const x = Math.cos(a) * outerR;
    const y = Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const a = startAngle + (i / steps) * arcLen;
    shape.lineTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.55,
    bevelSize: (outerR - innerR) * 0.22,
    bevelSegments: 3,
    curveSegments: 18,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Razor-Thin, Ghostly, Irregularly Undulating Energy Shockwave Ring (REF t=1.80s & t=2.10s!)
 */
const SHOCKWAVE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHOCKWAVE_FRAGMENT = /* glsl */ `
  uniform float uProgress;
  uniform float uTime;
  varying vec2 vUv;

  void main() {
    if (uProgress <= 0.001 || uProgress >= 0.999) discard;

    vec2 p = (vUv - 0.5) * 2.0;
    // Slightly wide organic horizontal oval (matches REF t=1.80s & t=2.10s)
    vec2 ep = vec2(p.x * 0.84, p.y * 1.06);
    float r = length(ep);
    float a = atan(ep.y, ep.x);

    float baseR = 0.07 + pow(uProgress, 0.92) * 0.78;
    float wobble = (0.042 + 0.025 * uProgress) * smoothstep(0.0, 0.2, uProgress) * (
      sin(a * 2.0 + 0.6 + uTime * 1.6) * 0.35 +
      sin(a * 3.0 - uTime * 2.2) * 0.38 +
      cos(a * 5.0 + uTime * 2.9) * 0.24 +
      sin(a * 7.0 - uTime * 3.5) * 0.14
    );

    float d = abs(r - (baseR + wobble));
    // Ultra-delicate ghostly single organic energy line (ZERO thick neon ring, ZERO double ghost ring!)
    float w = 0.0032 + 0.0028 * uProgress;
    float core = exp(-pow(d / w, 2.0));
    float softAura = exp(-pow(d / (w * 5.8), 2.0)) * 0.26;

    float fade = smoothstep(0.0, 0.14, uProgress) * (1.0 - smoothstep(0.68, 1.0, uProgress));
    float edgeMask = smoothstep(0.98, 0.84, r);
    float alpha = (core * 0.56 + softAura) * fade * edgeMask;
    if (alpha < 0.004) discard;

    vec3 jade = vec3(0.10, 0.86, 0.82);
    vec3 ice  = vec3(0.95, 1.0, 1.0);
    vec3 col = mix(jade, ice, clamp(core * 0.82, 0.0, 1.0));
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.60));
  }
`;

/**
 * Scene 1: 2 Massive Glossy Crystal Portal Rings with True Center Fly-Through + Delicate Diamond + Organic Shockwave
 * Fixes Gap #3 (2 massive frame-filling glossy rings that cleanly surround viewport as camera flies straight through center!)
 * and Gap #4 (delicate thin shockwave ring, zero leftover rings at t=1.80s, restrained speed streaks).
 */
export class PortalStage {
  private root: THREE.Group;
  private portalRig: THREE.Group;
  private ringGroups: THREE.Group[] = [];
  private crystalMat: THREE.ShaderMaterial;
  private glossHighlightMat: THREE.MeshBasicMaterial;
  private trailMats: THREE.MeshBasicMaterial[] = [];

  private centerCrystal: THREE.Mesh;
  private companionStar: THREE.Sprite;
  private companionStarMat: THREE.SpriteMaterial;
  private centerFlare: THREE.Sprite;
  private centerFlareMat: THREE.SpriteMaterial;
  private energyOrb: THREE.Sprite;
  private energyOrbMat: THREE.SpriteMaterial;
  private shockwaveMesh: THREE.Mesh;
  private shockwaveMat: THREE.ShaderMaterial;

  // Restrained thin radial warp streaks (115 crisp lines)
  private streakLines: THREE.LineSegments;
  private streakMat: THREE.LineBasicMaterial;
  private streakPosAttr: THREE.BufferAttribute;
  private streakData: { dir: THREE.Vector3; z0: number; len: number }[] = [];

  constructor(parent: THREE.Group) {
    this.root = new THREE.Group();
    this.root.position.set(0, 0, 0);
    parent.add(this.root);

    // Portal rig holds the 2 wide elliptical crystal rings (fits neatly with ~5% breathing room at t=0.40s!)
    this.portalRig = new THREE.Group();
    this.portalRig.rotation.set(0.88, 0.05, -0.08);
    this.root.add(this.portalRig);

    // Rich glossy translucent jade glass with luminous bevel edge reflections
    this.crystalMat = createJadeCrystalMaterial({
      deep: '#003232',
      mid: '#08a498',
      light: '#a4fff6',
      rimBoost: 0.58,
    });

    this.glossHighlightMat = new THREE.MeshBasicMaterial({
      color: '#ecffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const shardGeo = createSculptedQuartzGeometry(2, 0.068, 0.26);

    // EXACTLY 2 massive wide elliptical glossy crystal rings fitting cleanly inside the 16:9 frame at t=0.40s (REF pair_1!)
    const ringTracks = [
      { r: 2.68, width: 0.23, depth: 0.13, segs: 5, zOff: -0.10, speed: 0.34 },
      { r: 3.68, width: 0.28, depth: 0.16, segs: 6, zOff: 0.12, speed: -0.26 },
    ];

    ringTracks.forEach((track, tIdx) => {
      const grp = new THREE.Group();
      grp.position.z = track.zOff;
      grp.userData.speed = track.speed;
      this.portalRig.add(grp);
      this.ringGroups.push(grp);

      const segStep = (Math.PI * 2) / track.segs;
      for (let s = 0; s < track.segs; s++) {
        const startA = s * segStep + (s % 2) * 0.06;
        const arcLen = segStep * (0.72 + (s % 2) * 0.08);
        const plateGeo = createBeveledArcPlate(
          track.r - track.width * 0.5,
          track.r + track.width * 0.5,
          startA,
          arcLen,
          track.depth
        );
        const plateMesh = new THREE.Mesh(plateGeo, this.crystalMat);
        plateMesh.position.z = ((s % 3) - 1) * 0.08;
        grp.add(plateMesh);

        // Sleek glossy white specular arc strip on select segments (exact white curved reflections of REF t=0.40s!)
        if (s % 2 === 0) {
          const specArc = new THREE.Mesh(
            new THREE.TorusGeometry(track.r + track.width * 0.08, 0.022, 8, 40, arcLen * 0.55),
            this.glossHighlightMat
          );
          specArc.rotation.z = startA + arcLen * 0.18;
          specArc.position.z = track.depth * 0.72;
          grp.add(specArc);
        }
      }

      // Twin sleek glowing luminous orbital contours hugging the thick glass rings
      const trailMat = new THREE.MeshBasicMaterial({
        color: tIdx === 0 ? '#7efcf0' : '#18dcc9',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.trailMats.push(trailMat);
      const tMesh1 = new THREE.Mesh(new THREE.TorusGeometry(track.r + track.width * 0.62, 0.014, 8, 128), trailMat);
      const tMesh2 = new THREE.Mesh(new THREE.TorusGeometry(track.r - track.width * 0.62, 0.011, 8, 128), trailMat);
      tMesh2.position.z = 0.09;
      grp.add(tMesh1, tMesh2);

      // Chunky crystal clusters hugging the outer & bottom rim of the ring (matching REF t=0.40s & t=1.20s!)
      const shardCount = tIdx === 1 ? 38 : 22;
      const shards = new THREE.InstancedMesh(shardGeo, this.crystalMat, shardCount);
      const dummy = new THREE.Object3D();
      for (let k = 0; k < shardCount; k++) {
        const a = (k / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
        // Tangential crystal spikes hugging the outer rim smoothly (sleek, never gear-like!)
        const bottomBoost = Math.sin(a) < 0 ? 1.15 : 0.72;
        const radialOffset = track.r + (Math.random() - 0.35) * track.width * 1.05;
        dummy.position.set(
          Math.cos(a) * radialOffset,
          Math.sin(a) * radialOffset,
          (Math.random() - 0.5) * 0.20
        );
        dummy.rotation.set(
          (Math.random() - 0.5) * 0.55,
          (Math.random() - 0.5) * 0.55,
          a + Math.PI * 0.50 + (Math.random() - 0.5) * 0.32
        );
        const sc = (0.48 + Math.random() * 0.75) * bottomBoost;
        dummy.scale.set(sc * 0.85, sc * 1.15, sc * 0.85);
        dummy.updateMatrix();
        shards.setMatrixAt(k, dummy.matrix);
      }
      shards.instanceMatrix.needsUpdate = true;
      grp.add(shards);
    });

    // 2. Delicate Small Jewel Center Diamond Crystal (REF t=0.40s, 1.20s, 1.50s — NOT oversized!)
    const centerGeo = createSculptedQuartzGeometry(3, 0.125, 0.40);
    this.centerCrystal = new THREE.Mesh(centerGeo, this.crystalMat);
    this.centerCrystal.rotation.z = -0.08;
    this.root.add(this.centerCrystal);

    this.companionStarMat = new THREE.SpriteMaterial({
      map: createSoftGlowTexture(),
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.companionStar = new THREE.Sprite(this.companionStarMat);
    this.companionStar.position.set(0.18, -0.06, 0.14);
    this.companionStar.scale.set(0.24, 0.24, 1);
    this.root.add(this.companionStar);

    this.centerFlareMat = new THREE.SpriteMaterial({
      map: createAnamorphicFlareTexture(),
      color: '#d8ffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.centerFlare = new THREE.Sprite(this.centerFlareMat);
    this.centerFlare.scale.set(1.85, 0.65, 1);
    this.root.add(this.centerFlare);

    // 3. Crisp Focused White-Jade Center Energy Core Orb (REF t=1.80s..2.90s!)
    this.energyOrbMat = new THREE.SpriteMaterial({
      map: createSoftGlowTexture(),
      color: '#f4ffff',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.energyOrb = new THREE.Sprite(this.energyOrbMat);
    this.energyOrb.position.set(0, 0, 0.1);
    this.energyOrb.scale.set(0.75, 0.75, 1);
    this.root.add(this.energyOrb);

    // 4. Razor-Thin Ghostly Organic Shockwave Ring (REF t=1.80s & t=2.10s!)
    this.shockwaveMat = new THREE.ShaderMaterial({
      uniforms: {
        uProgress: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader: SHOCKWAVE_VERTEX,
      fragmentShader: SHOCKWAVE_FRAGMENT,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.shockwaveMesh = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 8.8), this.shockwaveMat);
    this.shockwaveMesh.position.set(0, 0, 0.15);
    this.root.add(this.shockwaveMesh);

    // 5. Restrained Crisp Radial Warp Speed Lines (115 fine streaks)
    const count = 115;
    const arr = new Float32Array(count * 6);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.45 + Math.pow(Math.random(), 0.72) * 4.8;
      this.streakData.push({
        dir: new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 1),
        z0: Math.random() * 20 - 16,
        len: 0.75 + Math.random() * 1.65,
      });
    }
    const lineGeo = new THREE.BufferGeometry();
    this.streakPosAttr = new THREE.BufferAttribute(arr, 3);
    lineGeo.setAttribute('position', this.streakPosAttr);

    this.streakMat = new THREE.LineBasicMaterial({
      color: '#a8fff7',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.streakLines = new THREE.LineSegments(lineGeo, this.streakMat);
    this.root.add(this.streakLines);
  }

  public update(state: TimelineState): void {
    const active =
      state.portalAlpha > 0.004 ||
      state.warpStrength > 0.004 ||
      state.centerOrbAlpha > 0.004 ||
      (state.shockwaveProgress > 0.001 && state.shockwaveProgress < 0.999);
    this.root.visible = active;
    if (!active) return;

    const a = state.portalAlpha;
    const t = state.t;

    this.crystalMat.uniforms.uTime.value = t;
    this.crystalMat.uniforms.uOpacity.value = a;
    this.glossHighlightMat.opacity = a * 0.52;

    // TRUE CENTER FLY-THROUGH: wide horizontal ellipse at t=0.40s (tiltX=0.96) opens smoothly as rings advance along +Z
    // so at t=1.20s BOTH rings cleanly surround all 4 corners of the viewport, exiting completely before t=1.72s!
    this.portalRig.visible = a > 0.008;
    if (this.portalRig.visible) {
      const zCurve = Math.pow(state.portalZoom, 1.85);
      this.portalRig.position.set(0, 0, zCurve * 8.1);
      this.portalRig.rotation.set(0.88 - zCurve * 0.44, 0.05, -0.08 + state.portalZoom * 0.06);

      const scaleBoost = 1.0 + zCurve * 0.56;
      this.ringGroups.forEach((grp, idx) => {
        const speed = (grp.userData.speed as number) || 0.3;
        grp.rotation.z = idx * 0.28 + t * speed;
        grp.scale.set(scaleBoost * 1.16, scaleBoost * 0.96, scaleBoost);
        this.trailMats[idx].opacity = a * (0.76 - idx * 0.14);
      });
    }

    // Small delicate center diamond crystal (0.0 -> 1.62s)
    const crystalFade = a * (1 - smoothstep(1.36, 1.64, t));
    this.centerCrystal.visible = crystalFade > 0.01;
    if (this.centerCrystal.visible) {
      this.centerCrystal.rotation.y = t * 1.35;
      this.centerCrystal.scale.setScalar(0.92 + state.portalZoom * 0.38);
    }

    const compEnv = smoothstep(1.04, 1.24, t) * (1 - smoothstep(1.48, 1.68, t));
    this.companionStar.visible = compEnv > 0.01;
    this.companionStarMat.opacity = compEnv * 0.92;

    this.centerFlare.visible = crystalFade > 0.01;
    this.centerFlareMat.opacity = crystalFade * 0.68;

    // Crisp compact white-jade core orb (t=1.55s -> 3.30s)
    const orbA = state.centerOrbAlpha;
    this.energyOrb.visible = orbA > 0.01;
    if (this.energyOrb.visible) {
      this.energyOrbMat.opacity = orbA * 0.92;
      const orbS = 0.55 + easeOutCubic(clamp((t - 1.60) / 0.65, 0, 1)) * 0.32;
      this.energyOrb.scale.set(orbS, orbS, 1);
    }

    // Razor-thin ghostly organic shockwave ring (t=1.62s -> 2.38s)
    const sw = state.shockwaveProgress;
    this.shockwaveMesh.visible = sw > 0.002 && sw < 0.998;
    if (this.shockwaveMesh.visible) {
      this.shockwaveMat.uniforms.uProgress.value = sw;
      this.shockwaveMat.uniforms.uTime.value = t;
    }

    // Restrained crisp warp lines
    const ws = state.warpStrength;
    this.streakLines.visible = ws > 0.01;
    if (this.streakLines.visible) {
      this.streakMat.opacity = ws * 0.42;
      const arr = this.streakPosAttr.array as Float32Array;
      const travel = t * 13.5;
      for (let i = 0; i < this.streakData.length; i++) {
        const d = this.streakData[i];
        const zHead = ((d.z0 + travel) % 22) - 16;
        const zTail = zHead - d.len;
        const sH = 1 + Math.max(0, zHead + 10) * 0.095;
        const sT = 1 + Math.max(0, zTail + 10) * 0.095;

        arr[i * 6] = d.dir.x * sT;
        arr[i * 6 + 1] = d.dir.y * sT;
        arr[i * 6 + 2] = zTail;

        arr[i * 6 + 3] = d.dir.x * sH;
        arr[i * 6 + 4] = d.dir.y * sH;
        arr[i * 6 + 5] = zHead;
      }
      this.streakPosAttr.needsUpdate = true;
    }
  }
}
