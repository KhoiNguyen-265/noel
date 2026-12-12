import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { AspectMode } from '../config/palette';
import { TimelineState } from '../config/timeline';

export class SceneManager {
  public readonly canvas: HTMLCanvasElement;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly composer: EffectComposer;
  public readonly bloomPass: UnrealBloomPass;
  public readonly heroGroup: THREE.Group;

  private aspectMode: AspectMode = '16:9';
  private baseZ = 8.95;
  private baseY = 0.14;

  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private targetOrbitX = 0;
  private targetOrbitY = 0;
  private currentOrbitX = 0;
  private currentOrbitY = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#000000');

    this.camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 160);
    this.camera.position.set(0, this.baseY, this.baseZ);

    // Crisp studio lighting for crystal facets & gift box
    this.scene.add(new THREE.AmbientLight('#8cf5ea', 0.45));
    const keyLight = new THREE.DirectionalLight('#ffffff', 1.9);
    keyLight.position.set(4, 7, 7);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#1ae3d1', 1.45);
    rimLight.position.set(-6, 3, -5);
    this.scene.add(rimLight);

    this.heroGroup = new THREE.Group();
    this.scene.add(this.heroGroup);

    const width = Math.max(1, canvas.clientWidth || 1280);
    const height = Math.max(1, canvas.clientHeight || 720);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));

    // Tight high-contrast velvet bloom: obsidian black sky stays pitch-black while crystal rims, fairy lights & ribbon gleam!
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      0.44,
      0.34,
      0.82
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.bindPointerInteraction();
    this.resize(width, height);
  }

  private bindPointerInteraction(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.targetOrbitY += dx * 0.0065;
      this.targetOrbitX = Math.max(-0.42, Math.min(0.42, this.targetOrbitX + dy * 0.0045));
    });
    const onUp = () => {
      this.isDragging = false;
    };
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  public setAspectMode(mode: AspectMode): void {
    this.aspectMode = mode;
    this.updateCameraFraming();
  }

  public getAspectMode(): AspectMode {
    return this.aspectMode;
  }

  public resize(width: number, height: number): void {
    const safeW = Math.max(2, Math.floor(width));
    const safeH = Math.max(2, Math.floor(height));
    this.renderer.setSize(safeW, safeH, false);
    this.composer.setSize(safeW, safeH);
    this.bloomPass.setSize(safeW, safeH);

    this.camera.aspect = safeW / safeH;
    this.updateCameraFraming();
    this.camera.updateProjectionMatrix();
  }

  private updateCameraFraming(): void {
    const aspect = this.camera.aspect;
    if (this.aspectMode === '9:16' || aspect < 0.85) {
      this.baseZ = 12.8;
      this.baseY = 0.22;
      this.camera.fov = 47;
    } else {
      this.baseZ = 8.95;
      this.baseY = 0.14;
      this.camera.fov = 45;
    }
    this.camera.updateProjectionMatrix();
  }

  public update(state: TimelineState, dt: number): void {
    if (!this.isDragging) {
      this.targetOrbitX *= Math.pow(0.08, dt);
      this.targetOrbitY *= Math.pow(0.18, dt);
    }
    const lerpFactor = 1 - Math.exp(-8 * Math.min(dt, 0.05));
    this.currentOrbitX += (this.targetOrbitX - this.currentOrbitX) * lerpFactor;
    this.currentOrbitY += (this.targetOrbitY - this.currentOrbitY) * lerpFactor;

    // Locked center-axis during Scene 1 portal fly-through so rings cleanly surround the viewport!
    const inPortal = state.portalAlpha > 0.005;
    const swayX = inPortal ? 0 : Math.sin(state.t * 0.38) * 0.06;
    const swayY = inPortal ? 0 : Math.cos(state.t * 0.30) * 0.04;
    const camY = inPortal ? 0 : this.baseY;

    this.camera.position.set(
      swayX + Math.sin(this.currentOrbitY) * 1.4,
      camY + swayY + this.currentOrbitX * 1.6,
      this.baseZ
    );
    this.camera.lookAt(0, inPortal ? 0 : this.baseY * 0.35, 0);

    // Reference-faithful finale framing: tree stays majestically near-center (~46%) while refined typography owns right third!
    const isPortrait = this.aspectMode === '9:16' || this.camera.aspect < 0.85;
    if (isPortrait) {
      this.heroGroup.position.x = 0;
      this.heroGroup.position.y = state.treeShift * 0.72;
      const s = 1 - state.treeShift * 0.26;
      this.heroGroup.scale.setScalar(s);
    } else {
      this.heroGroup.position.x = -state.treeShift * 0.52;
      this.heroGroup.position.y = 0;
      this.heroGroup.scale.setScalar(1);
    }

    this.heroGroup.rotation.y = this.currentOrbitY;
    this.heroGroup.rotation.x = this.currentOrbitX * 0.35;

    // Rock-steady high-contrast bloom — ZERO beatPulse strobe!
    this.bloomPass.strength = 0.44 + state.chargeIce * 0.10;
  }

  public render(): void {
    this.composer.render();
  }
}
