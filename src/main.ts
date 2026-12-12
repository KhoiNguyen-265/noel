import './styles/main.css';
import { AspectMode, CardConfig, parseCardConfigFromURL } from './config/palette';
import { DURATION, TimelineState, clamp, getTimelineState } from './config/timeline';
import { CrystalTreeStage } from './scene/CrystalTreeStage';
import { GiftBoxStage } from './scene/GiftBoxStage';
import { PortalStage } from './scene/PortalStage';
import { SceneManager } from './scene/SceneManager';
import { SilkRibbonAndHeart } from './scene/SilkRibbonAndHeart';
import { SpaceBackdrop } from './scene/SpaceBackdrop';
import { CodeTerminalHUD } from './ui/CodeTerminalHUD';
import { CompositeRecorder } from './ui/CompositeRecorder';
import { GreetingOverlay } from './ui/GreetingOverlay';
import { StudioControls } from './ui/StudioControls';

function bootstrap(): void {
  const initialConfig = parseCardConfigFromURL(window.location.search);
  let activeConfig: CardConfig = initialConfig;

  const canvas = document.getElementById('webgl-canvas') as HTMLCanvasElement;
  const stageFrame = document.getElementById('stage-frame')!;

  const sceneManager = new SceneManager(canvas);
  sceneManager.setAspectMode(initialConfig.ratio);

  const spaceBackdrop = new SpaceBackdrop(sceneManager.scene);
  const portal = new PortalStage(sceneManager.heroGroup);
  const giftBox = new GiftBoxStage(sceneManager.heroGroup);
  const crystalTree = new CrystalTreeStage(sceneManager.heroGroup);
  const silkAndHeart = new SilkRibbonAndHeart(sceneManager.heroGroup);

  const codeHud = new CodeTerminalHUD();
  const greetingOverlay = new GreetingOverlay(initialConfig);
  const recorder = new CompositeRecorder();

  let currentTime = 0;
  let isPlaying = true;
  let isLooping = true;
  let lastFrameMs = performance.now();

  const renderAtTime = (t: number, dt: number): TimelineState => {
    const state = getTimelineState(t);
    sceneManager.update(state, dt);

    spaceBackdrop.update(state.t, state.vortexStrength, state.vortexPhase);
    portal.update(state);
    giftBox.update(state);
    crystalTree.update(state);
    silkAndHeart.update(state);
    sceneManager.render();

    codeHud.update(state);
    greetingOverlay.update(state);
    controls.updateTimelineUI(state);
    return state;
  };

  const controls = new StudioControls(initialConfig, {
    onTogglePlay: () => {
      if (recorder.active) return;
      isPlaying = !isPlaying;
      if (isPlaying && currentTime >= DURATION - 0.05) {
        currentTime = 0;
      }
      controls.setPlaying(isPlaying);
    },
    onReplay: () => {
      if (recorder.active) return;
      currentTime = 0;
      isPlaying = true;
      controls.setPlaying(true);
    },
    onSeek: (t: number) => {
      if (recorder.active) return;
      currentTime = clamp(t, 0, DURATION);
      renderAtTime(currentTime, 1 / 60);
    },
    onToggleLoop: (loop: boolean) => {
      isLooping = loop;
    },
    onAspectChange: (mode: AspectMode) => {
      activeConfig = { ...activeConfig, ratio: mode };
      sceneManager.setAspectMode(mode);
      requestAnimationFrame(syncCanvasSize);
    },
    onConfigChange: (config: CardConfig) => {
      activeConfig = config;
      greetingOverlay.applyConfig(config);
      renderAtTime(currentTime, 1 / 60);
    },
    onStartExport: () => {
      if (recorder.active) return;
      const wasPlaying = isPlaying;
      isPlaying = false;
      controls.setPlaying(false);
      controls.setRecordingState(true, 0);

      recorder.recordFullTimeline({
        getAspectMode: () => sceneManager.getAspectMode(),
        getCardConfig: () => activeConfig,
        getWebGLCanvas: () => canvas,
        renderFrameAt: (t: number, dt: number) => {
          currentTime = t;
          return renderAtTime(t, dt);
        },
        onProgress: (pct: number) => {
          controls.setRecordingState(true, pct);
        },
        onComplete: () => {
          controls.setRecordingState(false, 100);
          isPlaying = wasPlaying;
          controls.setPlaying(isPlaying);
          lastFrameMs = performance.now();
        },
        onError: (msg: string) => {
          controls.setRecordingState(false, 0);
          alert(msg);
          isPlaying = wasPlaying;
          controls.setPlaying(isPlaying);
        },
      });
    },
  });

  const syncCanvasSize = () => {
    const rect = stageFrame.getBoundingClientRect();
    sceneManager.resize(rect.width, rect.height);
    renderAtTime(currentTime, 1 / 60);
  };

  const ro = new ResizeObserver(() => syncCanvasSize());
  ro.observe(stageFrame);
  window.addEventListener('resize', syncCanvasSize);
  syncCanvasSize();

  const animate = (nowMs: number) => {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
    lastFrameMs = nowMs;

    if (recorder.active) return;

    if (isPlaying) {
      currentTime += dt;
      if (currentTime >= DURATION) {
        if (isLooping) currentTime = 0;
        else {
          currentTime = DURATION;
          isPlaying = false;
          controls.setPlaying(false);
        }
      }
    }

    renderAtTime(currentTime, dt);
  };

  renderAtTime(0, 1 / 60);
  requestAnimationFrame(animate);

  (window as unknown as Record<string, unknown>).__noelStudio = {
    seek: (t: number) => {
      isPlaying = false;
      controls.setPlaying(false);
      currentTime = clamp(t, 0, DURATION);
      return renderAtTime(currentTime, 1 / 60);
    },
    play: () => {
      isPlaying = true;
      controls.setPlaying(true);
    },
    setRatio: (ratio: AspectMode) => {
      const btn = document.querySelector<HTMLButtonElement>(`.ratio-btn[data-ratio="${ratio}"]`);
      btn?.click();
    },
  };
}

bootstrap();
